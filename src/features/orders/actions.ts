"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  addToCartSchema,
  checkoutSchema,
  kitchenStatusSchema,
  orderIdSchema,
  quantitySchema,
  toOrderError,
  type OrderErrorKey,
} from "./schemas";

/**
 * Cart, checkout and order actions. Every action: authenticate → can() → Zod →
 * RLS client calling a SECURITY DEFINER function that checks everything again
 * (migration 0011). Prices and totals are never taken from the client.
 */

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

async function gate(permission: Permission): Promise<{ ok: true; supabase: Client } | { ok: false; error: OrderErrorKey }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };
  const session = await getSession();
  if (!session) return { ok: false, error: "signInRequired" };
  if (!can(session.roles, permission)) return { ok: false, error: "forbidden" };
  return { ok: true, supabase };
}

function logDbError(where: string, e: { code?: string; message?: string }) {
  console.error(`[orders] ${where} failed: ${e.code ?? "?"} ${e.message ?? ""}`);
}

type FnResult = { ok?: boolean; error?: string; order_number?: string; kitchen?: string; item?: string };

/** Result for small form actions (useActionState). */
export interface OrderFormState {
  error: OrderErrorKey | null;
  done?: boolean;
  /** For other_kitchen: the kitchen currently in the cart. For item problems: the dish slug. */
  detail?: string | null;
}

export async function addToCartAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const g = await gate("orders.place");
  if (!g.ok) return { error: g.error };
  const parsed = addToCartSchema.safeParse({
    variantId: formData.get("variantId"),
    quantity: formData.get("quantity"),
    instructions: formData.get("instructions") ?? "",
    replace: formData.get("replace") ?? "",
  });
  if (!parsed.success) return { error: "invalid" };
  const v = parsed.data;
  const { data, error } = await g.supabase.rpc("cart_add", {
    p_variant_id: v.variantId,
    p_quantity: v.quantity,
    p_instructions: v.instructions,
    p_replace: v.replace === "1",
  });
  if (error) {
    logDbError("cart_add", error);
    return { error: "generic" };
  }
  const r = data as FnResult;
  if (!r?.ok) return { error: toOrderError(r?.error), detail: r?.kitchen ?? null };
  refresh();
  return { error: null, done: true };
}

export async function setCartQuantityAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const g = await gate("orders.place");
  if (!g.ok) return { error: g.error };
  const parsed = quantitySchema.safeParse({ lineId: formData.get("lineId"), quantity: formData.get("quantity") });
  if (!parsed.success) return { error: "invalid" };
  const { data, error } = await g.supabase.rpc("cart_set_quantity", { p_line_id: parsed.data.lineId, p_quantity: parsed.data.quantity });
  if (error) {
    logDbError("cart_set_quantity", error);
    return { error: "generic" };
  }
  const r = data as FnResult;
  if (!r?.ok) return { error: toOrderError(r?.error) };
  refresh();
  return { error: null, done: true };
}

export async function clearCartAction(): Promise<OrderFormState> {
  const g = await gate("orders.place");
  if (!g.ok) return { error: g.error };
  const { error } = await g.supabase.rpc("cart_clear");
  if (error) {
    logDbError("cart_clear", error);
    return { error: "generic" };
  }
  refresh();
  return { error: null, done: true };
}

/** Places the order; on success redirects to the order page. */
export async function placeOrderAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const g = await gate("orders.place");
  if (!g.ok) return { error: g.error };
  const parsed = checkoutSchema.safeParse({
    idempotencyKey: formData.get("idempotencyKey"),
    fulfilment: formData.get("fulfilment"),
    scheduledFor: formData.get("scheduledFor"),
    paymentMethod: formData.get("paymentMethod"),
    addressId: formData.get("addressId") ?? "",
    sharePhone: formData.get("sharePhone") === "on",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) {
    const addressMissing = parsed.error.issues.some((i) => i.path[0] === "addressId");
    return { error: addressMissing ? "address_required" : "invalid" };
  }
  const v = parsed.data;
  const { data, error } = await g.supabase.rpc("place_order", {
    p_idempotency_key: v.idempotencyKey,
    p_fulfilment: v.fulfilment,
    p_scheduled_for: v.scheduledFor,
    p_payment_method: v.paymentMethod,
    p_address_id: v.fulfilment === "delivery" ? v.addressId : null,
    p_share_phone: v.sharePhone,
    p_notes: v.notes,
  });
  if (error) {
    logDbError("place_order", error);
    return { error: "generic" };
  }
  const r = data as FnResult;
  if (!r?.ok || !r.order_number) return { error: toOrderError(r?.error), detail: r?.item ?? null };
  redirect(`/app/orders/${r.order_number}?placed=1`);
}

export async function cancelOrderAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const g = await gate("orders.view_own");
  if (!g.ok) return { error: g.error };
  const id = orderIdSchema.safeParse(formData.get("orderId"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!id.success) return { error: "not_found" };
  const { data, error } = await g.supabase.rpc("cancel_my_order", { p_order_id: id.data, p_reason: reason });
  if (error) {
    logDbError("cancel_my_order", error);
    return { error: "generic" };
  }
  const r = data as FnResult;
  if (!r?.ok) return { error: toOrderError(r?.error) };
  refresh();
  return { error: null, done: true };
}

export async function updateOrderStatusAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const g = await gate("orders.fulfil_own");
  if (!g.ok) return { error: g.error };
  const parsed = kitchenStatusSchema.safeParse({
    orderId: formData.get("orderId"),
    status: formData.get("status"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { error: "invalid" };
  const { data, error } = await g.supabase.rpc("update_order_status", {
    p_order_id: parsed.data.orderId,
    p_status: parsed.data.status,
    p_note: parsed.data.note,
  });
  if (error) {
    logDbError("update_order_status", error);
    return { error: "generic" };
  }
  const r = data as FnResult;
  if (!r?.ok) return { error: toOrderError(r?.error) };
  refresh();
  return { error: null, done: true };
}
