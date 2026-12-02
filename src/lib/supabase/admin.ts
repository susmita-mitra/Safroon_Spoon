import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

/**
 * PRIVILEGED client — BYPASSES RLS. Allowed only in audited server code paths
 * (seeding, demo reset, automation runners, audit-log writes) AFTER an explicit
 * permission check. Never import from client components or pass to AI tools.
 */
export function createSupabaseAdminClient() {
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !serverEnv.SUPABASE_SECRET_KEY) {
    throw new Error("Supabase admin client is not configured (missing URL or secret key).");
  }
  return createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
