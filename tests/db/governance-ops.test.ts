import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0027: kitchen moderation, refund disputes, notifications, automation, admin overview. */
let t: TestDb;
let alice: string;
let owner: string;
let admin: string;
let superAdmin: string;
let biz: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; items?: { order_number: string }[]; [k: string]: unknown };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const kinds = async (id: string) => (await t.as<{ kind: string }>(U(id), `select kind from notifications order by id`)).map((n) => n.kind);

async function completedOrder(who: string) {
  const [{ id: variant }] = await t.admin<{ id: string }>(
    `select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = 'chicken-bhuna-ruma' order by v.is_default desc limit 1`);
  await rpc(who, `cart_add($1, 1, '', true)`, [variant]);
  const [{ s }] = await t.as<{ s: string }>(U(who), `select s from checkout_slots(1) s`);
  const res = (await t.as<{ r: { order_number: string } }>(U(who), `select place_order($1, 'pickup', $2, 'card') as r`, [randomUUID(), s]))[0].r;
  const [{ id }] = await t.admin<{ id: string }>(`select id from orders where order_number = $1`, [res.order_number]);
  for (const st of ["accepted", "preparing", "ready_for_pickup", "completed"]) await rpc(owner, `update_order_status($1, $2)`, [id, st]);
  return id;
}

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  alice = await t.createUser("alice@example.test");
  admin = await t.createUser("admin@example.test");
  superAdmin = await t.createUser("root@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'platform_admin'), ($2, 'super_admin')`, [admin, superAdmin]);
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
}, 120_000);

describe("notifications + disputes", () => {
  let orderId: string;
  beforeAll(async () => {
    orderId = await completedOrder(alice);
  });

  it("notifies the kitchen of new orders and the customer of status changes; private to each user", async () => {
    expect(await kinds(owner)).toContain("order_new");
    expect((await kinds(alice)).filter((k) => k === "order_status")).toHaveLength(4);
    expect(await t.as(U(owner), `select 1 from notifications where user_id = $1`, [alice])).toHaveLength(0);
    expect(await t.as(U(alice), `update notifications set read_at = now() returning id`)).toHaveLength(4);
    await expect(t.as(U(alice), `update notifications set kind = 'order_new'`)).rejects.toThrow();
  });

  it("customer escalates a declined refund; only a disputes admin resolves it, with a refund record", async () => {
    expect(await rpc(alice, `request_refund($1, 'Food was cold')`, [orderId])).toMatchObject({ ok: true });
    expect(await kinds(owner)).toContain("refund_requested");
    expect(await rpc(alice, `escalate_refund($1, 'Please review this')`, [orderId])).toEqual({ ok: false, error: "not_found" }); // not declined yet
    expect(await rpc(owner, `decide_refund($1, false, 'It was hot')`, [orderId])).toMatchObject({ ok: true });
    expect(await rpc(alice, `escalate_refund($1, 'It really was cold')`, [orderId])).toEqual({ ok: true });
    expect(await rpc(owner, `admin_list_disputes()`)).toEqual({ ok: false, error: "forbidden" });
    expect(await rpc(owner, `admin_resolve_refund($1, true, 'x')`, [orderId])).toEqual({ ok: false, error: "forbidden" });
    const list = await rpc(admin, `admin_list_disputes()`);
    expect(list.items).toHaveLength(1);
    expect(await rpc(admin, `admin_resolve_refund($1, true, '')`, [orderId])).toEqual({ ok: false, error: "invalid" });
    expect(await rpc(admin, `admin_resolve_refund($1, true, 'Photos confirm it')`, [orderId])).toEqual({ ok: true });
    expect(await rpc(admin, `admin_resolve_refund($1, true, 'again')`, [orderId])).toEqual({ ok: false, error: "not_found" });
    const [rec] = await t.admin<{ is_simulated: boolean }>(`select is_simulated from payment_records where order_id = $1 and kind = 'refund'`, [orderId]);
    expect(rec.is_simulated).toBe(true);
    expect(await kinds(alice)).toContain("refund_status");
  });
});

describe("kitchen moderation", () => {
  it("approves a pending kitchen and suspends with a note; others are refused", async () => {
    await t.admin(`update businesses set status = 'pending_review' where id = $1`, [biz]);
    expect(await rpc(owner, `admin_set_business_status($1, 'active', null)`, [biz])).toEqual({ ok: false, error: "forbidden" });
    expect(await rpc(admin, `admin_set_business_status($1, 'suspended', 'x')`, [biz])).toEqual({ ok: false, error: "invalid_transition" });
    expect(await rpc(admin, `admin_set_business_status($1, 'active', null)`, [biz])).toEqual({ ok: true });
    expect(await rpc(admin, `admin_set_business_status($1, 'suspended', null)`, [biz])).toEqual({ ok: false, error: "note_required" });
    expect(await rpc(admin, `admin_set_business_status($1, 'suspended', 'Hygiene complaint')`, [biz])).toEqual({ ok: true });
    expect(await rpc(admin, `admin_set_business_status($1, 'active', null)`, [biz])).toEqual({ ok: true });
    expect((await kinds(owner)).filter((k) => k === "kitchen_status")).toHaveLength(3);
    const [{ n }] = await t.admin<{ n: number }>(`select count(*)::int n from audit_logs where action = 'business.status_changed'`);
    expect(n).toBe(4); // 3 successes + 1 denied
  });
});

describe("automation + overview", () => {
  it("runs housekeeping for super admins only and audits it", async () => {
    await t.admin(`update compliance_records set status = 'approved', expires_on = current_date + 10 where business_id = $1`, [biz]);
    expect(await rpc(admin, `run_automation()`)).toEqual({ ok: false, error: "forbidden" });
    const r = await rpc(superAdmin, `run_automation()`);
    expect(r.ok).toBe(true);
    const again = await rpc(superAdmin, `run_automation()`);
    expect(again.expiry_reminders).toBe(0); // reminders are sent once a month
    const [{ n }] = await t.admin<{ n: number }>(`select count(*)::int n from audit_logs where action = 'system.automation_run'`);
    expect(n).toBe(2);
  });

  it("gives admins counts and refuses others", async () => {
    expect(await rpc(owner, `admin_overview()`)).toEqual({ ok: false, error: "forbidden" });
    const o = await rpc(admin, `admin_overview()`);
    expect(o).toMatchObject({ ok: true, disputes_open: 0 });
    expect(Number(o.users)).toBeGreaterThan(2);
  });
});
