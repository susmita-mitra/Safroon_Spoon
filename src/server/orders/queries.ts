import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";

/**
 * Cart and order reads. RLS-scoped client only: orders are visible to the customer
 * who placed them and to members of the kitchen (migration 0011). Every function
 * fails soft (null) so pages render an honest "unavailable" state instead of crashing.
 */

export interface CartLine {
  lineId: string;
  itemSlug: string;
  itemName: string;
  itemNameBn: string | null;
  variantName: string;
  variantNameBn: string | null;
  unitPriceMinor: number;
  currency: string;
  quantity: number;
  minQuantity: number;
  instructions: string;
  lineTotalMinor: number;
  itemOffersPickup: boolean;
  itemOffersDelivery: boolean;
  available: boolean;
}

export interface Cart {
  lines: CartLine[];
  kitchen: { slug: string; name: string; timeZone: string; isSample: boolean; offersPickup: boolean; offersDelivery: boolean; deliveryFeeMinor: number } | null;
  currency: string | null;
  subtotalMinor: number;
}

const n = (v: unknown) => Number(v ?? 0);

/** The caller's cart with current prices. Null when unavailable. */
export const getMyCart = cache(async (): Promise<Cart | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("my_cart");
  if (error || !Array.isArray(data)) return null;
  const rows = data as Record<string, unknown>[];
  const lines: CartLine[] = rows.map((r) => ({
    lineId: String(r.line_id),
    itemSlug: String(r.item_slug),
    itemName: String(r.item_name),
    itemNameBn: (r.item_name_bn as string | null) ?? null,
    variantName: String(r.variant_name),
    variantNameBn: (r.variant_name_bn as string | null) ?? null,
    unitPriceMinor: n(r.unit_price_minor),
    currency: String(r.currency).trim(),
    quantity: n(r.quantity),
    minQuantity: n(r.min_quantity),
    instructions: String(r.instructions ?? ""),
    lineTotalMinor: n(r.line_total_minor),
    itemOffersPickup: Boolean(r.item_offers_pickup),
    itemOffersDelivery: Boolean(r.item_offers_delivery),
    available: Boolean(r.available),
  }));
  const first = rows[0];
  return {
    lines,
    kitchen: first
      ? {
          slug: String(first.kitchen_slug),
          name: String(first.kitchen_name),
          timeZone: String(first.kitchen_time_zone ?? "Asia/Dhaka"),
          isSample: Boolean(first.kitchen_is_sample),
          offersPickup: Boolean(first.kitchen_offers_pickup),
          offersDelivery: Boolean(first.kitchen_offers_delivery),
          deliveryFeeMinor: n(first.delivery_fee_minor),
        }
      : null,
    currency: lines[0]?.currency ?? null,
    subtotalMinor: lines.reduce((sum, l) => sum + l.lineTotalMinor, 0),
  };
});

/** Number of cart lines for the header badge; 0 for visitors who can't order or when unavailable. */
export const getCartCount = cache(async (): Promise<number> => {
  const session = await getSession();
  if (!session || !can(session.roles, "orders.place")) return 0;
  const cart = await getMyCart();
  return cart?.lines.length ?? 0;
});

/** Valid fulfilment times for the whole cart (ISO strings), soonest first. Null when unavailable. */
export async function getCheckoutSlots(limit = 24): Promise<string[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("checkout_slots", { p_limit: limit });
  if (error || !Array.isArray(data)) return null;
  return (data as unknown[]).map((v) => new Date(String(v)).toISOString());
}

export type OrderStatus =
  | "pending_confirmation"
  | "accepted"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "completed"
  | "cancelled"
  | "rejected";

export interface OrderSummary {
  id: string;
  customerId: string;
  orderNumber: string;
  status: OrderStatus;
  fulfilment: "pickup" | "delivery";
  scheduledFor: string;
  currency: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  paymentMethod: "cash" | "bkash" | "nagad" | "card";
  paymentStatus: string;
  isDemo: boolean;
  createdAt: string;
  kitchen: { slug: string; name: string; timeZone: string };
}

export interface OrderDetail extends OrderSummary {
  customerNotes: string;
  statusReason: string | null;
  deliveryAddress: Record<string, string> | null;
  items: {
    itemSlug: string;
    itemName: string;
    itemNameBn: string | null;
    variantName: string;
    variantNameBn: string | null;
    unitPriceMinor: number;
    quantity: number;
    lineTotalMinor: number;
    instructions: string;
  }[];
  history: { toStatus: OrderStatus; actorRole: "customer" | "kitchen" | "system"; note: string | null; createdAt: string }[];
  payments: { method: string; kind: string; amountMinor: number; isSimulated: boolean; reference: string; createdAt: string }[];
}

