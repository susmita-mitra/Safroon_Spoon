import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Catering reads (migration 0016). Every query goes through the RLS-scoped client:
 * inquiries, quotes, messages and payments are visible only to the customer and the
 * kitchen's members; packages and profiles are public only when published/opted in.
 * Functions return `undefined` when the backend is unavailable and `null` when not found.
 */

import { type DeliveryPref, type EventType, type InquiryStatus, type ServiceStyle } from "@/features/catering/constants";
export { EVENT_TYPES, SERVICE_STYLES, DELIVERY_PREFS, INQUIRY_STATUSES, OPEN_STATUSES } from "@/features/catering/constants";
export type { EventType, InquiryStatus } from "@/features/catering/constants";

export interface CateringProfile {
  acceptsCatering: boolean;
  minGuests: number;
  maxGuests: number;
  leadDays: number;
  eventTypes: EventType[];
  note: string | null;
}

export interface CateringPackage {
  id: string;
  businessId: string;
  name: string;
  nameBn: string | null;
  description: string;
  items: string[];
  pricePerPersonMinor: number;
  currency: string;
  minGuests: number;
  maxGuests: number | null;
  isPublished: boolean;
}

export interface InquirySummary {
  id: string;
  businessId: string;
  kitchenName: string;
  kitchenSlug: string;
  customerName: string;
  eventType: EventType;
  eventDate: string;
  guestCount: number;
  city: string;
  status: InquiryStatus;
  currency: string;
  createdAt: string;
}

export interface QuoteItem { id: string; kind: "per_person" | "fixed" | "extra"; label: string; quantity: number; unitMinor: number; lineTotalMinor: number }
export interface Quote {
  id: string;
  version: number;
  status: "sent" | "superseded" | "accepted" | "withdrawn";
  guestCount: number;
  currency: string;
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  depositPercent: number;
  depositMinor: number;
  validUntil: string;
  note: string | null;
  createdAt: string;
  items: QuoteItem[];
}
export interface CateringMessage { id: string; side: "customer" | "kitchen" | "system"; body: string; createdAt: string; mine: boolean }
export interface CateringPayment { id: string; kind: "deposit" | "balance"; amountMinor: number; method: "simulated_online" | "cash"; isSimulated: boolean; createdAt: string }

export interface InquiryDetail extends InquirySummary {
  customerId: string;
  packageName: string | null;
  eventTime: string | null;
  venue: string | null;
  budgetMinor: number | null;
  cuisine: string | null;
  dietary: string | null;
  serviceStyle: ServiceStyle;
  deliveryPreference: DeliveryPref;
  instructions: string | null;
  declineReason: string | null;
  timeZone: string;
  quotes: Quote[];
  messages: CateringMessage[];
  payments: CateringPayment[];
  paidMinor: number;
  booking: { confirmedAt: string } | null;
}

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

function toPackage(r: Row): CateringPackage {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    name: String(r.name),
    nameBn: (r.name_bn as string | null) ?? null,
    description: String(r.description ?? ""),
    items: (r.items as string[]) ?? [],
    pricePerPersonMinor: num(r.price_per_person_minor),
    currency: String(r.currency).trim(),
    minGuests: num(r.min_guests),
    maxGuests: r.max_guests === null || r.max_guests === undefined ? null : num(r.max_guests),
    isPublished: Boolean(r.is_published),
  };
}

const PACKAGE_COLS = "id, business_id, name, name_bn, description, items, price_per_person_minor, currency, min_guests, max_guests, is_published";

export async function getCateringProfile(businessId: string): Promise<CateringProfile | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("catering_profiles")
    .select("accepts_catering, min_guests, max_guests, lead_days, event_types, note")
    .eq("business_id", businessId)
    .maybeSingle();
  if (error) return undefined;
  if (!data) return null;
  return {
    acceptsCatering: Boolean(data.accepts_catering),
    minGuests: num(data.min_guests),
    maxGuests: num(data.max_guests),
    leadDays: num(data.lead_days),
    eventTypes: (data.event_types as EventType[]) ?? [],
    note: (data.note as string | null) ?? null,
  };
}

