"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { AuthError } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { isServiceRoleConfigured } from "@/lib/env.server";
import { safeNextPath } from "@/lib/auth/redirect";
import { SUPPORTED_REGIONS } from "@/config/regions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  forgotPasswordSchema,
  onboardingSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type ActionResult,
  type AuthErrorKey,
} from "./schemas";

type Fields = Record<string, unknown>;

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

function mapAuthError(e: AuthError | null): AuthErrorKey {
  switch (e?.code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "user_already_exists":
    case "email_exists":
      return "userExists";
    case "weak_password":
      return "weakPassword";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rateLimited";
    case "otp_expired":
    case "flow_state_expired":
    case "flow_state_not_found":
    case "bad_code_verifier":
      return "linkInvalid";
    default:
      return "generic";
  }
}

/** Pseudonymous email fingerprint for security logs (no raw PII in audit metadata). */
async function emailFingerprint(email: string) {
  const data = new TextEncoder().encode(`khaikhai-audit:${email.trim().toLowerCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** System-side audit for events with no authenticated actor (e.g. failed sign-in). */
async function auditSystem(action: string, outcome: "success" | "failure" | "denied", metadata: Fields) {
  if (!isServiceRoleConfigured) return;
  try {
    await createSupabaseAdminClient().rpc("log_system_event", {
      p_action: action,
      p_outcome: outcome,
      p_metadata: metadata,
      p_actor_type: "anonymous",
    });
  } catch {
    // Auditing must never break sign-in; failures surface in server logs.
    console.error(`[audit] failed to record ${action}`);
  }
}

export async function signInAction(input: Fields): Promise<ActionResult<{ next: string }>> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic", fieldErrors: fieldErrors(parsed.error.issues) };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    const key = mapAuthError(error);
    await auditSystem("auth.sign_in", "failure", { reason: key, email_fp: await emailFingerprint(parsed.data.email) });
    return { ok: false, error: key };
  }
  await supabase.rpc("log_auth_event", { p_action: "auth.sign_in" });
  revalidatePath("/", "layout");
  return { ok: true, data: { next: safeNextPath(parsed.data.next) } };
}

export async function signUpAction(input: Fields): Promise<ActionResult<{ email: string }>> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic", fieldErrors: fieldErrors(parsed.error.issues) };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };

  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/onboarding`,
    },
  });
  // Supabase deliberately returns success for already-registered emails (no account
  // enumeration). We keep that property: same "check your email" response either way.
  if (error && mapAuthError(error) !== "userExists") return { ok: false, error: mapAuthError(error) };
  await auditSystem("auth.sign_up", error ? "failure" : "success", {
    email_fp: await emailFingerprint(parsed.data.email),
  });
  return { ok: true, data: { email: parsed.data.email } };
}

export async function forgotPasswordAction(input: Fields): Promise<ActionResult<{ email: string }>> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic", fieldErrors: fieldErrors(parsed.error.issues) };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password`,
  });
  if (error && mapAuthError(error) === "rateLimited") return { ok: false, error: "rateLimited" };
  await auditSystem("auth.password_reset_requested", "success", {
    email_fp: await emailFingerprint(parsed.data.email),
  });
  // Same response whether or not the account exists (no enumeration).
  return { ok: true, data: { email: parsed.data.email } };
}

export async function resetPasswordAction(input: Fields): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic", fieldErrors: fieldErrors(parsed.error.issues) };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };

  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { ok: false, error: "linkInvalid" };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: mapAuthError(error) };
  await supabase.rpc("log_auth_event", { p_action: "auth.password_reset_completed" });
  return { ok: true };
}

export async function completeOnboardingAction(input: Fields): Promise<ActionResult<{ role: string }>> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic", fieldErrors: fieldErrors(parsed.error.issues) };
  if (!SUPPORTED_REGIONS.some((r) => r.country === parsed.data.countryCode)) {
    return { ok: false, error: "generic", fieldErrors: { countryCode: "required" } };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };

  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { ok: false, error: "linkInvalid" };

  const { data, error } = await supabase.rpc("complete_onboarding", {
    p_role: parsed.data.role,
    p_display_name: parsed.data.displayName,
    p_business_name: parsed.data.role === "customer" ? null : parsed.data.businessName,
    p_city: parsed.data.city || null,
    p_country_code: parsed.data.countryCode,
  });
  const result = data as { ok?: boolean } | null;
  if (error || !result?.ok) return { ok: false, error: "generic" };
  revalidatePath("/", "layout");
  return { ok: true, data: { role: parsed.data.role } };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.rpc("log_auth_event", { p_action: "auth.sign_out" });
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/");
}
