"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { IMAGE_SLOT_IDS } from "@/content/image-slots";
import { can } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import { sniffImage } from "@/lib/image-sniff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clearImageCache, SITE_IMAGES_BUCKET } from "@/server/cms/images";

export type ImageErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "fileType" | "fileSize" | "upload";
export interface ImageState {
  error: ImageErrorKey | null;
  done?: "saved" | "reset";
  at?: number;
}

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Replace (file given) or reset (intent=reset) one CMS photo slot. admin.content.manage;
 * the SQL function re-checks the permission and audits. The upload goes to the public
 * site-images bucket (insert/delete policies: content admins only).
 */
export async function saveSiteImageAction(_prev: ImageState, formData: FormData): Promise<ImageState> {
  const at = Date.now();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured", at };
  const session = await getSession();
  if (!session) return { error: "signInRequired", at };
  if (!can(session.roles, "admin.content.manage")) return { error: "forbidden", at };
  const parsed = z.object({ slot: z.string().max(80), intent: z.enum(["save", "reset"]) })
    .safeParse({ slot: formData.get("slot"), intent: formData.get("intent") ?? "save" });
  if (!parsed.success || !IMAGE_SLOT_IDS.has(parsed.data.slot)) return { error: "invalid", at };
  const { slot, intent } = parsed.data;

  let path: string | null = null;
  if (intent === "save") {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "fileType", at };
    if (file.size > MAX_BYTES) return { error: "fileSize", at };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniffImage(bytes);
    if (!kind) return { error: "fileType", at };
    path = `${slot}/${randomUUID()}.${kind.ext}`;
    const { error: upErr } = await supabase.storage.from(SITE_IMAGES_BUCKET).upload(path, bytes, { contentType: kind.type, upsert: false });
    if (upErr) {
      console.error(`[cms] image upload failed: ${upErr.message}`);
      return { error: "upload", at };
    }
  }

  const { data, error } = await supabase.rpc("save_image_override", { p_slot: slot, p_path: path });
  const r = data as { ok: boolean; error?: string; old_path?: string | null } | null;
  if (error || !r?.ok) {
    if (error) console.error(`[cms] save_image_override failed: ${error.code ?? "?"}`);
    if (path) await supabase.storage.from(SITE_IMAGES_BUCKET).remove([path]); // never leave an orphan
    return { error: r?.error === "forbidden" ? "forbidden" : error ? "generic" : "invalid", at };
  }
  if (r.old_path && r.old_path !== path) await supabase.storage.from(SITE_IMAGES_BUCKET).remove([r.old_path]); // best effort
  clearImageCache();
  refresh();
  return { error: null, done: intent === "reset" ? "reset" : "saved", at };
}
