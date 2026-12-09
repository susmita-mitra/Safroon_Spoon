import { describe, expect, it } from "vitest";
import { addressSchema, favoriteSchema, normalizePhone } from "./schemas";

describe("normalizePhone", () => {
  it.each([
    ["01712345678", "BD", "+8801712345678"],
    ["01712-345678", "BD", "+8801712345678"],
    ["০১৭১২-৩৪৫৬৭৮", "BD", "+8801712345678"],
    ["8801912345678", "BD", "+8801912345678"],
    ["+880 1812 345678", "BD", "+8801812345678"],
    ["00447700900123", "GB", "+447700900123"],
    ["+44 (7700) 900.123", "GB", "+447700900123"],
  ])("%s (%s) → %s", (raw, cc, out) => expect(normalizePhone(raw, cc)).toBe(out));

  it.each([
    ["01212345678", "BD"], // 012 is not a mobile prefix
    ["0171234567", "BD"], // too short
    ["+88017123456789", "BD"], // too long for BD
    ["07700900123", "GB"], // local format outside BD needs a country code
    ["+0123456789", "GB"],
    ["call me", "BD"],
    ["", "BD"],
  ])("rejects %s (%s)", (raw, cc) => expect(normalizePhone(raw, cc)).toBeNull());
});

const base = {
  label: "Home",
  recipientName: "Rina",
  countryCode: "BD",
  districtKey: "dhaka",
  addressLine: "House 12, Road 5",
};
const issues = (input: Record<string, unknown>) => {
  const r = addressSchema.safeParse(input);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
};

describe("addressSchema", () => {
  it("accepts a minimal Bangladesh address and fills optional fields", () => {
    const r = addressSchema.parse(base);
    expect(r).toMatchObject({ phone: "", area: "", isDefault: false, countryCode: "BD" });
  });

  it("requires a district in Bangladesh and a city elsewhere", () => {
    expect(issues({ ...base, districtKey: "" })).toEqual({ districtKey: "districtRequired" });
    expect(issues({ ...base, districtKey: "Dhaka; drop" })).toEqual({ districtKey: "districtRequired" });
    expect(issues({ ...base, countryCode: "GB", districtKey: "" })).toEqual({ city: "required" });
    expect(addressSchema.safeParse({ ...base, countryCode: "GB", city: "London" }).success).toBe(true);
  });

  it("only accepts supported countries", () => {
    expect(issues({ ...base, countryCode: "ZZ" })).toHaveProperty("countryCode");
  });

  it("validates phone numbers and lengths", () => {
    expect(issues({ ...base, phone: "12345" })).toEqual({ phone: "phoneInvalid" });
    expect(issues({ ...base, phone: "01712345678" })).toEqual({});
    expect(issues({ ...base, label: "  " })).toEqual({ label: "required" });
    expect(issues({ ...base, deliveryNotes: "x".repeat(301) })).toEqual({ deliveryNotes: "tooLong" });
  });
});

describe("favoriteSchema", () => {
  it("accepts slugs and rejects anything else", () => {
    expect(favoriteSchema.safeParse({ kind: "dish", slug: "chicken-bhuna-ruma", intent: "save" }).success).toBe(true);
    expect(favoriteSchema.safeParse({ kind: "dish", slug: "../etc", intent: "save" }).success).toBe(false);
    expect(favoriteSchema.safeParse({ kind: "order", slug: "x", intent: "save" }).success).toBe(false);
  });
});
