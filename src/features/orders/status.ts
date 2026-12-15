import type { OrderStatus } from "@/server/orders/queries";

/**
 * Kitchen-side transitions, mirroring public.update_order_status (0011, revised in 0019).
 * UI only: the database enforces the same rules; this decides which buttons to show.
 * Delivery orders leave and complete through the delivery workflow (advance_delivery),
 * so they have no order-status button after "preparing".
 */
export function nextKitchenStatuses(status: OrderStatus, fulfilment: "pickup" | "delivery"): OrderStatus[] {
  switch (status) {
    case "pending_confirmation":
      return ["accepted", "rejected"];
    case "accepted":
      return ["preparing"];
    case "preparing":
      return fulfilment === "pickup" ? ["ready_for_pickup"] : [];
    case "ready_for_pickup":
      return ["completed"];
    default:
      return [];
  }
}

/** Customers may cancel only before the kitchen accepts (public.cancel_my_order). */
export const customerCanCancel = (status: OrderStatus) => status === "pending_confirmation";

export const isOpenStatus = (status: OrderStatus) => !["completed", "cancelled", "rejected"].includes(status);

/** Visible progress steps for the timeline (the happy path for this fulfilment method). */
export function progressSteps(fulfilment: "pickup" | "delivery"): OrderStatus[] {
  return ["pending_confirmation", "accepted", "preparing", fulfilment === "pickup" ? "ready_for_pickup" : "out_for_delivery", "completed"];
}

export const PAYMENT_METHODS = ["cash", "bkash", "nagad", "card"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/** Only cash is real-world; every online method is simulated until a credentialed provider exists. */
export const isSimulatedMethod = (m: PaymentMethod) => m !== "cash";
