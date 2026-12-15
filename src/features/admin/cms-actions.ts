"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import enMessages from "../../../messages/en.json";
import bnMessages from "../../../messages/bn.json";
import { can } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { flattenMessages, samePlaceholders, type Messages } from "@/server/cms/messages";
import { clearContentCache } from "@/server/cms/overrides";

export type CmsErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "unknownKey" | "placeholders";
export interface CmsState {
  error: CmsErrorKey | null;
  done?: "saved" | "reset";
  at?: number;
}

const EN = new Map(flattenMessages(enMessages as unknown as Messages));
const BN = new Map(flattenMessages(bnMessages as unknown as Messages));

/** Save an edited text (empty = default) for one key. admin.content.manage; audited in SQL. */
export async function saveContentAction(_prev: CmsState, formData: FormData): Promise<CmsState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, "admin.content.manage")) return { error: "forbidden" };
  const parsed = z.object({
    key: z.string().min(3).max(200),
    en: z.string().trim().max(5000),
    bn: z.string().trim().max(5000),
    intent: z.enum(["save", "reset"]),
  }).safeParse({ key: formData.get("key"), en: formData.get("en") ?? "", bn: formData.get("bn") ?? "", intent: formData.get("intent") ?? "save" });
  if (!parsed.success) return { error: "invalid", at: Date.now() };
  const { key, intent } = parsed.data;
  const defEn = EN.get(key);
  const defBn = BN.get(key);
  if (defEn === undefined || defBn === undefined) return { error: "unknownKey", at: Date.now() };
  // Text equal to the default is not stored; reset clears both languages.
  const en = intent === "reset" || parsed.data.en === defEn ? "" : parsed.data.en;
  const bn = intent === "reset" || parsed.data.bn === defBn ? "" : parsed.data.bn;
  if ((en && !samePlaceholders(defEn, en)) || (bn && !samePlaceholders(defBn, bn))) return { error: "placeholders", at: Date.now() };
  const { data, error } = await supabase.rpc("save_content_override", { p_key: key, p_en: en || null, p_bn: bn || null });
  if (error) {
    console.error(`[cms] save failed: ${error.code ?? "?"}`);
    return { error: "generic", at: Date.now() };
  }
  const r = data as { ok: boolean; error?: string };
  if (!r.ok) return { error: r.error === "forbidden" ? "forbidden" : "invalid", at: Date.now() };
  clearContentCache();
  refresh();
  return { error: null, done: intent === "reset" ? "reset" : "saved", at: Date.now() };
}
