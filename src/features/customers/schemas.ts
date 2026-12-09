import { z } from "zod";
import { SUPPORTED_REGIONS } from "@/config/regions";

/**
 * Customer feature validation (favourites + address book). Shared by the client
 * form (UX only) and the Server Actions (authoritative). Messages are i18n KEYS
 * under `customers.errors.*`. The database re-checks everything (0010).
 */

export const ADDRESS_LIMIT = 10;
export const FAVORITES_LIMIT = 500;
export const ADDRESS_COUNTRIES = SUPPORTED_REGIONS.map((r) => r.country) as [string, ...string[]];

const KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * Normalise a phone number to E.164, or return null when it cannot be one.
 * Accepts Bengali digits, spaces, dashes, dots and brackets. Bangladesh mobile
 * numbers may be typed locally (`01712-345678`, `8801712345678`).
 */
export function normalizePhone(raw: string, countryCode: string): string | null {
  const ascii = raw.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  const compact = ascii.replace(/[\s\-().]/g, "");
  if (!compact) return null;
  let e164: string;
  if (compact.startsWith("+")) e164 = compact;
  else if (compact.startsWith("00")) e164 = `+${compact.slice(2)}`;
  else if (countryCode === "BD" && /^01[3-9]\d{8}$/.test(compact)) e164 = `+88${compact}`;
  else if (countryCode === "BD" && /^8801[3-9]\d{8}$/.test(compact)) e164 = `+${compact}`;
  else return null;
  if (!/^\+[1-9]\d{6,14}$/.test(e164)) return null;
  if (e164.startsWith("+880") && !/^\+8801[3-9]\d{8}$/.test(e164)) return null;
  return e164;
}

const text = (max: number) => z.string().trim().max(max, "tooLong");
const required = (max: number) => text(max).min(1, "required");

export const addressSchema = z
  .object({
    label: required(40),
    recipientName: required(80),
    phone: text(30).optional().default(""),
    countryCode: z.enum(ADDRESS_COUNTRIES, { error: "required" }),
    districtKey: z.string().trim().max(40).optional().default(""),
    area: text(80).optional().default(""),
    addressLine: required(200),
    landmark: text(120).optional().default(""),
    city: text(80).optional().default(""),
    postalCode: text(20).optional().default(""),
    deliveryNotes: text(300).optional().default(""),
    isDefault: z.boolean().optional().default(false),
    /** Optional map pin (WGS84). Both or neither. */
    latitude: z.number().min(-90).max(90).nullable().optional().default(null),
    longitude: z.number().min(-180).max(180).nullable().optional().default(null),
  })
  .superRefine((v, ctx) => {
    if (v.countryCode === "BD") {
      if (!KEY.test(v.districtKey)) ctx.addIssue({ code: "custom", path: ["districtKey"], message: "districtRequired" });
    } else if (!v.city) {
      ctx.addIssue({ code: "custom", path: ["city"], message: "required" });
    }
    if ((v.latitude === null) !== (v.longitude === null)) {
      ctx.addIssue({ code: "custom", path: ["latitude"], message: "pinInvalid" });
    }
    if (v.phone && !normalizePhone(v.phone, v.countryCode)) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: "phoneInvalid" });
    }
  });

export type AddressInput = z.input<typeof addressSchema>;
export type AddressValues = z.output<typeof addressSchema>;

export const addressIdSchema = z.uuid();

export const favoriteSchema = z.object({
  kind: z.enum(["dish", "kitchen"]),
  slug: z.string().regex(KEY).max(100),
  intent: z.enum(["save", "remove"]),
});

export type CustomerErrorKey =
  | "generic"
  | "notConfigured"
  | "signInRequired"
  | "forbidden"
  | "notFound"
  | "addressLimit"
  | "favoritesLimit";

export type CustomerActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: CustomerErrorKey; fieldErrors?: Record<string, string> };
