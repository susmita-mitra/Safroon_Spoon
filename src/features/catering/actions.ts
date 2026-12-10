"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fromMajor } from "@/lib/money";
import { DELIVERY_PREFS, EVENT_TYPES, SERVICE_STYLES } from "./constants";

/**
 * Catering actions: authenticate → can() → Zod → RLS client calling the audited,
 * membership-checked SQL functions of migration 0016 (which validate again and do
 * every money calculation). Online deposits are SIMULATED — no money moves.
 */

export type CateringErrorKey =
  | "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "bad_state" | "own_kitchen"
  | "guests_out_of_range" | "too_soon" | "too_far" | "too_many_open" | "invalid_total" | "expired" | "exceeds_balance";
export interface CateringFormState {
  error: CateringErrorKey | null;
  done?: boolean;
  /** Server timestamp of a successful action — lets a form re-key (clear) after success. */
  at?: number;
  fieldErrors?: Record<string, string>;
}

const KNOWN: readonly CateringErrorKey[] = [
  "forbidden", "invalid", "not_found", "bad_state", "own_kitchen", "guests_out_of_range", "too_soon", "too_far",
  "too_many_open", "invalid_total", "expired", "exceeds_balance",
];
const toError = (e: unknown): CateringErrorKey => ((KNOWN as readonly string[]).includes(String(e)) ? (e as CateringErrorKey) : "generic");

type RpcResult = { ok?: boolean; error?: string; id?: string } | null;

async function call(permission: Permission, fn: string, args: Record<string, unknown>): Promise<{ state: CateringFormState; data?: RpcResult }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { state: { error: "notConfigured" } };
  const session = await getSession();
  if (!session) return { state: { error: "signInRequired" } };
  if (!can(session.roles, permission)) return { state: { error: "forbidden" } };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[catering] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { state: { error: "generic" } };
  }
  const r = data as RpcResult;
  if (!r?.ok) return { state: { error: toError(r?.error) }, data: r };
  return { state: { error: null, done: true, at: Date.now() }, data: r };
}

async function run(permission: Permission, fn: string, args: Record<string, unknown>): Promise<CateringFormState> {
  const { state } = await call(permission, fn, args);
  if (state.done) refresh();
  return state;
}

const id = z.uuid();
const major = z.string().trim().regex(/^\d{1,10}(\.\d{1,3})?$/, "invalid");
const currency = z.string().regex(/^[A-Z]{3}$/);
const fieldErrors = (e: z.ZodError) =>
  Object.fromEntries(e.issues.map((i) => [String(i.path[0] ?? "form"), i.message])) as Record<string, string>;
/** Major-unit string → integer minor units (throws on too many decimals; caught by callers). */
const toMinor = (value: string, cur: string) => fromMajor(value, cur).amountMinor;

// ---------------------------------------------------------------- kitchen: profile
const profileSchema = z
  .object({
    businessId: id,
    acceptsCatering: z.boolean(),
    minGuests: z.coerce.number().int().min(1, "guestRange").max(5000, "guestRange"),
    maxGuests: z.coerce.number().int().min(1, "guestRange").max(5000, "guestRange"),
    leadDays: z.coerce.number().int().min(0, "leadRange").max(180, "leadRange"),
    eventTypes: z.array(z.enum(EVENT_TYPES)).max(EVENT_TYPES.length),
    note: z.string().trim().max(1000, "tooLong"),
  })
  .refine((v) => v.minGuests <= v.maxGuests, { path: ["maxGuests"], message: "minAboveMax" });

export async function saveCateringProfileAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = profileSchema.safeParse({
    businessId: fd.get("businessId"),
    acceptsCatering: fd.get("acceptsCatering") === "on",
    minGuests: fd.get("minGuests") || 0,
    maxGuests: fd.get("maxGuests") || 0,
    leadDays: fd.get("leadDays") ?? 0,
    eventTypes: fd.getAll("eventTypes").map(String),
    note: fd.get("note") ?? "",
  });
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  return run("business.manage_own", "save_catering_profile", {
    p_business_id: v.businessId,
    p: { accepts_catering: v.acceptsCatering, min_guests: v.minGuests, max_guests: v.maxGuests, lead_days: v.leadDays, event_types: v.eventTypes, note: v.note },
  });
}

