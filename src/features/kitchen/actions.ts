"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fromMajor } from "@/lib/money";

/**
 * Kitchen dashboard actions: authenticate → can() → Zod → RLS client calling the
 * membership-checked, audited SQL functions of migration 0014 (which re-validate).
 */

export type KitchenErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "invalid_transition" | "hours_required";
export interface KitchenFormState {
  error: KitchenErrorKey | null;
  done?: boolean;
  fieldErrors?: Record<string, string>;
}

const KNOWN: readonly KitchenErrorKey[] = ["forbidden", "invalid", "not_found", "invalid_transition", "hours_required"];
const toError = (e: unknown): KitchenErrorKey => ((KNOWN as readonly string[]).includes(String(e)) ? (e as KitchenErrorKey) : "generic");

async function call(permission: Permission, fn: string, args: Record<string, unknown>): Promise<KitchenFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, permission)) return { error: "forbidden" };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[kitchen] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { error: "generic" };
  }
  const r = data as { ok?: boolean; error?: string } | null;
  if (!r?.ok) return { error: toError(r?.error) };
  refresh();
  return { error: null, done: true };
}

const id = z.uuid();
const money = z.string().trim().regex(/^\d{1,9}(\.\d{1,3})?$/, "invalid");

const profileSchema = z.object({
  businessId: id,
  currency: z.string().regex(/^[A-Z]{3}$/),
  name: z.string().trim().min(2, "nameShort").max(100, "tooLong"),
  tagline: z.string().trim().max(160, "tooLong"),
  description: z.string().trim().max(4000, "tooLong"),
  story: z.string().trim().max(8000, "tooLong"),
  city: z.string().trim().max(80, "tooLong"),
  cuisineTags: z.array(z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)).max(5, "tooMany"),
  offersPickup: z.boolean(),
  offersDelivery: z.boolean(),
  deliveryFee: money,
  leadHours: z.coerce.number().int().min(0).max(336),
  leadMinutes: z.coerce.number().int().min(0).max(59),
  dailyOrderLimit: z.union([z.literal(""), z.coerce.number().int().min(1, "limitRange").max(1000, "limitRange")]),
  acceptingOrders: z.boolean(),
  temporarilyClosed: z.boolean(),
}).refine((v) => v.offersPickup || v.offersDelivery, { path: ["offersPickup"], message: "fulfilmentRequired" });

export async function updateKitchenProfileAction(_prev: KitchenFormState, fd: FormData): Promise<KitchenFormState> {
  const parsed = profileSchema.safeParse({
    businessId: fd.get("businessId"),
    currency: fd.get("currency"),
    name: fd.get("name") ?? "",
    tagline: fd.get("tagline") ?? "",
    description: fd.get("description") ?? "",
    story: fd.get("story") ?? "",
    city: fd.get("city") ?? "",
    cuisineTags: fd.getAll("cuisineTags").map(String),
    offersPickup: fd.get("offersPickup") === "on",
    offersDelivery: fd.get("offersDelivery") === "on",
    deliveryFee: fd.get("deliveryFee") || "0",
    leadHours: fd.get("leadHours") || 0,
    leadMinutes: fd.get("leadMinutes") || 0,
    dailyOrderLimit: fd.get("dailyOrderLimit") ?? "",
    acceptingOrders: fd.get("acceptingOrders") === "on",
    temporarilyClosed: fd.get("temporarilyClosed") === "on",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "invalid", fieldErrors };
  }
  const v = parsed.data;
  let feeMinor: number;
  try {
    feeMinor = fromMajor(v.deliveryFee, v.currency).amountMinor; // integer minor units, never floats
  } catch {
    return { error: "invalid", fieldErrors: { deliveryFee: "invalid" } };
  }
  return call("business.manage_own", "update_kitchen_profile", {
    p_business_id: v.businessId,
    p: {
      name: v.name,
      tagline: v.tagline,
      description: v.description,
      story: v.story,
      city: v.city,
      cuisine_tags: v.cuisineTags,
      offers_pickup: v.offersPickup,
      offers_delivery: v.offersDelivery,
      delivery_fee_minor: feeMinor,
      default_lead_time_minutes: v.leadHours * 60 + v.leadMinutes,
      daily_order_limit: v.dailyOrderLimit === "" ? null : v.dailyOrderLimit,
      accepting_orders: v.acceptingOrders,
      temporarily_closed: v.temporarilyClosed,
    },
  });
}

