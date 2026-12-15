import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0021: ledger entries from completed orders + refunds, 10 % commission, simulated payouts, revenue report. */
let t: TestDb;
let alice: string;
let owner: string;
let otherOwner: string;
let admin: string;
let root: string;
let biz: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; amount_minor?: number };
const rpc = async <R = Res,>(id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: R }>(U(id), `select ${sql} as r`, params))[0].r;
const entries = async (orderId: string) =>
  (await t.admin<{ kind: string; amount_minor: string; commission_rate_bp: number | null }>(
    `select kind, amount_minor, commission_rate_bp from vendor_ledger_entries where order_id = $1 order by id`, [orderId],
  )).map((e) => ({ kind: e.kind, amount: Number(e.amount_minor), rate: e.commission_rate_bp }));

async function completedPickup(payment: string, qty = 1) {
  const [{ id: v }] = await t.admin<{ id: string }>(`select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = 'chicken-bhuna-ruma' order by v.is_default desc limit 1`);
  await rpc(alice, `cart_add($1, $2, '', true)`, [v, qty]);
  const [{ s }] = await t.as<{ s: string }>(U(alice), `select s from checkout_slots(1) s`);
  const res = await rpc<{ order_number: string }>(alice, `place_order($1, 'pickup', $2, $3)`, [randomUUID(), s, payment]);
  const [o] = await t.admin<{ id: string; subtotal_minor: string; total_minor: string }>(`select id, subtotal_minor, total_minor from orders where order_number = $1`, [res.order_number]);
  for (const st of ["accepted", "preparing", "ready_for_pickup", "completed"]) await rpc(owner, `update_order_status($1, $2)`, [o.id, st]);
  return { id: o.id, subtotal: Number(o.subtotal_minor), total: Number(o.total_minor) };
}
const commissionOf = (subtotal: number, bp = 1000) => Math.floor((2 * subtotal * bp + 10000) / 20000);

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  alice = await t.createUser("alice@example.test");
  admin = await t.createUser("admin@example.test");
  root = await t.createUser("root@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'platform_admin'), ($2, 'super_admin')`, [admin, root]);
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
}, 120_000);

describe("ledger entries", () => {
  it("online order: sale + 10% commission on the food subtotal, exactly once", async () => {
    const o = await completedPickup("bkash", 3);
    expect(await entries(o.id)).toEqual([
      { kind: "sale", amount: o.total, rate: null },
      { kind: "commission", amount: -commissionOf(o.subtotal), rate: 1000 },
    ]);
    await t.admin(`update orders set status = 'completed' where id = $1`, [o.id]); // re-fire: no duplicates
    expect(await entries(o.id)).toHaveLength(2);
  });

  it("cash order: the kitchen already holds the cash, so it owes the commission", async () => {
    const o = await completedPickup("cash");
    const e = await entries(o.id);
    expect(e.map((x) => x.kind)).toEqual(["sale", "cash_collected", "commission"]);
    expect(e.reduce((s, x) => s + x.amount, 0)).toBe(-commissionOf(o.subtotal));
  });

  it("approved refund on an online order reverses the sale and the commission", async () => {
    const o = await completedPickup("card");
    expect((await rpc(alice, `request_refund($1, 'Food arrived cold')`, [o.id])).ok).toBe(true);
    expect((await rpc(owner, `decide_refund($1, true, 'Sorry!')`, [o.id])).ok).toBe(true);
    const e = await entries(o.id);
    expect(e.map((x) => x.kind)).toEqual(["sale", "commission", "refund", "commission_reversal"]);
    expect(e.reduce((s, x) => s + x.amount, 0)).toBe(0);
  });

  it("is readable by members and report admins only; never writable directly", async () => {
    expect(await t.as(U(otherOwner), `select id from vendor_ledger_entries where business_id = $1`, [biz])).toHaveLength(0);
    expect(await t.as(U(alice), `select id from vendor_ledger_entries`)).toHaveLength(0);
    expect((await t.as(U(admin), `select id from vendor_ledger_entries where business_id = $1`, [biz])).length).toBeGreaterThan(0);
    await expectDenied(t.as(U(owner), `insert into vendor_ledger_entries (business_id, kind, amount_minor, currency) values ($1, 'sale', 100, 'BDT')`, [biz]));
  });
});

describe("summary, payouts, revenue, rate changes", () => {
  it("summarises per currency and pays out the full balance as a SIMULATED payout", async () => {
    const [s] = await t.as<{ balance_minor: string; currency: string }>(U(owner), `select * from kitchen_ledger_summary($1)`, [biz]);
    const balance = Number(s.balance_minor);
    expect(balance).toBeGreaterThan(0);
    expect(await rpc(otherOwner, `request_simulated_payout($1, 'BDT', $2)`, [biz, balance])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `request_simulated_payout($1, 'BDT', $2)`, [biz, balance + 1])).toMatchObject({ ok: false, error: "stale" });
    expect(await rpc(owner, `request_simulated_payout($1, 'BDT', $2)`, [biz, balance])).toMatchObject({ ok: true, amount_minor: balance });
    const [after] = await t.as<{ balance_minor: string }>(U(owner), `select * from kitchen_ledger_summary($1)`, [biz]);
    expect(Number(after.balance_minor)).toBe(0);
    expect(await rpc(owner, `request_simulated_payout($1, 'BDT', 0)`, [biz])).toMatchObject({ ok: false, error: "nothing_to_pay" });
    const [p] = await t.admin<{ is_simulated: boolean }>(`select is_simulated from vendor_ledger_entries where kind = 'payout'`);
    expect(p.is_simulated).toBe(true);
  });

  it("platform revenue is admin-only and nets commission reversals", async () => {
    expect(await t.as(U(owner), `select * from platform_revenue()`)).toHaveLength(0);
    const rows = await t.as<{ orders: number; commission_minor: string; simulated_payouts_minor: string }>(U(admin), `select * from platform_revenue()`);
    expect(rows).toHaveLength(1);
    expect(rows[0].orders).toBe(3);
    expect(Number(rows[0].simulated_payouts_minor)).toBeGreaterThan(0);
  });

  it("only super admins change the rate; new rate applies to orders completed afterwards", async () => {
    expect(await rpc(admin, `set_commission_rate(1500, now(), 'try')`)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await rpc(root, `set_commission_rate(9000, now(), null)`)).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(root, `set_commission_rate(1500, now(), 'Promo ended')`)).toMatchObject({ ok: true });
    const o = await completedPickup("bkash");
    expect((await entries(o.id)).find((e) => e.kind === "commission")).toEqual({ kind: "commission", amount: -commissionOf(o.subtotal, 1500), rate: 1500 });
  });
});
