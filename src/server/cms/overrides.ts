import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import type { OverrideRow } from "./messages";

/**
 * Loads CMS text overrides with the PUBLIC key (the table is public site text).
 * Cached in memory for 30 s per server instance; a save clears this instance's cache.
 * Fails soft: on any error the bundled text is used.
 */
const TTL_MS = 30_000;
let cache: { at: number; rows: OverrideRow[] } | null = null;

export async function loadContentOverrides(): Promise<OverrideRow[]> {
  if (!isSupabaseConfigured) return [];
  if (cache && Date.now() - cache.at < TTL_MS) return cache.rows;
  try {
    const db = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.from("content_overrides").select("key, en, bn").limit(5000);
    if (error) throw error;
    cache = { at: Date.now(), rows: data ?? [] };
  } catch {
    cache = { at: Date.now(), rows: cache?.rows ?? [] };
  }
  return cache.rows;
}

export function clearContentCache() {
  cache = null;
}
