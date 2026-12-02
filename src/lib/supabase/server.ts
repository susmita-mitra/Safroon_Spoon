import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";

/**
 * Request-scoped Supabase client acting AS THE SIGNED-IN USER (RLS enforced).
 * Use this for all user-initiated reads/writes. Returns null when unconfigured.
 *
 * There is no proxy.ts (ADR-002), so session refresh cookies can only be written
 * from Server Actions / Route Handlers; the swallowed error in Server Components
 * is expected and documented by Supabase.
 */
export async function createSupabaseServerClient() {
  if (!isSupabaseConfigured) return null;
  const cookieStore = await cookies();
  return createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL!,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
          } catch {
            // Called from a Server Component — cookies are read-only there.
          }
        },
      },
    },
  );
}