// ---------------------------------------------------------------- kitchen: packages
const packageSchema = z
  .object({
    businessId: id,
    packageId: z.union([z.literal(""), id]),
    currency,
    name: z.string().trim().min(2, "nameShort").max(80, "tooLong"),
    nameBn: z.string().trim().max(80, "tooLong"),
    description: z.string().trim().max(1000, "tooLong"),
    items: z.array(z.string().trim().min(1).max(120, "tooLong")).max(30, "tooMany"),
    price: major,
    minGuests: z.coerce.number().int().min(1, "guestRange").max(5000, "guestRange"),
    maxGuests: z.union([z.literal(""), z.coerce.number().int().min(1, "guestRange").max(5000, "guestRange")]),
  })
  .refine((v) => v.maxGuests === "" || v.minGuests <= v.maxGuests, { path: ["maxGuests"], message: "minAboveMax" });

export async function savePackageAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = packageSchema.safeParse({
    businessId: fd.get("businessId"),
    packageId: fd.get("packageId") ?? "",
    currency: fd.get("currency"),
    name: fd.get("name") ?? "",
    nameBn: fd.get("nameBn") ?? "",
    description: fd.get("description") ?? "",
    items: String(fd.get("items") ?? "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
    price: fd.get("price") ?? "",
    minGuests: fd.get("minGuests") || 0,
    maxGuests: fd.get("maxGuests") ?? "",
  });
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  let price: number;
  try {
    price = toMinor(v.price, v.currency);
  } catch {
    return { error: "invalid", fieldErrors: { price: "invalid" } };
  }
  if (price < 1) return { error: "invalid", fieldErrors: { price: "invalid" } };
  return run("catering.packages.manage_own", "save_catering_package", {
    p_business_id: v.businessId,
    p_package_id: v.packageId || null,
    p: {
      name: v.name, name_bn: v.nameBn, description: v.description, items: v.items, price_per_person_minor: price,
      min_guests: v.minGuests, max_guests: v.maxGuests === "" ? null : v.maxGuests,
    },
  });
}

export async function setPackagePublishedAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = z.object({ packageId: id, publish: z.enum(["0", "1"]) }).safeParse({ packageId: fd.get("packageId"), publish: fd.get("publish") });
  if (!parsed.success) return { error: "invalid" };
  return run("catering.packages.manage_own", "set_catering_package_published", { p_package_id: parsed.data.packageId, p_published: parsed.data.publish === "1" });
}

export async function deletePackageAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = id.safeParse(fd.get("packageId"));
  if (!parsed.success) return { error: "invalid" };
  return run("catering.packages.manage_own", "delete_catering_package", { p_package_id: parsed.data });
}

// ---------------------------------------------------------------- customer: request
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid");
const inquirySchema = z.object({
  businessId: id,
  currency,
  packageId: z.union([z.literal(""), id]),
  eventType: z.enum(EVENT_TYPES, { message: "required" }),
  eventDate: isoDate,
  eventTime: z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/, "invalid")]),
  venue: z.string().trim().max(200, "tooLong"),
  city: z.string().trim().min(1, "required").max(80, "tooLong"),
  guestCount: z.coerce.number({ message: "required" }).int().min(1, "guestRange").max(5000, "guestRange"),
  budget: z.union([z.literal(""), major]),
  cuisine: z.string().trim().max(80, "tooLong"),
  dietary: z.string().trim().max(500, "tooLong"),
  serviceStyle: z.enum(SERVICE_STYLES),
  deliveryPreference: z.enum(DELIVERY_PREFS),
  instructions: z.string().trim().max(2000, "tooLong"),
});

