import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { customerCanCancel, nextKitchenStatuses, progressSteps } from "./status";

/** The UI's transition table must match public.update_order_status in migration 0011. */
const sql = readFileSync(path.join(process.cwd(), "supabase/migrations/20261209000011_orders.sql"), "utf8");

describe("order status rules", () => {
  it("kitchen transitions follow the lifecycle", () => {
    expect(nextKitchenStatuses("pending_confirmation", "pickup")).toEqual(["accepted", "rejected"]);
    expect(nextKitchenStatuses("accepted", "delivery")).toEqual(["preparing"]);
    expect(nextKitchenStatuses("preparing", "pickup")).toEqual(["ready_for_pickup"]);
    expect(nextKitchenStatuses("preparing", "delivery")).toEqual(["out_for_delivery"]);
    expect(nextKitchenStatuses("ready_for_pickup", "pickup")).toEqual(["completed"]);
    expect(nextKitchenStatuses("out_for_delivery", "delivery")).toEqual(["completed"]);
    for (const end of ["completed", "cancelled", "rejected"] as const) expect(nextKitchenStatuses(end, "pickup")).toEqual([]);
  });

  it("matches the transitions written in the SQL function", () => {
    expect(sql).toContain("when 'pending_confirmation' then p_status in ('accepted', 'rejected')");
    expect(sql).toContain("when 'accepted' then p_status = 'preparing'");
    expect(sql).toContain("(p_status = 'ready_for_pickup' and v_order.fulfilment = 'pickup')");
    expect(sql).toContain("(p_status = 'out_for_delivery' and v_order.fulfilment = 'delivery')");
    expect(sql).toContain("if v_order.status <> 'pending_confirmation' then");
  });

  it("customers cancel only while pending; progress ends in completed", () => {
    expect(customerCanCancel("pending_confirmation")).toBe(true);
    expect(customerCanCancel("accepted")).toBe(false);
    expect(progressSteps("delivery").at(-2)).toBe("out_for_delivery");
  });
});
