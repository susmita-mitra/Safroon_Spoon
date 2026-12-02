import { z } from "zod";

/**
 * Shared client/server validation. Messages are i18n KEYS under `auth.errors.*`
 * so the same schema produces localised errors in both places.
 * Server actions ALWAYS re-validate — client validation is UX only.
 */
const email = z.string().trim().min(1, "required").max(254).pipe(z.email("invalidEmail"));
const password = z
  .string()
  .min(8, "passwordShort")
  .max(72) // bcrypt limit used by Supabase Auth
  .regex(/[A-Za-zঀ-৿]/, "passwordWeak")
  .regex(/\d|[০-৯]/, "passwordWeak");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "required").max(72),
  next: z.string().optional(),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "nameShort").max(80),
  email,
  password,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({ password });

export const ONBOARDING_ROLES = ["customer", "home_chef", "caterer"] as const;

export const onboardingSchema = z
  .object({
    role: z.enum(ONBOARDING_ROLES, { error: "required" }),
    displayName: z.string().trim().min(2, "nameShort").max(80),
    businessName: z.string().trim().max(100).optional().default(""),
    city: z.string().trim().max(80).optional().default(""),
    countryCode: z.string().trim().regex(/^[A-Z]{2}$/, "required"),
  })
  .superRefine((v, ctx) => {
    if (v.role !== "customer" && v.businessName.length < 2) {
      ctx.addIssue({ code: "custom", path: ["businessName"], message: "businessRequired" });
    }
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type OnboardingInput = z.input<typeof onboardingSchema>;

/** Result envelope returned by every auth server action. */
export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: AuthErrorKey; fieldErrors?: Record<string, string> };

export type AuthErrorKey =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "userExists"
  | "weakPassword"
  | "rateLimited"
  | "linkInvalid"
  | "generic"
  | "notConfigured";
