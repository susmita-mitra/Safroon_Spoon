import { z } from "zod";
import { PAYMENT_METHODS } from "./status";

/** Checkout input (authoritative re-validation happens in public.place_order). */
export const checkoutSchema = z
  .object({
    idempotencyKey: z.uuid(),
    fulfilment: z.enum(["pickup", "delivery"]),
    scheduledFor: z.iso.datetime({ offset: true }),
    paymentMethod: z.enum(PAYMENT_METHODS),
    addressId: z.union([z.uuid(), z.literal("")]).optional().default(""),
    sharePhone: z.boolean().optional().default(false),
    notes: z.string().trim().max(500).optional().default(""),
  })
  .refine((v) => v.fulfilment === "pickup" || v.addressId !== "", { path: ["addressId"], message: "address_required" });

export const addToCartSchema = z.object({
  variantId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(99),
  instructions: z.string().trim().max(200).optional().default(""),
  replace: z.enum(["1", ""]).optional().default(""),
});

export const quantitySchema = z.object({ lineId: z.uuid(), quantity: z.coerce.number().int().min(0).max(99) });
export const orderIdSchema = z.uuid();
export const kitchenStatusSchema = z.object({
  orderId: z.uuid(),
  status: z.enum(["accepted", "rejected", "preparing", "ready_for_pickup", "out_for_delivery", "completed"]),
  note: z.string().trim().max(300).optional().default(""),
});

/** Error codes returned by the order functions (i18n keys under orders.errors). */
export const ORDER_ERRORS = [
  "generic", "notConfigured", "signInRequired", "forbidden", "invalid", "unavailable", "other_kitchen", "own_kitchen",
  "cart_full", "cart_empty", "kitchen_unavailable", "fulfilment_unavailable", "item_unavailable", "business_closed",
  "below_min_quantity", "lead_time", "past_cutoff", "weekday_not_offered", "outside_hours", "sold_out", "capacity_full",
  "address_required", "not_found", "too_late", "invalid_transition", "use_delivery",
  "not_completed", "already_reviewed", "already_replied", "refund_window_closed", "already_requested", "already_decided", "nothing_available",
] as const;
export type OrderErrorKey = (typeof ORDER_ERRORS)[number];
export const toOrderError = (code: unknown): OrderErrorKey =>
  (ORDER_ERRORS as readonly string[]).includes(String(code)) ? (code as OrderErrorKey) : "generic";
