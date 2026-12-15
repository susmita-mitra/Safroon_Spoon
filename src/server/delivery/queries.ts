import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DeliveryMode, DeliveryStatus } from "@/features/delivery/constants";

/** Delivery reads (migration 0019). Fail soft: undefined = unavailable, null = not a delivery order / not visible. */

export interface Pin { lat: number; lng: number }
export interface DeliveryTracking {
  delivery: {
    id: string; mode: DeliveryMode; isSimulated: boolean; courierName: string | null; status: DeliveryStatus;
    windowStart: string; windowEnd: string; failureReason: string | null; attempts: number;
  } | null;
  events: { status: DeliveryStatus; note: string | null; at: string }[];
  kitchenPin: Pin | null;
  dropoffPin: Pin | null;
}

const pin = (v: unknown): Pin | null => {
  const p = v as { lat?: unknown; lng?: unknown } | null;
  return p && p.lat != null && p.lng != null ? { lat: Number(p.lat), lng: Number(p.lng) } : null;
};

export async function getDeliveryTracking(orderId: string): Promise<DeliveryTracking | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("delivery_tracking", { p_order_id: orderId });
  if (error) {
    console.error(`[delivery] tracking failed: ${error.code ?? "?"} ${error.message}`);
    return undefined;
  }
  const r = data as Record<string, unknown> | null;
  if (!r?.ok) return null;
  const d = r.delivery as Record<string, unknown> | null;
  return {
    delivery: d
      ? {
          id: String(d.id), mode: d.mode as DeliveryMode, isSimulated: Boolean(d.is_simulated), courierName: (d.courier_name as string | null) ?? null,
          status: d.status as DeliveryStatus, windowStart: String(d.window_start), windowEnd: String(d.window_end),
          failureReason: (d.failure_reason as string | null) ?? null, attempts: Number(d.attempts ?? 1),
        }
      : null,
    events: ((r.events ?? []) as { status: DeliveryStatus; note: string | null; at: string }[]).map((e) => ({ status: e.status, note: e.note, at: e.at })),
    kitchenPin: pin(r.kitchen_pin),
    dropoffPin: pin(r.dropoff_pin),
  };
}

export async function getDeliverySettings(businessId: string): Promise<{ windowMinutes: number; pin: Pin | null } | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("kitchen_delivery_settings").select("window_minutes, latitude, longitude").eq("business_id", businessId).maybeSingle();
  if (error) return undefined;
  return { windowMinutes: data?.window_minutes ?? 30, pin: data?.latitude != null ? { lat: Number(data.latitude), lng: Number(data.longitude) } : null };
}

export interface ActiveDelivery {
  orderId: string; orderNumber: string; scheduledFor: string; orderStatus: string;
  status: DeliveryStatus | null; mode: DeliveryMode | null; courierName: string | null;
}

/** The kitchen's open delivery orders (accepted → out for delivery), with their delivery state. */
export async function listActiveDeliveries(businessId: string): Promise<ActiveDelivery[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("orders")
    .select("id, order_number, scheduled_for, status, delivery_records(status, mode, courier_name)")
    .eq("business_id", businessId)
    .eq("fulfilment", "delivery")
    .in("status", ["accepted", "preparing", "out_for_delivery"])
    .order("scheduled_for")
    .limit(100);
  if (error) return undefined;
  return (data ?? []).map((o) => {
    const d = (Array.isArray(o.delivery_records) ? o.delivery_records[0] : o.delivery_records) as { status: DeliveryStatus; mode: DeliveryMode; courier_name: string | null } | null;
    return { orderId: o.id, orderNumber: o.order_number, scheduledFor: o.scheduled_for, orderStatus: o.status, status: d?.status ?? null, mode: d?.mode ?? null, courierName: d?.courier_name ?? null };
  });
}
