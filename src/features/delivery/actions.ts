"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DELIVERY_MODES } from "./constants";

/**
 * Delivery actions: authenticate → can() → Zod → RLS client calling the audited SQL
 * functions of migration 0019. The "simulated courier" is a simulation advanced by the
 * kitchen — no courier company is contacted.
 */

export type DeliveryErrorKey =
  | "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "bad_state" | "not_ready"
  | "reason_required" | "not_delivery";
export interface DeliveryFormState { error: DeliveryErrorKey | null; done?: boolean; at?: number }

const KNOWN: readonly DeliveryErrorKey[] = ["forbidden", "invalid", "not_found", "bad_state", "not_ready", "reason_required", "not_delivery"];
const toError = (e: unknown): DeliveryErrorKey => ((KNOWN as readonly string[]).includes(String(e)) ? (e as DeliveryErrorKey) : "generic");

async function run(permission: Permission, fn: string, args: Record<string, unknown>): Promise<DeliveryFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, permission)) return { error: "forbidden" };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[delivery] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { error: "generic" };
  }
  const r = data as { ok?: boolean; error?: string } | null;
  if (!r?.ok) return { error: toError(r?.error) };
  refresh();
  return { error: null, done: true, at: Date.now() };
}

const id = z.uuid();

export async function assignDeliveryAction(_prev: DeliveryFormState, fd: FormData): Promise<DeliveryFormState> {
  const p = z
    .object({ orderId: id, mode: z.enum(DELIVERY_MODES), courierName: z.string().trim().max(60) })
    .safeParse({ orderId: fd.get("orderId"), mode: fd.get("mode"), courierName: fd.get("courierName") ?? "" });
  if (!p.success) return { error: "invalid" };
  return run("orders.fulfil_own", "assign_delivery", { p_order_id: p.data.orderId, p_mode: p.data.mode, p_courier_name: p.data.courierName });
}

export async function advanceDeliveryAction(_prev: DeliveryFormState, fd: FormData): Promise<DeliveryFormState> {
  const p = z
    .object({ orderId: id, status: z.enum(["picked_up", "on_the_way", "delivered", "failed", "returned"]), note: z.string().trim().max(300) })
    .safeParse({ orderId: fd.get("orderId"), status: fd.get("status"), note: fd.get("note") ?? "" });
  if (!p.success) return { error: "invalid" };
  if (p.data.status === "failed" && !p.data.note) return { error: "reason_required" };
  return run("orders.fulfil_own", "advance_delivery", { p_order_id: p.data.orderId, p_status: p.data.status, p_note: p.data.note });
}

const coord = (min: number, max: number) => z.union([z.literal(""), z.coerce.number().min(min).max(max)]);
export async function saveDeliverySettingsAction(_prev: DeliveryFormState, fd: FormData): Promise<DeliveryFormState> {
  const p = z
    .object({ businessId: id, windowMinutes: z.coerce.number().int().min(10).max(240), lat: coord(-90, 90), lng: coord(-180, 180) })
    .refine((v) => (v.lat === "") === (v.lng === ""))
    .safeParse({ businessId: fd.get("businessId"), windowMinutes: fd.get("windowMinutes"), lat: fd.get("lat") ?? "", lng: fd.get("lng") ?? "" });
  if (!p.success) return { error: "invalid" };
  const v = p.data;
  return run("business.manage_own", "save_delivery_settings", {
    p_business_id: v.businessId, p_window_minutes: v.windowMinutes, p_latitude: v.lat === "" ? null : v.lat, p_longitude: v.lng === "" ? null : v.lng,
  });
}