/** Packages of one kitchen: members see drafts too (RLS), the public only published ones. */
export async function listPackages(businessId: string): Promise<CateringPackage[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("catering_packages")
    .select(PACKAGE_COLS)
    .eq("business_id", businessId)
    .is("deleted_at", null)
    .order("sort_order")
    .order("created_at");
  if (error || !data) return undefined;
  return data.map((r) => toPackage(r as Row));
}

export interface CateringKitchen {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  city: string | null;
  currency: string;
  timeZone: string;
  profile: CateringProfile;
  packages: CateringPackage[];
}

/** Public: active kitchens that accept catering, with their published packages. */
export async function listCateringKitchens(): Promise<CateringKitchen[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("catering_profiles")
    .select("business_id, accepts_catering, min_guests, max_guests, lead_days, event_types, note, businesses(id, slug, name, tagline, city, currency, time_zone, status, deleted_at)")
    .eq("accepts_catering", true);
  if (error || !data) return undefined;
  const kitchens = data
    .map((r) => ({ r, b: one(r.businesses as Row | Row[] | null) }))
    .filter((x): x is { r: (typeof data)[number]; b: Row } => Boolean(x.b) && x.b!.status === "active" && !x.b!.deleted_at);
  if (!kitchens.length) return [];
  const { data: pk } = await supabase
    .from("catering_packages")
    .select(PACKAGE_COLS)
    .in("business_id", kitchens.map((k) => String(k.b.id)))
    .eq("is_published", true)
    .is("deleted_at", null)
    .order("sort_order");
  const packages = (pk ?? []).map((r) => toPackage(r as Row));
  return kitchens
    .map(({ r, b }) => ({
      id: String(b.id),
      slug: String(b.slug),
      name: String(b.name),
      tagline: (b.tagline as string | null) ?? null,
      city: (b.city as string | null) ?? null,
      currency: String(b.currency).trim(),
      timeZone: String(b.time_zone ?? "UTC"),
      profile: {
        acceptsCatering: true,
        minGuests: num(r.min_guests),
        maxGuests: num(r.max_guests),
        leadDays: num(r.lead_days),
        eventTypes: (r.event_types as EventType[]) ?? [],
        note: (r.note as string | null) ?? null,
      },
      packages: packages.filter((p) => p.businessId === String(b.id)),
    }))
    .sort((a, z) => a.name.localeCompare(z.name));
}

/** Public: one kitchen's catering offer by slug (null when it does not take catering). */
export async function getCateringKitchen(slug: string): Promise<CateringKitchen | null | undefined> {
  const all = await listCateringKitchens();
  if (!all) return undefined;
  return all.find((k) => k.slug.toLowerCase() === slug.toLowerCase()) ?? null;
}

const SUMMARY_COLS =
  "id, business_id, customer_name, event_type, event_date, guest_count, city, status, currency, created_at, businesses(name, slug)";

function toSummary(r: Row): InquirySummary {
  const b = one(r.businesses as Row | Row[] | null);
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    kitchenName: String(b?.name ?? ""),
    kitchenSlug: String(b?.slug ?? ""),
    customerName: String(r.customer_name),
    eventType: r.event_type as EventType,
    eventDate: String(r.event_date),
    guestCount: num(r.guest_count),
    city: String(r.city),
    status: r.status as InquiryStatus,
    currency: String(r.currency).trim(),
    createdAt: String(r.created_at),
  };
}

export async function listKitchenInquiries(businessId: string): Promise<InquirySummary[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("catering_inquiries")
    .select(SUMMARY_COLS)
    .eq("business_id", businessId)
    .order("event_date")
    .limit(200);
  if (error || !data) return undefined;
  return data.map((r) => toSummary(r as Row));
}