export async function submitInquiryAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = inquirySchema.safeParse({
    businessId: fd.get("businessId"),
    currency: fd.get("currency"),
    packageId: fd.get("packageId") ?? "",
    eventType: fd.get("eventType") ?? "",
    eventDate: fd.get("eventDate") ?? "",
    eventTime: fd.get("eventTime") ?? "",
    venue: fd.get("venue") ?? "",
    city: fd.get("city") ?? "",
    guestCount: fd.get("guestCount") || undefined,
    budget: fd.get("budget") ?? "",
    cuisine: fd.get("cuisine") ?? "",
    dietary: fd.get("dietary") ?? "",
    serviceStyle: fd.get("serviceStyle") ?? "buffet",
    deliveryPreference: fd.get("deliveryPreference") ?? "delivery",
    instructions: fd.get("instructions") ?? "",
  });
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  let budget: number | null = null;
  if (v.budget) {
    try {
      budget = toMinor(v.budget, v.currency);
    } catch {
      return { error: "invalid", fieldErrors: { budget: "invalid" } };
    }
    if (budget < 1) budget = null;
  }
  const { state, data } = await call("catering.request", "submit_catering_inquiry", {
    p_business_id: v.businessId,
    p: {
      package_id: v.packageId || null, event_type: v.eventType, event_date: v.eventDate, event_time: v.eventTime || null,
      venue: v.venue, city: v.city, guest_count: v.guestCount, budget_minor: budget, cuisine: v.cuisine, dietary: v.dietary,
      service_style: v.serviceStyle, delivery_preference: v.deliveryPreference, instructions: v.instructions,
    },
  });
  if (!state.done || !data?.id) {
    const field = state.error === "guests_out_of_range" ? "guestCount" : state.error === "too_soon" || state.error === "too_far" ? "eventDate" : null;
    return field ? { ...state, fieldErrors: { [field]: state.error! } } : state;
  }
  redirect(`/app/catering-requests/${data.id}?sent=1`);
}

const inquiryOnly = (fd: FormData) => id.safeParse(fd.get("inquiryId"));

export async function cancelInquiryAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const p = inquiryOnly(fd);
  if (!p.success) return { error: "invalid" };
  return run("catering.request", "cancel_catering_inquiry", { p_inquiry_id: p.data });
}

export async function acceptQuoteAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = z.object({ quoteId: id, method: z.enum(["simulated_online", "cash"]) }).safeParse({ quoteId: fd.get("quoteId"), method: fd.get("method") });
  if (!parsed.success) return { error: "invalid", fieldErrors: { method: "required" } };
  return run("catering.request", "accept_catering_quote", { p_quote_id: parsed.data.quoteId, p_method: parsed.data.method });
}

/** Either party. The SQL decides the side (customer / kitchen) from membership. */
export async function postMessageAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = z.object({ inquiryId: id, body: z.string().trim().min(1, "required").max(2000, "tooLong") })
    .safeParse({ inquiryId: fd.get("inquiryId"), body: fd.get("body") ?? "" });
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  const session = await getSession();
  const permission: Permission = session && can(session.roles, "catering.request") ? "catering.request" : "catering.quotes.manage_own";
  return run(permission, "post_catering_message", { p_inquiry_id: parsed.data.inquiryId, p_body: parsed.data.body });
}

// ---------------------------------------------------------------- kitchen: inquiry handling
export async function markReviewingAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const p = inquiryOnly(fd);
  if (!p.success) return { error: "invalid" };
  return run("catering.quotes.manage_own", "mark_catering_inquiry_reviewing", { p_inquiry_id: p.data });
}

export async function declineInquiryAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = z.object({ inquiryId: id, reason: z.string().trim().max(500, "tooLong") }).safeParse({ inquiryId: fd.get("inquiryId"), reason: fd.get("reason") ?? "" });
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  return run("catering.quotes.manage_own", "decline_catering_inquiry", { p_inquiry_id: parsed.data.inquiryId, p_reason: parsed.data.reason });
}

