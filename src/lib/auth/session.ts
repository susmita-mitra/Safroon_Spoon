import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { can, isRole, type Permission, type Role } from "./roles";

export interface SessionProfile {
  displayName: string;
  locale: "en" | "bn";
  countryCode: string;
  defaultCurrency: string;
  onboardingCompleted: boolean;
}

export interface Session {
  userId: string;
  email: string | null;
  roles: Role[];
  profile: SessionProfile | null;
}

/**
 * Current session, verified server-side. `getClaims()` validates the JWT
 * signature (never trust the raw cookie). Roles are read through RLS
 * (`current_user_roles()` only ever answers about the caller).
 * Cached per request.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const userId = data.claims.sub;

  const [rolesRes, profileRes] = await Promise.all([
    supabase.rpc("current_user_roles"),
    supabase
      .from("profiles")
      .select("display_name, locale, country_code, default_currency, onboarding_completed_at")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  const roles = Array.isArray(rolesRes.data) ? rolesRes.data.filter(isRole) : [];
  const p = profileRes.data;
  return {
    userId,
    email: typeof data.claims.email === "string" ? data.claims.email : null,
    roles,
    profile: p
      ? {
          displayName: p.display_name,
          locale: p.locale === "bn" ? "bn" : "en",
          countryCode: p.country_code,
          defaultCurrency: p.default_currency,
          onboardingCompleted: Boolean(p.onboarding_completed_at),
        }
      : null,
  };
});

/** For pages/actions that need a signed-in user. Redirects to /login otherwise. */
export async function requireUser(next = "/app"): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

export class PermissionError extends Error {
  constructor(public readonly permission: Permission) {
    super(`Missing permission: ${permission}`);
    this.name = "PermissionError";
  }
}

/** Server-side permission gate. Throws PermissionError (callers render a denied state). */
export async function requirePermission(permission: Permission, next = "/app"): Promise<Session> {
  const session = await requireUser(next);
  if (!can(session.roles, permission)) throw new PermissionError(permission);
  return session;
}