export async function listMyInquiries(userId: string): Promise<InquirySummary[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("catering_inquiries")
    .select(SUMMARY_COLS)
    .eq("customer_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error || !data) return undefined;
  return data.map((r) => toSummary(r as Row));
}

/** Full detail for either party (RLS decides who may read it). */
export async function getInquiry(id: string, userId: string): Promise<InquiryDetail | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data: r, error } = await supabase
    .from("catering_inquiries")
    .select(
      "id, business_id, customer_name, event_type, event_date, guest_count, city, status, currency, created_at, customer_id, event_time, venue, budget_minor, cuisine, dietary, service_style, delivery_preference, instructions, decline_reason, catering_packages(name), businesses(name, slug, time_zone)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) return undefined;
  if (!r) return null;
  const [quotes, messages, payments, booking] = await Promise.all([
    supabase
      .from("catering_quotes")
      .select("id, version, status, guest_count, currency, subtotal_minor, discount_minor, total_minor, deposit_percent, deposit_minor, valid_until, note, created_at, catering_quote_items(id, kind, label, quantity, unit_minor, line_total_minor, sort_order)")
      .eq("inquiry_id", id)
      .order("version", { ascending: false }),
    supabase.from("catering_messages").select("id, side, body, created_at, sender_id").eq("inquiry_id", id).order("created_at"),
    supabase.from("catering_payments").select("id, kind, amount_minor, method, is_simulated, created_at").eq("inquiry_id", id).order("created_at"),
    supabase.from("catering_bookings").select("confirmed_at").eq("inquiry_id", id).maybeSingle(),
  ]);
  if (quotes.error || messages.error || payments.error) return undefined;
  const row = r as Row;
  const b = one(row.businesses as Row | Row[] | null);
  const pay: CateringPayment[] = (payments.data ?? []).map((p) => ({
    id: String(p.id),
    kind: p.kind as CateringPayment["kind"],
    amountMinor: num(p.amount_minor),
    method: p.method as CateringPayment["method"],
    isSimulated: Boolean(p.is_simulated),
    createdAt: String(p.created_at),
  }));
  return {
    ...toSummary(row),
    customerId: String(row.customer_id),
    packageName: (one(row.catering_packages as Row | Row[] | null)?.name as string | undefined) ?? null,
    eventTime: row.event_time ? String(row.event_time).slice(0, 5) : null,
    venue: (row.venue as string | null) ?? null,
    budgetMinor: row.budget_minor === null || row.budget_minor === undefined ? null : num(row.budget_minor),
    cuisine: (row.cuisine as string | null) ?? null,
    dietary: (row.dietary as string | null) ?? null,
    serviceStyle: row.service_style as InquiryDetail["serviceStyle"],
    deliveryPreference: row.delivery_preference as InquiryDetail["deliveryPreference"],
    instructions: (row.instructions as string | null) ?? null,
    declineReason: (row.decline_reason as string | null) ?? null,
    timeZone: String(b?.time_zone ?? "Asia/Dhaka"),
    quotes: (quotes.data ?? []).map((q) => ({
      id: String(q.id),
      version: num(q.version),
      status: q.status as Quote["status"],
      guestCount: num(q.guest_count),
      currency: String(q.currency).trim(),
      subtotalMinor: num(q.subtotal_minor),
      discountMinor: num(q.discount_minor),
      totalMinor: num(q.total_minor),
      depositPercent: num(q.deposit_percent),
      depositMinor: num(q.deposit_minor),
      validUntil: String(q.valid_until),
      note: (q.note as string | null) ?? null,
      createdAt: String(q.created_at),
      items: ((q.catering_quote_items as Row[]) ?? [])
        .sort((a, z) => num(a.sort_order) - num(z.sort_order))
        .map((i) => ({
          id: String(i.id),
          kind: i.kind as QuoteItem["kind"],
          label: String(i.label),
          quantity: num(i.quantity),
          unitMinor: num(i.unit_minor),
          lineTotalMinor: num(i.line_total_minor),
        })),
    })),
    messages: (messages.data ?? []).map((m) => ({
      id: String(m.id),
      side: m.side as CateringMessage["side"],
      body: String(m.body),
      createdAt: String(m.created_at),
      mine: m.sender_id === userId,
    })),
    payments: pay,
    paidMinor: pay.reduce((s, p) => s + p.amountMinor, 0),
    booking: booking.data ? { confirmedAt: String(booking.data.confirmed_at) } : null,
  };
}
