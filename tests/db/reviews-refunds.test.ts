import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0013: verified reviews, refund requests (48 h), reorder. */
let t: TestDb;
let alice: string;
let bob: string;
let owner: string;
const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; added?: number; skipped?: number };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;

async function variantOf(itemSlug: string) {
  return (await t.admin<{ id: string }>(
    `select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = $1 order by v.is_default desc limit 1`, [itemSlug],
  ))[0].id;
}
/** Places a pickup order for `who` from Ruma's Kitchen and returns its id. */
async function order(who: string, item = "chicken-bhuna-ruma") {
  await rpc(who, `cart_add($1, 1, '', true)`, [await variantOf(item)]);
  const [{ s }] = await t.as<{ s: string }>(U(who), `select s from checkout_slots(1) s`);
  const res = (await t.as<{ r: { order_number: string } }>(U(who), `select place_order($1, 'pickup', $2, 'card') as r`, [randomUUID(), s]))[0].r;
  return (await t.admin<{ id: string }>(`select id from orders where order_number = $1`, [res.order_number]))[0].id;
}
async function complete(id: string) {
  for (const s of ["accepted", "preparing", "ready_for_pickup", "completed"]) await rpc(owner, `update_order_status($1, $2)`, [id, s]);
}

beforeAll(async () => {
  t = await createTestDb();
  await loadMarketplaceFixture(t);
  alice = await t.createUser("alice@example.test", { display_name: "Alice R." });
  bob = await t.createUser("bob@example.test", { display_name: "Bob" });
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'ruma-kitchen'`);
}, 120_000);

describe("verified reviews", () => {
  let o1: string;
  beforeAll(async () => {
    o1 = await order(alice);
  });

  it("only after the order is completed, only by its customer, once", async () => {
    expect(await rpc(alice, `submit_review($1, 5, 'Lovely')`, [o1])).toMatchObject({ ok: false, error: "not_completed" });
    await complete(o1);
    expect(await rpc(bob, `submit_review($1, 1, 'fake')`, [o1])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `submit_review($1, 6, '')`, [o1])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(alice, `submit_review($1, 5, 'Tasted like home.')`, [o1])).toMatchObject({ ok: true });
    expect(await rpc(alice, `submit_review($1, 4, 'again')`, [o1])).toMatchObject({ ok: false, error: "already_reviewed" });
    await expectDenied(t.as(U(alice), `insert into reviews (order_id, business_id, customer_id, rating, reviewer_name) select id, business_id, customer_id, 5, 'x' from orders limit 1`));
  });

  it("is public without exposing who wrote it", async () => {
    const rows = await t.as<{ rating: number; body: string; reviewer_name: string }>(anon, `select rating, body, reviewer_name from reviews`);
    expect(rows).toEqual([{ rating: 5, body: "Tasted like home.", reviewer_name: "alice" }]); // profile display name snapshot
    await expectDenied(t.as(anon, `select customer_id from reviews`));
    await expectDenied(t.as(anon, `select order_id from reviews`));
    const [sum] = await t.as<{ average: string; review_count: number }>(anon, `select * from kitchen_rating('ruma-kitchen')`);
    expect(Number(sum.average)).toBe(5);
    expect(sum.review_count).toBe(1);
  });

  it("the kitchen replies once; others cannot", async () => {
    const [{ id }] = await t.admin<{ id: string }>(`select id from reviews where order_id = $1`, [o1]);
    expect(await rpc(bob, `reply_to_review($1, 'hi')`, [id])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `reply_to_review($1, 'Thank you!')`, [id])).toMatchObject({ ok: true });
    expect(await rpc(owner, `reply_to_review($1, 'again')`, [id])).toMatchObject({ ok: false, error: "already_replied" });
  });

  it("hidden reviews leave the public list", async () => {
    await t.admin(`update reviews set is_hidden = true`);
    expect(await t.as(anon, `select id from reviews`)).toHaveLength(0);
    expect(await t.as(U(alice), `select id from reviews`)).toHaveLength(1); // the author still sees it
    await t.admin(`update reviews set is_hidden = false`);
  });
});

describe("refund requests", () => {
  it("within 48 hours of completion, decided by the kitchen, simulated refund recorded", async () => {
    const o = await order(alice);
    expect(await rpc(alice, `request_refund($1, 'Arrived cold')`, [o])).toMatchObject({ ok: false, error: "not_completed" });
    await complete(o);
    expect(await rpc(alice, `request_refund($1, 'no')`, [o])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(bob, `request_refund($1, 'Arrived cold')`, [o])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `request_refund($1, 'Arrived cold')`, [o])).toMatchObject({ ok: true });
    expect(await rpc(alice, `request_refund($1, 'Arrived cold')`, [o])).toMatchObject({ ok: false, error: "already_requested" });
    expect(await rpc(bob, `decide_refund($1, true)`, [o])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `decide_refund($1, true, 'Sorry about that')`, [o])).toMatchObject({ ok: true });
    expect(await rpc(owner, `decide_refund($1, false)`, [o])).toMatchObject({ ok: false, error: "already_decided" });
    const [ord] = await t.as<{ payment_status: string }>(U(alice), `select payment_status from orders where id = $1`, [o]);
    expect(ord.payment_status).toBe("simulated_refunded");
    const pays = await t.as<{ kind: string; is_simulated: boolean }>(U(alice), `select kind, is_simulated from payment_records where order_id = $1 order by created_at`, [o]);
    expect(pays.map((p) => p.kind)).toEqual(["charge", "refund"]);
    expect(pays.every((p) => p.is_simulated)).toBe(true);
  });

  it("closes 48 hours after completion", async () => {
    const o = await order(alice);
    await complete(o);
    await t.admin(`update order_status_history set created_at = now() - interval '3 days' where order_id = $1 and to_status = 'completed'`, [o]);
    expect(await rpc(alice, `request_refund($1, 'Too late now')`, [o])).toMatchObject({ ok: false, error: "refund_window_closed" });
  });

  it("is visible only to the customer and the kitchen", async () => {
    expect((await t.as(U(alice), `select id from refund_requests`)).length).toBe(1);
    expect((await t.as(U(owner), `select id from refund_requests`)).length).toBe(1);
    expect(await t.as(U(bob), `select id from refund_requests`)).toHaveLength(0);
  });
});

describe("reorder", () => {
  it("refills the cart with current, still-available dishes", async () => {
    const o = await order(alice, "bhorta-trio-ruma");
    expect(await rpc(bob, `reorder($1)`, [o])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `reorder($1)`, [o])).toMatchObject({ ok: true, added: 1, skipped: 0 });
    expect(await t.as(U(alice), `select * from my_cart()`)).toHaveLength(1);
    await t.admin(`update menu_items set is_published = false where slug = 'bhorta-trio-ruma'`);
    expect(await rpc(alice, `reorder($1)`, [o])).toMatchObject({ ok: false, error: "nothing_available" });
    await t.admin(`update menu_items set is_published = true where slug = 'bhorta-trio-ruma'`);
  });
});
