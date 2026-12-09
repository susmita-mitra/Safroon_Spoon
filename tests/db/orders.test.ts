import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0011: cart, place_order, lifecycle — validation, idempotency, privacy, stock, capacity. */
let t: TestDb;
let alice: string;
let bob: string;
let rumaOwner: string;
let businessIds: Record<string, string>;
const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; order_number?: string; duplicate?: boolean; item?: string; status?: string; kitchen?: string };

async function variantOf(itemSlug: string, name?: string) {
  const rows = await t.admin<{ id: string }>(
    `select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id
      where mi.slug = $1 ${name ? "and v.name = $2" : ""} order by v.is_default desc, v.sort_order limit 1`,
    name ? [itemSlug, name] : [itemSlug],
  );
  return rows[0].id;
}
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const add = (id: string, variant: string, qty = 1, replace = false) => rpc(id, `cart_add($1, $2, '', $3)`, [variant, qty, replace]);
const slots = async (id: string) => (await t.as<{ s: string }>(U(id), `select s from checkout_slots(10) s`)).map((r) => r.s);
async function place(id: string, opts: { at?: string; fulfilment?: string; payment?: string; address?: string | null; share?: boolean; key?: string } = {}) {
  const at = opts.at ?? (await slots(id))[0];
  return rpc(id, `place_order($1, $2, $3, $4, $5, $6, 'Ring the bell')`, [
    opts.key ?? randomUUID(), opts.fulfilment ?? "pickup", at, opts.payment ?? "cash", opts.address ?? null, opts.share ?? false,
  ]);
}
const orderId = async (number: string) => (await t.admin<{ id: string }>(`select id from orders where order_number = $1`, [number]))[0].id;

