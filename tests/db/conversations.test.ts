import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** (The harness derives display_name from the e-mail local part.)
 * Migration 0020: conversations (per order + general), rate limits, unread, kitchen CRM — authorised parties only. */
let t: TestDb;
let alice: string;
let bob: string;
let owner: string;
let otherOwner: string;
let biz: string;
let order: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; id?: string };
const rpc = async <R = Res,>(id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: R }>(U(id), `select ${sql} as r`, params))[0].r;

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  alice = await t.createUser("alice@example.test", { display_name: "Alice" });
  bob = await t.createUser("bob@example.test", { display_name: "Bob" });
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  const [{ id: v }] = await t.admin<{ id: string }>(`select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = 'chicken-bhuna-ruma' limit 1`);
  await rpc(alice, `cart_add($1, 1, '', true)`, [v]);
  const [{ s }] = await t.as<{ s: string }>(U(alice), `select s from checkout_slots(1) s`);
  const res = await rpc<{ order_number: string }>(alice, `place_order($1, 'pickup', $2, 'cash')`, [randomUUID(), s]);
  [{ id: order }] = await t.admin<{ id: string }>(`select id from orders where order_number = $1`, [res.order_number]);
}, 120_000);

describe("order conversations", () => {
  let conv: string;
  it("only the order's customer and the kitchen can open it; one per order", async () => {
    expect(await rpc(bob, `open_order_conversation($1)`, [order])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(otherOwner, `open_order_conversation($1)`, [order])).toMatchObject({ ok: false, error: "not_found" });
    const a = await rpc(alice, `open_order_conversation($1)`, [order]);
    const k = await rpc(owner, `open_order_conversation($1)`, [order]);
    expect(a.ok && k.ok).toBe(true);
    expect(a.id).toBe(k.id);
    conv = a.id!;
  });

  it("both sides post; sides come from the server; outsiders cannot read or post; no direct writes", async () => {
    expect(await rpc(alice, `send_message($1, 'Can you make it less spicy?')`, [conv])).toMatchObject({ ok: true });
    expect(await rpc(owner, `send_message($1, 'Of course!')`, [conv])).toMatchObject({ ok: true });
    expect(await rpc(bob, `send_message($1, 'hi')`, [conv])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `send_message($1, '   ')`, [conv])).toMatchObject({ ok: false, error: "invalid" });
    const rows = await t.as<{ side: string }>(U(owner), `select side from conversation_messages where conversation_id = $1 order by id`, [conv]);
    expect(rows.map((r) => r.side)).toEqual(["customer", "kitchen"]);
    expect(await t.as(U(bob), `select id from conversation_messages where conversation_id = $1`, [conv])).toHaveLength(0);
    expect(await rpc<{ ok: boolean }>(otherOwner, `conversation_detail($1)`, [conv])).toMatchObject({ ok: false });
    await expectDenied(t.as(U(alice), `insert into conversation_messages (conversation_id, side, body) values ($1, 'kitchen', 'fake')`, [conv]));
  });

  it("tracks unread per side", async () => {
    const [{ r: forAlice }] = await t.as<{ r: { customer: number } }>(U(alice), `select my_unread_messages() as r`);
    expect(Number(forAlice.customer)).toBe(1);
    await rpc(alice, `mark_conversation_read($1)`, [conv]);
    const [{ r: after }] = await t.as<{ r: { customer: number } }>(U(alice), `select my_unread_messages() as r`);
    expect(Number(after.customer)).toBe(0);
    const list = await t.as<{ counterpart: string; unread: number; order_number: string }>(U(owner), `select * from list_conversations($1)`, [biz]);
    expect(list[0]).toMatchObject({ counterpart: "alice", unread: 0 });
    expect(list[0].order_number).toMatch(/^KK-/);
  });

  it("rate-limits a sender to 20 messages per hour per thread", async () => {
    for (let i = 0; i < 19; i++) await rpc(alice, `send_message($1, $2)`, [conv, `msg ${i}`]);
    expect(await rpc(alice, `send_message($1, 'one too many')`, [conv])).toMatchObject({ ok: false, error: "rate_limited" });
    expect(await rpc(owner, `send_message($1, 'kitchen still can')`, [conv])).toMatchObject({ ok: true });
  });
});

describe("general inquiries", () => {
  it("customer-started, one thread per kitchen, not to your own kitchen, at most 5 new per day", async () => {
    const first = await rpc(bob, `start_general_conversation($1, 'Do you cater weddings?')`, [biz]);
    const again = await rpc(bob, `start_general_conversation($1, 'Hello again')`, [biz]);
    expect(first.ok && again.ok).toBe(true);
    expect(again.id).toBe(first.id);
    expect(await rpc(owner, `start_general_conversation($1, 'me')`, [biz])).toMatchObject({ ok: false, error: "own_kitchen" });
    const ids = await t.admin<{ id: string }>(`select id from businesses where status = 'active' and id <> $1 limit 6`, [biz]);
    let limited = false;
    for (const { id } of ids) {
      const r = await rpc(bob, `start_general_conversation($1, 'Hi')`, [id]);
      if (!r.ok) { expect(r.error).toBe("rate_limited"); limited = true; }
    }
    expect(limited || ids.length < 5).toBe(true);
  });
});

describe("kitchen CRM", () => {
  it("lists only the kitchen's own customers, with names and totals but no contact details", async () => {
    const rows = await t.as<Record<string, unknown>>(U(owner), `select * from kitchen_customers($1)`, [biz]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ display_name: "alice", orders_count: 1, completed_count: 0 });
    expect(Object.keys(rows[0])).not.toContain("email");
    expect(await t.as(U(otherOwner), `select * from kitchen_customers($1)`, [biz])).toHaveLength(0);
    expect(await t.as(U(alice), `select * from kitchen_customers($1)`, [biz])).toHaveLength(0);
  });
});
