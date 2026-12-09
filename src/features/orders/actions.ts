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

type FnResult = { ok?: boolean; error?: string; order_number?: string; kitchen?: string; item?: string; added?: number; skipped?: number };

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

// ---------------------------------------------------------------- Milestone 5 (migration 0013)

async function callFn(permission: Permission, fn: string, args: Record<string, unknown>): Promise<OrderFormState & { raw?: FnResult }> {
  const g = await gate(permission);
  if (!g.ok) return { error: g.error };
  const { data, error } = await g.supabase.rpc(fn, args);
  if (error) {
    logDbError(fn, error);
    return { error: "generic" };
  }
  const r = data as FnResult;
  if (!r?.ok) return { error: toOrderError(r?.error) };
  return { error: null, done: true, raw: r };
}

export async function submitReviewAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const id = orderIdSchema.safeParse(formData.get("orderId"));
  const rating = Number(formData.get("rating"));
  const body = String(formData.get("body") ?? "").trim();
  if (!id.success || !Number.isInteger(rating) || rating < 1 || rating > 5 || body.length > 1000) return { error: "invalid" };
  const res = await callFn("reviews.write_verified", "submit_review", { p_order_id: id.data, p_rating: rating, p_body: body });
  if (res.done) refresh();
  return { error: res.error, done: res.done };
}

export async function replyReviewAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const id = orderIdSchema.safeParse(formData.get("reviewId"));
  const reply = String(formData.get("reply") ?? "").trim();
  if (!id.success || reply.length < 1 || reply.length > 1000) return { error: "invalid" };
  const res = await callFn("orders.fulfil_own", "reply_to_review", { p_review_id: id.data, p_reply: reply });
  if (res.done) refresh();
  return { error: res.error, done: res.done };
}

export async function requestRefundAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const id = orderIdSchema.safeParse(formData.get("orderId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!id.success || reason.length < 5 || reason.length > 1000) return { error: "invalid" };
  const res = await callFn("orders.view_own", "request_refund", { p_order_id: id.data, p_reason: reason });
  if (res.done) refresh();
  return { error: res.error, done: res.done };
}

export async function decideRefundAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const id = orderIdSchema.safeParse(formData.get("orderId"));
  const decision = formData.get("decision");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  if (!id.success || (decision !== "approve" && decision !== "decline")) return { error: "invalid" };
  const res = await callFn("orders.fulfil_own", "decide_refund", { p_order_id: id.data, p_approve: decision === "approve", p_note: note });
  if (res.done) refresh();
  return { error: res.error, done: res.done };
}

/** Puts a past order's dishes back in the cart (replacing it) and opens the cart. */
export async function reorderAction(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const id = orderIdSchema.safeParse(formData.get("orderId"));
  if (!id.success) return { error: "not_found" };
  const res = await callFn("orders.place", "reorder", { p_order_id: id.data });
  if (!res.done) return { error: res.error };
  redirect(`/cart?reordered=${res.raw?.skipped ? "partial" : "1"}`);
}
