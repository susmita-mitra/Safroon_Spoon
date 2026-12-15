import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { nextDeliveryMoves } from "./constants";

const sql = readFileSync(path.join(process.cwd(), "supabase/migrations/20261215000019_delivery.sql"), "utf8");

describe("delivery moves", () => {
  it("follow the SQL state machine", () => {
    expect(nextDeliveryMoves(null, "pending_confirmation")).toEqual([]);
    expect(nextDeliveryMoves(null, "accepted")).toEqual(["assign"]);
    expect(nextDeliveryMoves("assigned", "accepted")).toEqual(["assign"]); // food not cooked yet
    expect(nextDeliveryMoves("assigned", "preparing")).toEqual(["picked_up", "assign"]);
    expect(nextDeliveryMoves("on_the_way", "out_for_delivery")).toEqual(["delivered", "failed"]);
    expect(nextDeliveryMoves("failed", "out_for_delivery")).toEqual(["assign", "returned"]);
    expect(nextDeliveryMoves("delivered", "completed")).toEqual([]);
    expect(sql).toContain("(v_rec.status = 'assigned' and p_status = 'picked_up')");
    expect(sql).toContain("(v_rec.status = 'on_the_way' and p_status in ('delivered', 'failed'))");
    expect(sql).toContain("(v_rec.status = 'failed' and p_status = 'returned')");
  });
});
