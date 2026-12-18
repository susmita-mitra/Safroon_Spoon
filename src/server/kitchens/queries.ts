import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Kitchens the caller belongs to and their settings (membership-checked in SQL, migration 0014). */

export interface MyKitchen {
  id: string;
  name: string;
  slug: string;
  status: "draft" | "pending_review" | "active" | "suspended" | "closed";
  memberRole: "owner" | "staff";
}

export async function listMyKitchens(userId: string): Promise<MyKitchen[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("business_members")
    .select("member_role, businesses(id, name, slug, status, kind)")
    .eq("user_id", userId);
  if (error || !data) return null;
  type B = { id: string; name: string; slug: string; status: MyKitchen["status"]; kind: string };
  return data
    .map((m) => ({ role: m.member_role as MyKitchen["memberRole"], b: (Array.isArray(m.businesses) ? m.businesses[0] : m.businesses) as B | null }))
    .filter((x): x is { role: MyKitchen["memberRole"]; b: B } => Boolean(x.b) && x.b!.kind === "home_chef")
    .map(({ role, b }) => ({ id: b.id, name: b.name, slug: b.slug, status: b.status, memberRole: role }))
    .sort((a, z) => a.name.localeCompare(z.name));
}

export interface KitchenSettings {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  story: string | null;
  city: string | null;
  countryCode: string;
  currency: string;
  timeZone: string;
  status: MyKitchen["status"];
  acceptingOrders: boolean;
  temporarilyClosed: boolean;
  isDemo: boolean;
  isOwner: boolean;
  cuisineTags: string[];
  offersPickup: boolean;
  offersDelivery: boolean;
  deliveryFeeMinor: number;
  defaultLeadTimeMinutes: number;
  dailyOrderLimit: number | null;
  hours: { weekday: number; opens: string; closes: string }[];
  closures: { id: string; startsOn: string; endsOn: string; reason: string | null }[];
}

/** null = not a member / not found; undefined = unavailable (e.g. migration 0014 not applied). */
export async function getKitchenSettings(businessId: string): Promise<KitchenSettings | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("kitchen_settings", { p_business_id: businessId });
  if (error) return undefined;
  if (!data) return null;
  const s = data as Record<string, unknown>;
  return {
    id: String(s.id),
    slug: String(s.slug),
    name: String(s.name),
    tagline: (s.tagline as string | null) ?? null,
    description: (s.description as string | null) ?? null,
    story: (s.story as string | null) ?? null,
    city: (s.city as string | null) ?? null,
    countryCode: String(s.country_code).trim(),
    currency: String(s.currency).trim(),
    timeZone: String(s.time_zone),
    status: s.status as MyKitchen["status"],
    acceptingOrders: Boolean(s.accepting_orders),
    temporarilyClosed: Boolean(s.temporarily_closed),
    isDemo: Boolean(s.is_demo),
    isOwner: Boolean(s.is_owner),
    cuisineTags: (s.cuisine_tags as string[]) ?? [],
    offersPickup: Boolean(s.offers_pickup),
    offersDelivery: Boolean(s.offers_delivery),
    deliveryFeeMinor: Number(s.delivery_fee_minor ?? 0),
    defaultLeadTimeMinutes: Number(s.default_lead_time_minutes ?? 0),
    dailyOrderLimit: s.daily_order_limit === null || s.daily_order_limit === undefined ? null : Number(s.daily_order_limit),
    hours: ((s.hours as { weekday: number; opens: string; closes: string }[]) ?? []).map((h) => ({ weekday: Number(h.weekday), opens: h.opens, closes: h.closes })),
    closures: ((s.closures as { id: string; starts_on: string; ends_on: string; reason: string | null }[]) ?? []).map((c) => ({
      id: c.id,
      startsOn: c.starts_on,
      endsOn: c.ends_on,
      reason: c.reason,
    })),
  };
}

/** Picks the kitchen from ?b= (must be one of the caller's) or the first one. */
export function pickKitchen(kitchens: MyKitchen[], requested: string | string[] | undefined): MyKitchen | null {
  const id = typeof requested === "string" ? requested : undefined;
  return kitchens.find((k) => k.id === id) ?? kitchens[0] ?? null;
}

export interface KitchenOrderStats {
  open: number;
  today: number;
  refundRequests: number;
}

/** Counts per kitchen slug from the caller's kitchen orders ("today" in each kitchen's own time zone). */
export function kitchenOrderStats(
  orders: { kitchen: { slug: string; timeZone: string }; scheduledFor: string; status: string; refundStatus: string | null }[],
  now = new Date(),
): Record<string, KitchenOrderStats> {
  const day = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const out: Record<string, KitchenOrderStats> = {};
  for (const o of orders) {
    const s = (out[o.kitchen.slug] ??= { open: 0, today: 0, refundRequests: 0 });
    const open = !["completed", "cancelled", "rejected"].includes(o.status);
    if (open) s.open += 1;
    if (open && day(new Date(o.scheduledFor), o.kitchen.timeZone) === day(now, o.kitchen.timeZone)) s.today += 1;
    if (o.refundStatus === "requested") s.refundRequests += 1;
  }
  return out;
}

/** The kitchen's district + area (0031). Null before that migration is applied or on error. */
export async function getKitchenLocation(businessId: string): Promise<{ district: string | null; area: string | null } | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("businesses").select("district_key, area").eq("id", businessId).maybeSingle();
  if (error || !data) return null;
  const row = data as { district_key: string | null; area: string | null };
  return { district: row.district_key, area: row.area };
}
