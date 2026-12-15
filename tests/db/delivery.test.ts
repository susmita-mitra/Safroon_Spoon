import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0019: delivery — self / simulated courier, tracking states, order follows delivery, private kitchen pin. */
let t: TestDb;
let alice: string;
let bob: string;
let owner: string;
let otherOwner: string;
let biz: string;
let addr: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; status?: string; order_status?: string };
type Tracking = { ok: boolean; error?: string; delivery: Record<string, unknown> | null; events: { status: string }[]; kitchen_pin: { lat: number; lng: number } | null; dropoff_pin: { lat: number; lng: number } | null };
const rpc = async <R = Res,>(id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: R }>(U(id), `select ${sql} as r`, params))[0].r;

async function deliveryOrder(payment = "cash") {
  const [{ id: v }] = await t.admin<{ id: string }>(
    `select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = 'chicken-bhuna-ruma' order by v.is_default desc limit 1`,
  );
  await rpc(alice, `cart_add($1, 1, '', true)`, [v]);
  const [{ s }] = await t.as<{ s: string }>(U(alice), `select s from checkout_slots(1) s`);
  const res = await rpc<{ ok: boolean; order_number: string }>(alice, `place_order($1, 'delivery', $2, $3, $4, false, '')`, [randomUUID(), s, payment, addr]);
  expect(res.ok).toBe(true);
  return (await t.admin<{ id: string }>(`select id from orders where order_number = $1`, [res.order_number]))[0].id;
}
const orderRow = async (id: string) =>
  (await t.admin<{ status: string; payment_status: string; status_reason: string | null }>(`select status, payment_status, status_reason from orders where id = $1`, [id]))[0];

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  alice = await t.createUser("alice@example.test", { display_name: "Alice" });
  bob = await t.createUser("bob@example.test", { display_name: "Bob" });
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  [{ id: addr }] = await t.as<{ id: string }>(
    U(alice),
    `insert into customer_addresses (label, recipient_name, division_key, district_key, address_line, latitude, longitude) values ('Home', 'Alice', 'dhaka', 'dhaka', 'House 1', 23.746466, 90.376015) returning id`,
  );
}, 120_000);

describe("kitchen delivery settings", () => {
  it("are private to members; validated; audited", async () => {
    expect(await rpc(otherOwner, `save_delivery_settings($1, 45, 23.75, 90.37)`, [biz])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `save_delivery_settings($1, 5, null, null)`, [biz])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `save_delivery_settings($1, 45, 23.75, null)`, [biz])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `save_delivery_settings($1, 45, 23.751234, 90.371234)`, [biz])).toMatchObject({ ok: true });
    expect(await t.as(U(alice), `select * from kitchen_delivery_settings`)).toHaveLength(0);
    expect(await t.as({ kind: "anon" }, `select business_id from kitchen_delivery_settings`).catch(() => [])).toHaveLength(0);
  });
});

