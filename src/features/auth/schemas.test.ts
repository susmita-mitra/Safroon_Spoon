import { describe, expect, it } from "vitest";
import { onboardingSchema, signInSchema, signUpSchema } from "./schemas";

const firstMessage = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? null : r.error!.issues[0].message;

describe("auth schemas", () => {
  it("validates sign-up input with i18n message keys", () => {
    expect(signUpSchema.safeParse({ fullName: "Rumana", email: "r@x.co", password: "secret123" }).success).toBe(true);
    expect(firstMessage(signUpSchema.safeParse({ fullName: "R", email: "r@x.co", password: "secret123" }))).toBe("nameShort");
    expect(firstMessage(signUpSchema.safeParse({ fullName: "Rumana", email: "nope", password: "secret123" }))).toBe("invalidEmail");
    expect(firstMessage(signUpSchema.safeParse({ fullName: "Rumana", email: "r@x.co", password: "short1" }))).toBe("passwordShort");
    expect(firstMessage(signUpSchema.safeParse({ fullName: "Rumana", email: "r@x.co", password: "lettersonly" }))).toBe("passwordWeak");
  });

  it("accepts Bengali letters and digits in passwords", () => {
    expect(signUpSchema.safeParse({ fullName: "রুমানা", email: "r@x.co", password: "খাবার১২৩৪৫" }).success).toBe(true);
  });

  it("trims email and requires password on sign-in", () => {
    const r = signInSchema.safeParse({ email: "  a@b.co ", password: "x" });
    expect(r.success && r.data.email).toBe("a@b.co");
    expect(firstMessage(signInSchema.safeParse({ email: "a@b.co", password: "" }))).toBe("required");
  });

  it("requires a business name for cooks but not customers, and never admin roles", () => {
    expect(onboardingSchema.safeParse({ role: "customer", displayName: "Ana", countryCode: "BD" }).success).toBe(true);
    const r = onboardingSchema.safeParse({ role: "home_chef", displayName: "Ana", countryCode: "BD" });
    expect(r.success).toBe(false);
    expect(firstMessage(r)).toBe("businessRequired");
    expect(onboardingSchema.safeParse({ role: "super_admin", displayName: "Ana", countryCode: "BD" }).success).toBe(false);
  });
});