const quoteLine = z.object({
  kind: z.enum(["per_person", "fixed", "extra"]),
  label: z.string().trim().min(1, "required").max(120, "tooLong"),
  quantity: z.coerce.number().int().min(1).max(100000),
  unit: major,
});
const quoteSchema = z.object({
  inquiryId: id,
  currency,
  guestCount: z.coerce.number().int().min(1, "guestRange").max(5000, "guestRange"),
  lines: z.array(quoteLine).min(1, "linesRequired").max(40, "tooMany"),
  discount: z.union([z.literal(""), major]),
  depositPercent: z.coerce.number().int().min(0, "percentRange").max(100, "percentRange"),
  validUntil: isoDate,
  note: z.string().trim().max(1000, "tooLong"),
});

export async function sendQuoteAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  let lines: unknown = [];
  try {
    lines = JSON.parse(String(fd.get("lines") ?? "[]"));
  } catch {
    return { error: "invalid", fieldErrors: { lines: "invalid" } };
  }
  const parsed = quoteSchema.safeParse({
    inquiryId: fd.get("inquiryId"),
    currency: fd.get("currency"),
    guestCount: fd.get("guestCount") || 0,
    lines,
    discount: fd.get("discount") ?? "",
    depositPercent: fd.get("depositPercent") ?? 0,
    validUntil: fd.get("validUntil") ?? "",
    note: fd.get("note") ?? "",
  });
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  let items: { kind: string; label: string; quantity: number; unit_minor: number }[];
  let discount = 0;
  try {
    items = v.lines.map((l) => ({ kind: l.kind, label: l.label, quantity: l.kind === "per_person" ? v.guestCount : l.quantity, unit_minor: toMinor(l.unit, v.currency) }));
    if (v.discount) discount = toMinor(v.discount, v.currency);
  } catch {
    return { error: "invalid", fieldErrors: { lines: "invalid" } };
  }
  const { state } = await call("catering.quotes.manage_own", "send_catering_quote", {
    p_inquiry_id: v.inquiryId,
    p: { guest_count: v.guestCount, items, discount_minor: discount, deposit_percent: v.depositPercent, valid_until: v.validUntil, note: v.note },
  });
  if (state.done) refresh();
  return state.error === "invalid_total" ? { ...state, fieldErrors: { discount: "invalid_total" } } : state;
}

export async function confirmBookingAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const p = inquiryOnly(fd);
  if (!p.success) return { error: "invalid" };
  return run("catering.bookings.manage_own", "confirm_catering_booking", { p_inquiry_id: p.data });
}

export async function recordPaymentAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = z.object({ inquiryId: id, currency, kind: z.enum(["deposit", "balance"]), amount: major })
    .safeParse({ inquiryId: fd.get("inquiryId"), currency: fd.get("currency"), kind: fd.get("kind"), amount: fd.get("amount") ?? "" });
  if (!parsed.success) return { error: "invalid", fieldErrors: fieldErrors(parsed.error) };
  let amount: number;
  try {
    amount = toMinor(parsed.data.amount, parsed.data.currency);
  } catch {
    return { error: "invalid", fieldErrors: { amount: "invalid" } };
  }
  if (amount < 1) return { error: "invalid", fieldErrors: { amount: "invalid" } };
  return run("catering.bookings.manage_own", "record_catering_payment", { p_inquiry_id: parsed.data.inquiryId, p_kind: parsed.data.kind, p_amount_minor: amount });
}

export async function advanceBookingAction(_prev: CateringFormState, fd: FormData): Promise<CateringFormState> {
  const parsed = z.object({ inquiryId: id, to: z.enum(["in_preparation", "completed"]) }).safeParse({ inquiryId: fd.get("inquiryId"), to: fd.get("to") });
  if (!parsed.success) return { error: "invalid" };
  return run("catering.bookings.manage_own", "advance_catering_booking", { p_inquiry_id: parsed.data.inquiryId, p_to: parsed.data.to });
}