describe("delivery lifecycle", () => {
  let order: string;
  it("only delivery orders, only members, only once accepted", async () => {
    order = await deliveryOrder("cash");
    expect(await rpc(owner, `assign_delivery($1, 'self', null)`, [order])).toMatchObject({ ok: false, error: "bad_state" }); // still pending
    await rpc(owner, `update_order_status($1, 'accepted')`, [order]);
    expect(await rpc(otherOwner, `assign_delivery($1, 'self', null)`, [order])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `assign_delivery($1, 'self', null)`, [order])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `assign_delivery($1, 'drone', null)`, [order])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `assign_delivery($1, 'simulated_courier', null)`, [order])).toMatchObject({ ok: true });
    const [d] = await t.admin<{ is_simulated: boolean; window_start: string; window_end: string }>(`select is_simulated, window_start, window_end from delivery_records where order_id = $1`, [order]);
    expect(d.is_simulated).toBe(true);
    expect(Date.parse(d.window_end) - Date.parse(d.window_start)).toBe(45 * 60_000); // kitchen window setting
  });

  it("order status cannot bypass delivery; food must be cooked before pickup", async () => {
    expect(await rpc(owner, `advance_delivery($1, 'picked_up', null)`, [order])).toMatchObject({ ok: false, error: "not_ready" });
    await rpc(owner, `update_order_status($1, 'preparing')`, [order]);
    expect(await rpc(owner, `update_order_status($1, 'out_for_delivery')`, [order])).toMatchObject({ ok: false, error: "use_delivery" });
    expect(await rpc(owner, `advance_delivery($1, 'delivered', null)`, [order])).toMatchObject({ ok: false, error: "bad_state" });
    expect(await rpc(owner, `advance_delivery($1, 'picked_up', null)`, [order])).toMatchObject({ ok: true, order_status: "out_for_delivery" });
    expect(await rpc(owner, `update_order_status($1, 'completed')`, [order])).toMatchObject({ ok: false, error: "use_delivery" });
    expect(await rpc(owner, `advance_delivery($1, 'on_the_way', null)`, [order])).toMatchObject({ ok: true });
    expect(await rpc(owner, `advance_delivery($1, 'delivered', null)`, [order])).toMatchObject({ ok: true, order_status: "completed" });
    expect(await orderRow(order)).toMatchObject({ status: "completed", payment_status: "cash_collected" });
  });

  it("customer sees tracking, both pins and the timeline; strangers see nothing", async () => {
    const tr = await rpc<Tracking>(alice, `delivery_tracking($1)`, [order]);
    expect(tr.ok).toBe(true);
    expect(tr.delivery).toMatchObject({ mode: "simulated_courier", is_simulated: true, status: "delivered" });
    expect(tr.events.map((e) => e.status)).toEqual(["assigned", "picked_up", "on_the_way", "delivered"]);
    expect(Number(tr.kitchen_pin?.lat)).toBeCloseTo(23.751234, 6);
    expect(Number(tr.dropoff_pin?.lng)).toBeCloseTo(90.376015, 6);
    expect(await rpc<Tracking>(bob, `delivery_tracking($1)`, [order])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc<Tracking>(otherOwner, `delivery_tracking($1)`, [order])).toMatchObject({ ok: false, error: "not_found" });
    expect(await t.as(U(bob), `select id from delivery_records where order_id = $1`, [order])).toHaveLength(0);
  });

  it("failure needs a reason; retry or return; a return cancels with a simulated refund", async () => {
    const o = await deliveryOrder("bkash");
    for (const s of ["accepted", "preparing"]) await rpc(owner, `update_order_status($1, $2)`, [o, s]);
    await rpc(owner, `assign_delivery($1, 'self', 'Rafi')`, [o]);
    await rpc(owner, `advance_delivery($1, 'picked_up', null)`, [o]);
    expect(await rpc(owner, `advance_delivery($1, 'failed', '')`, [o])).toMatchObject({ ok: false, error: "reason_required" });
    expect(await rpc(owner, `advance_delivery($1, 'failed', 'Nobody home')`, [o])).toMatchObject({ ok: true });
    expect(await rpc(owner, `assign_delivery($1, 'self', 'Rafi')`, [o])).toMatchObject({ ok: true }); // retry
    const [{ attempts }] = await t.admin<{ attempts: number }>(`select attempts from delivery_records where order_id = $1`, [o]);
    expect(attempts).toBe(2);
    await rpc(owner, `advance_delivery($1, 'picked_up', null)`, [o]);
    await rpc(owner, `advance_delivery($1, 'failed', 'Address not found')`, [o]);
    expect(await rpc(owner, `advance_delivery($1, 'returned', null)`, [o])).toMatchObject({ ok: true, order_status: "cancelled" });
    expect(await orderRow(o)).toMatchObject({ status: "cancelled", payment_status: "simulated_refunded", status_reason: "Delivery failed: Address not found" });
    const pays = await t.admin<{ kind: string; is_simulated: boolean }>(`select kind, is_simulated from payment_records where order_id = $1 order by created_at`, [o]);
    expect(pays.at(-1)).toEqual({ kind: "refund", is_simulated: true });
    const audits = await t.admin<{ n: number }>(`select count(*)::int n from audit_logs where action = 'delivery.advanced' and outcome = 'success'`);
    expect(audits[0].n).toBeGreaterThanOrEqual(8);
  });

  it("pickup orders keep the old flow and refuse delivery functions", async () => {
    const [{ id: v }] = await t.admin<{ id: string }>(`select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = 'chicken-bhuna-ruma' limit 1`);
    await rpc(alice, `cart_add($1, 1, '', true)`, [v]);
    const [{ s }] = await t.as<{ s: string }>(U(alice), `select s from checkout_slots(1) s`);
    const res = await rpc<{ order_number: string }>(alice, `place_order($1, 'pickup', $2, 'cash')`, [randomUUID(), s]);
    const [{ id }] = await t.admin<{ id: string }>(`select id from orders where order_number = $1`, [res.order_number]);
    for (const st of ["accepted", "preparing", "ready_for_pickup", "completed"]) expect((await rpc(owner, `update_order_status($1, $2)`, [id, st])).ok).toBe(true);
    expect(await rpc(owner, `assign_delivery($1, 'self', null)`, [id])).toMatchObject({ ok: false, error: "not_delivery" });
  });
});