beforeAll(async () => {
  t = await createTestDb();
  ({ businessIds } = await loadMarketplaceFixture(t));
  alice = await t.createUser("alice@example.test", { display_name: "Alice" });
  bob = await t.createUser("bob@example.test", { display_name: "Bob" });
  [{ owner_id: rumaOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'ruma-kitchen'`);
}, 120_000);

describe("cart", () => {
  it("is closed to anon and to direct writes", async () => {
    const v = await variantOf("chicken-bhuna-ruma");
    await expectDenied(t.as(anon, `select cart_add($1, 1)`, [v]));
    await expectDenied(t.as(U(alice), `insert into carts (user_id) values ($1)`, [alice]));
  });

  it("adds, merges and lists lines with current prices", async () => {
    const v = await variantOf("chicken-bhuna-ruma");
    expect((await add(alice, v, 1)).ok).toBe(true);
    expect((await add(alice, v, 2)).ok).toBe(true);
    const lines = await t.as<{ quantity: number; unit_price_minor: string; line_total_minor: string; kitchen_slug: string; available: boolean }>(
      U(alice), `select * from my_cart()`,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ quantity: 3, kitchen_slug: "ruma-kitchen", available: true });
    expect(Number(lines[0].line_total_minor)).toBe(Number(lines[0].unit_price_minor) * 3);
  });

  it("keeps one kitchen per cart unless the customer replaces it", async () => {
    const other = await variantOf("party-jollof");
    const res = await add(alice, other);
    expect(res).toMatchObject({ ok: false, error: "other_kitchen", kitchen: "Ruma's Kitchen" });
    expect((await add(alice, other, 1, true)).ok).toBe(true);
    const lines = await t.as<{ kitchen_slug: string }>(U(alice), `select kitchen_slug from my_cart()`);
    expect(lines.map((l) => l.kitchen_slug)).toEqual(["mama-ades-pot"]);
    await rpc(alice, `cart_clear()`);
  });

  it("is private and refuses the kitchen's own dishes", async () => {
    await add(alice, await variantOf("chicken-bhuna-ruma"));
    expect(await t.as(U(bob), `select * from cart_items`)).toHaveLength(0);
    expect(await t.as(U(bob), `select * from my_cart()`)).toHaveLength(0);
    const [line] = await t.as<{ line_id: string }>(U(alice), `select line_id from my_cart()`);
    expect(await rpc(bob, `cart_set_quantity($1, 5)`, [line.line_id])).toMatchObject({ ok: false, error: "not_found" });
    expect(await add(rumaOwner, await variantOf("bhorta-trio-ruma"))).toMatchObject({ ok: false, error: "own_kitchen" });
  });
});

describe("place_order", () => {
  it("offers only valid slots and places a pickup order from the cart", async () => {
    const s = await slots(alice);
    expect(s.length).toBeGreaterThan(0);
    const res = await place(alice, { at: s[0] });
    expect(res.ok).toBe(true);
    expect(res.order_number).toMatch(/^KK-\d{6}-[A-Z0-9]{6}$/);
    expect(await t.as(U(alice), `select * from my_cart()`)).toHaveLength(0);

    const [o] = await t.as<{ status: string; subtotal_minor: string; delivery_fee_minor: string; total_minor: string; payment_status: string; is_demo: boolean }>(
      U(alice), `select * from orders where order_number = $1`, [res.order_number],
    );
    expect(o).toMatchObject({ status: "pending_confirmation", payment_status: "due_on_fulfilment", is_demo: true });
    expect(Number(o.delivery_fee_minor)).toBe(0);
    expect(Number(o.total_minor)).toBe(Number(o.subtotal_minor));
    const pay = await t.as<{ is_simulated: boolean; kind: string }>(U(alice), `select is_simulated, kind from payment_records`);
    expect(pay).toEqual([{ is_simulated: false, kind: "cash_due" }]);
    expect(await t.admin(`select 1 from audit_logs where action = 'order.placed'`)).toHaveLength(1);
  });

  it("is idempotent: a repeated submit returns the first order", async () => {
    await add(alice, await variantOf("chicken-bhuna-ruma"));
    const key = randomUUID();
    const at = (await slots(alice))[0];
    const first = await place(alice, { key, at });
    const again = await place(alice, { key, at });
    expect(again).toMatchObject({ ok: true, duplicate: true, order_number: first.order_number });
    expect(await t.admin(`select 1 from orders where idempotency_key = $1`, [key])).toHaveLength(1);
  });

  it("is visible to the customer and the kitchen, not to anyone else", async () => {
    expect((await t.as(U(alice), `select id from orders`)).length).toBe(2);
    expect((await t.as(U(rumaOwner), `select id from orders`)).length).toBe(2);
    expect(await t.as(U(bob), `select id from orders`)).toHaveLength(0);
    expect(await t.as(U(bob), `select id from order_items`)).toHaveLength(0);
    await expectDenied(t.as(U(alice), `update orders set total_minor = 1`));
    await expectDenied(t.as(U(alice), `insert into payment_records (order_id, method, kind, amount_minor, currency, is_simulated, reference) select id, 'cash', 'charge', 1, 'BDT', false, 'x' from orders limit 1`));
  });

  it("re-validates the time, minimum quantity and fulfilment method", async () => {
    await add(alice, await variantOf("chicken-bhuna-ruma"));
    const soon = (await t.admin<{ n: string }>(`select (now() + interval '5 minutes')::text n`))[0].n;
    expect((await place(alice, { at: soon })).ok).toBe(false);
    expect(await place(alice, { fulfilment: "delivery" })).toMatchObject({ ok: false, error: "address_required" });
    expect(await place(alice, { payment: "paypal" })).toMatchObject({ ok: false, error: "invalid" });
    await rpc(alice, `cart_clear()`);

    // Mezbani mutton has a minimum order of 5.
    await add(alice, await variantOf("mezbani-mutton"), 1, true);
    const s = await slots(alice);
    expect(s).toHaveLength(0); // no slot can satisfy quantity 1
    await rpc(alice, `cart_clear()`);
  });

  it("delivers to the customer's own address, snapshots it, and adds the kitchen's fee", async () => {
    const [addr] = await t.as<{ id: string }>(
      U(alice),
      `insert into customer_addresses (label, recipient_name, phone, division_key, district_key, address_line, latitude, longitude) values ('Home', 'Alice', '+8801712345678', 'dhaka', 'dhaka', 'House 1', 23.746466, 90.376015) returning id`,
    );
    const [bobAddr] = await t.as<{ id: string }>(
      U(bob),
      `insert into customer_addresses (label, recipient_name, division_key, district_key, address_line) values ('Bob', 'Bob', 'dhaka', 'dhaka', 'House 9') returning id`,
    );
    await add(alice, await variantOf("chicken-bhuna-ruma"));
    expect(await place(alice, { fulfilment: "delivery", address: bobAddr.id })).toMatchObject({ ok: false, error: "address_required" });
    const res = await place(alice, { fulfilment: "delivery", address: addr.id, payment: "bkash" });
    expect(res.ok).toBe(true);
    const [o] = await t.as<{ delivery_fee_minor: string; total_minor: string; subtotal_minor: string; delivery_address: Record<string, string>; payment_status: string }>(
      U(rumaOwner), `select * from orders where order_number = $1`, [res.order_number],
    );
    expect(Number(o.delivery_fee_minor)).toBe(6000);
    expect(Number(o.total_minor)).toBe(Number(o.subtotal_minor) + 6000);
    expect(o.delivery_address).toMatchObject({ recipient_name: "Alice", district_name_bn: "ঢাকা", address_line: "House 1" });
    expect(o.delivery_address.phone).toBeUndefined(); // not shared unless the customer opts in
    expect(Number(o.delivery_address.latitude)).toBeCloseTo(23.746466, 5); // map pin travels with the order (0012)
    expect(o.payment_status).toBe("simulated_paid");
    const [pay] = await t.as<{ is_simulated: boolean; reference: string }>(U(alice), `select is_simulated, reference from payment_records where order_id = $1`, [await orderId(res.order_number!)]);
    expect(pay.is_simulated).toBe(true);
    expect(pay.reference).toMatch(/^SIM-/);
  });

  it("enforces kitchen capacity for the day", async () => {
    await add(bob, await variantOf("chicken-bhuna-ruma"));
    const at = (await slots(bob))[0];
    const [{ d }] = await t.admin<{ d: string }>(`select ($1::timestamptz at time zone 'Asia/Dhaka')::date::text d`, [at]);
    const [{ n }] = await t.admin<{ n: number }>(
      `select count(*)::int n from orders where business_id = $1 and fulfilment_day = $2 and status not in ('cancelled','rejected')`,
      [businessIds["ruma-kitchen"], d],
    );
    await t.admin(`insert into daily_capacity (business_id, on_date, max_orders) values ($1, $2, $3)`, [businessIds["ruma-kitchen"], d, n]);
    expect(await place(bob, { at })).toMatchObject({ ok: false, error: "capacity_full" });
    await t.admin(`delete from daily_capacity where business_id = $1`, [businessIds["ruma-kitchen"]]);
    await rpc(bob, `cart_clear()`);
  });

  it("takes stock, refuses to oversell, and returns stock on cancellation", async () => {
    const item = (await t.admin<{ id: string }>(`select id from menu_items where slug = 'bhorta-trio-ruma'`))[0].id;
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 2)`, [item]);
    await add(bob, await variantOf("bhorta-trio-ruma"), 3);
    expect(await slots(bob)).toHaveLength(0);
    await rpc(bob, `cart_clear()`);
    await add(bob, await variantOf("bhorta-trio-ruma"), 2);
    const res = await place(bob);
    expect(res.ok).toBe(true);
    const stock = async () => (await t.admin<{ q: number }>(`select quantity q from inventory_records where menu_item_id = $1`, [item]))[0].q;
    expect(await stock()).toBe(0);
    expect(await rpc(bob, `cancel_my_order($1, 'Changed plans')`, [await orderId(res.order_number!)])).toMatchObject({ ok: true });
    expect(await stock()).toBe(2);
  });
});