const hoursSchema = z
  .array(z.object({ weekday: z.number().int().min(1).max(7), opens: z.string().regex(/^\d{2}:\d{2}$/), closes: z.string().regex(/^\d{2}:\d{2}$/) }))
  .max(21)
  .refine((rows) => rows.every((r) => r.opens < r.closes), "invalid");

/** Saves the whole week at once (the SQL function also rejects overlaps). */
export async function setWeeklyHoursAction(businessId: string, hours: unknown): Promise<KitchenFormState> {
  if (!id.safeParse(businessId).success) return { error: "not_found" };
  const parsed = hoursSchema.safeParse(hours);
  if (!parsed.success) return { error: "invalid" };
  return call("availability.manage_own", "set_weekly_hours", { p_business_id: businessId, p_hours: parsed.data });
}

const closureSchema = z
  .object({ businessId: id, startsOn: z.iso.date(), endsOn: z.iso.date(), reason: z.string().trim().max(200) })
  .refine((v) => v.endsOn >= v.startsOn, { path: ["endsOn"], message: "invalid" });

export async function addClosureAction(_prev: KitchenFormState, fd: FormData): Promise<KitchenFormState> {
  const parsed = closureSchema.safeParse({ businessId: fd.get("businessId"), startsOn: fd.get("startsOn"), endsOn: fd.get("endsOn"), reason: fd.get("reason") ?? "" });
  if (!parsed.success) return { error: "invalid" };
  const v = parsed.data;
  return call("availability.manage_own", "add_closure", { p_business_id: v.businessId, p_starts: v.startsOn, p_ends: v.endsOn, p_reason: v.reason });
}

export async function removeClosureAction(_prev: KitchenFormState, fd: FormData): Promise<KitchenFormState> {
  const closureId = id.safeParse(fd.get("closureId"));
  if (!closureId.success) return { error: "not_found" };
  return call("availability.manage_own", "remove_closure", { p_closure_id: closureId.data });
}

export async function submitForReviewAction(_prev: KitchenFormState, fd: FormData): Promise<KitchenFormState> {
  const businessId = id.safeParse(fd.get("businessId"));
  if (!businessId.success) return { error: "not_found" };
  return call("business.manage_own", "submit_kitchen_for_review", { p_business_id: businessId.data });
}

const openKitchenSchema = z.object({
  name: z.string().trim().min(2, "nameShort").max(100, "tooLong"),
  city: z.string().trim().max(80, "tooLong"),
});

/**
 * An existing customer opens their own kitchen (draft). Reuses complete_onboarding,
 * which is idempotent: it adds the home_chef role and creates one kitchen per owner.
 */
export async function openKitchenAction(_prev: KitchenFormState, fd: FormData): Promise<KitchenFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session?.profile) return { error: "signInRequired" };
  const parsed = openKitchenSchema.safeParse({ name: fd.get("name") ?? "", city: fd.get("city") ?? "" });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "invalid", fieldErrors };
  }
  const { data, error } = await supabase.rpc("complete_onboarding", {
    p_role: "home_chef",
    p_display_name: session.profile.displayName,
    p_business_name: parsed.data.name,
    p_city: parsed.data.city || null,
    p_country_code: session.profile.countryCode,
  });
  if (error || !(data as { ok?: boolean } | null)?.ok) {
    if (error) console.error(`[kitchen] open kitchen failed: ${error.code ?? "?"} ${error.message}`);
    return { error: "generic" };
  }
  redirect("/app/kitchen?opened=1");
}

const locationSchema = z.object({
  businessId: id,
  district: z.union([z.literal(""), z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(40)]),
  area: z.union([z.literal(""), z.string().trim().min(2, "invalid").max(60, "tooLong")]),
});

/** Where the kitchen cooks (BD district + area) for location-wise discover (0031 set_kitchen_location). */
export async function setKitchenLocationAction(_prev: KitchenFormState, fd: FormData): Promise<KitchenFormState> {
  const parsed = locationSchema.safeParse({
    businessId: fd.get("businessId"),
    district: fd.get("district") ?? "",
    area: String(fd.get("area") ?? "").trim(),
  });
  if (!parsed.success) return { error: "invalid" };
  return call("business.manage_own", "set_kitchen_location", {
    p_business_id: parsed.data.businessId,
    p_district_key: parsed.data.district || null,
    p_area: parsed.data.area || null,
  });
}