const ORDER_COLUMNS =
  "id, customer_id, order_number, status, fulfilment, scheduled_for, currency, subtotal_minor, delivery_fee_minor, total_minor, payment_method, payment_status, is_demo, created_at, businesses(slug, name, time_zone)";

function toSummary(r: Record<string, unknown>): OrderSummary {
  const b = (Array.isArray(r.businesses) ? r.businesses[0] : r.businesses) as { slug: string; name: string; time_zone: string } | null;
  return {
    id: String(r.id),
    customerId: String(r.customer_id),
    orderNumber: String(r.order_number),
    status: r.status as OrderStatus,
    fulfilment: r.fulfilment as "pickup" | "delivery",
    scheduledFor: String(r.scheduled_for),
    currency: String(r.currency).trim(),
    subtotalMinor: n(r.subtotal_minor),
    deliveryFeeMinor: n(r.delivery_fee_minor),
    totalMinor: n(r.total_minor),
    paymentMethod: r.payment_method as OrderSummary["paymentMethod"],
    paymentStatus: String(r.payment_status),
    isDemo: Boolean(r.is_demo),
    createdAt: String(r.created_at),
    kitchen: { slug: b?.slug ?? "", name: b?.name ?? "", timeZone: b?.time_zone ?? "Asia/Dhaka" },
  };
}

/** The caller's own orders (as a customer), newest first. */
export async function listMyOrders(userId: string): Promise<OrderSummary[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("customer_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(toSummary);
}

/** Orders for kitchens the caller is a member of (RLS), soonest fulfilment first within open/closed groups. */
export async function listKitchenOrders(userId: string): Promise<OrderSummary[] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .neq("customer_id", userId)
    .order("scheduled_for", { ascending: true })
    .limit(200);
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(toSummary);
}

/** One order the caller may see (customer or kitchen member). null = not found / not theirs. */
export async function getOrder(orderNumber: string): Promise<OrderDetail | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("orders")
    .select(
      `${ORDER_COLUMNS}, customer_notes, status_reason, delivery_address,
       order_items(item_slug, item_name, item_name_bn, variant_name, variant_name_bn, unit_price_minor, quantity, line_total_minor, instructions),
       order_status_history(to_status, actor_role, note, created_at, id),
       payment_records(method, kind, amount_minor, is_simulated, reference, created_at)`,
    )
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (error) return undefined;
  if (!data) return null;
  const r = data as Record<string, unknown>;
  type Item = { item_slug: string; item_name: string; item_name_bn: string | null; variant_name: string; variant_name_bn: string | null; unit_price_minor: number; quantity: number; line_total_minor: number; instructions: string };
  type Hist = { to_status: OrderStatus; actor_role: "customer" | "kitchen" | "system"; note: string | null; created_at: string; id: number };
  type Pay = { method: string; kind: string; amount_minor: number; is_simulated: boolean; reference: string; created_at: string };
  return {
    ...toSummary(r),
    customerNotes: String(r.customer_notes ?? ""),
    statusReason: (r.status_reason as string | null) ?? null,
    deliveryAddress: (r.delivery_address as Record<string, string> | null) ?? null,
    items: ((r.order_items ?? []) as Item[]).map((i) => ({
      itemSlug: i.item_slug,
      itemName: i.item_name,
      itemNameBn: i.item_name_bn,
      variantName: i.variant_name,
      variantNameBn: i.variant_name_bn,
      unitPriceMinor: n(i.unit_price_minor),
      quantity: n(i.quantity),
      lineTotalMinor: n(i.line_total_minor),
      instructions: i.instructions,
    })),
    history: ((r.order_status_history ?? []) as Hist[])
      .sort((a, z) => Number(a.id) - Number(z.id))
      .map((h) => ({ toStatus: h.to_status, actorRole: h.actor_role, note: h.note, createdAt: h.created_at })),
    payments: ((r.payment_records ?? []) as Pay[])
      .sort((a, z) => a.created_at.localeCompare(z.created_at))
      .map((p) => ({ method: p.method, kind: p.kind, amountMinor: n(p.amount_minor), isSimulated: p.is_simulated, reference: p.reference, createdAt: p.created_at })),
  };
}
