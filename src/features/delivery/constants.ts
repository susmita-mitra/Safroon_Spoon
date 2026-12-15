/** Delivery tracking states and kitchen moves — mirror public.assign_delivery / advance_delivery (0019). */
export const DELIVERY_STATUSES = ["assigned", "picked_up", "on_the_way", "delivered", "failed", "returned"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
export const DELIVERY_MODES = ["self", "simulated_courier"] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

/** Next kitchen moves for a delivery (UI only — the database re-checks). "assign" = (re)assign. */
export function nextDeliveryMoves(status: DeliveryStatus | null, orderStatus: string): ("assign" | DeliveryStatus)[] {
  if (status === null) return ["accepted", "preparing"].includes(orderStatus) ? ["assign"] : [];
  switch (status) {
    case "assigned":
      return orderStatus === "preparing" || orderStatus === "out_for_delivery" ? ["picked_up", "assign"] : ["assign"];
    case "picked_up":
      return ["on_the_way", "failed"];
    case "on_the_way":
      return ["delivered", "failed"];
    case "failed":
      return ["assign", "returned"];
    default:
      return [];
  }
}

/** Happy-path steps for the customer timeline. */
export const DELIVERY_STEPS: DeliveryStatus[] = ["assigned", "picked_up", "on_the_way", "delivered"];