describe("order lifecycle", () => {
  let pickupOrder: string;
  beforeAll(async () => {
    await add(alice, await variantOf("chicken-bhuna-ruma"));
    pickupOrder = await orderId((await place(alice)).order_number!);
  });

  it("only the kitchen moves an order, along allowed steps", async () => {
    expect(await rpc(bob, `update_order_status($1, 'accepted')`, [pickupOrder])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `update_order_status($1, 'accepted')`, [pickupOrder])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(rumaOwner, `update_order_status($1, 'completed')`, [pickupOrder])).toMatchObject({ ok: false, error: "invalid_transition" });
    for (const s of ["accepted", "preparing"]) {
      expect(await rpc(rumaOwner, `update_order_status($1, $2)`, [pickupOrder, s])).toMatchObject({ ok: true });
    }
    expect(await rpc(rumaOwner, `update_order_status($1, 'out_for_delivery')`, [pickupOrder])).toMatchObject({ ok: false, error: "invalid_transition" });
    expect(await rpc(rumaOwner, `update_order_status($1, 'ready_for_pickup')`, [pickupOrder])).toMatchObject({ ok: true });
    expect(await rpc(rumaOwner, `update_order_status($1, 'completed')`, [pickupOrder])).toMatchObject({ ok: true });
    const [o] = await t.as<{ status: string; payment_status: string }>(U(alice), `select status, payment_status from orders where id = $1`, [pickupOrder]);
    expect(o).toEqual({ status: "completed", payment_status: "cash_collected" });
    const history = await t.as<{ to_status: string }>(U(alice), `select to_status from order_status_history where order_id = $1 order by id`, [pickupOrder]);
    expect(history.map((h) => h.to_status)).toEqual(["pending_confirmation", "accepted", "preparing", "ready_for_pickup", "completed"]);
  });

  it("customers may cancel only before acceptance; rejection refunds simulated payments", async () => {
    expect(await rpc(alice, `cancel_my_order($1)`, [pickupOrder])).toMatchObject({ ok: false, error: "too_late" });
    expect(await rpc(bob, `cancel_my_order($1)`, [pickupOrder])).toMatchObject({ ok: false, error: "not_found" });

    await add(alice, await variantOf("chicken-bhuna-ruma"));
    const card = await orderId((await place(alice, { payment: "card" })).order_number!);
    expect(await rpc(rumaOwner, `update_order_status($1, 'rejected', 'Out of chicken today')`, [card])).toMatchObject({ ok: true });
    const [o] = await t.as<{ status: string; payment_status: string; status_reason: string }>(U(alice), `select status, payment_status, status_reason from orders where id = $1`, [card]);
    expect(o).toEqual({ status: "rejected", payment_status: "simulated_refunded", status_reason: "Out of chicken today" });
    const refunds = await t.as<{ kind: string; is_simulated: boolean }>(U(alice), `select kind, is_simulated from payment_records where order_id = $1 order by created_at`, [card]);
    expect(refunds.map((r) => r.kind)).toEqual(["charge", "refund"]);
    expect(refunds.every((r) => r.is_simulated)).toBe(true);
  });
});
