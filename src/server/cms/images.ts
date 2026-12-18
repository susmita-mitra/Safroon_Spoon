import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SLOT_BY_SITE_SRC } from "@/content/image-slots";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";

/**
 * CMS photo overrides (migration 0029), read with the PUBLIC key (site photos are public).
 * Cached 30 s per server instance like the text overrides; fails soft to the bundled photos.
 */
const TTL_MS = 30_000;
export const SITE_IMAGES_BUCKET = "site-images";
let cache: { at: number; rows: Map<string, string> } | null = null;

export async function loadImageOverrides(): Promise<Map<string, string>> {
  if (!isSupabaseConfigured) return new Map();
  if (cache && Date.now() - cache.at < TTL_MS) return cache.rows;
  try {
    const db = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.from("image_overrides").select("slot, path").limit(500);
    if (error) throw error;
    cache = { at: Date.now(), rows: new Map((data ?? []).map((r) => [String(r.slot), String(r.path)])) };
  } catch {
    cache = { at: Date.now(), rows: cache?.rows ?? new Map() };
  }
  return cache.rows;
}

export function clearImageCache() {
  cache = null;
}

export function publicImageUrl(path: string): string {
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${SITE_IMAGES_BUCKET}/${path}`;
}

/**
 * Returns `img(defaultSrc, slot?)`: the uploaded replacement if an admin set one, else the
 * default. Without `slot`, a SITE_PHOTOS path finds its own slot; any other path is unchanged.
 */
export async function getImageResolver(): Promise<(defaultSrc: string, slot?: string) => string> {
  const rows = await loadImageOverrides();
  return (defaultSrc, slot) => {
    const key = slot ?? SLOT_BY_SITE_SRC.get(defaultSrc);
    const path = key ? rows.get(key) : undefined;
    return path ? publicImageUrl(path) : defaultSrc;
  };
}
