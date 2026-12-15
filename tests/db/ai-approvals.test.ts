import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0024: AI-prepared price changes; only a permitted human applies them (stale-guarded, audited). */
let t: TestDb;
let owner: string;
let otherOwner: string;
let customer: string;
let biz: string;
let variant: string;
let calc: string;
let suggested: number;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; id?: string; duplicate?: boolean; status?: string; to_price_minor?: number };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const price = async () => Number((await t.admin<{ p: string }>(`select price_minor p from menu_variants where id = $1`, [variant]))[0].p);
const input = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    name: "Chicken bhuna (batch)",
    ingredients: [{ name: "Chicken", unit: "kg", quantity_milli: 2000, unit_cost_minor: 32000 }],
    preparation_minor: 3000, labour_minor: 20000, packaging_minor: 4000, delivery_minor: 0, overhead_minor: 5000, servings: 8, margin_bp: 3000,
    ...extra,
  });

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  customer = await t.createUser("customer@example.test");
  [{ id: variant }] = await t.admin<{ id: string }>(
    `select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.business_id = $1 and v.currency = 'BDT' order by v.id limit 1`, [biz]);
  const r = await rpc(owner, `save_pricing_calculation($1, null, $2::jsonb)`, [biz, input({ variant_id: variant })]);
  calc = r.id!;
  suggested = Number((await t.admin<{ s: string }>(`select suggested_price_minor s from pricing_calculations where id = $1`, [calc]))[0].s);
}, 120_000);

describe("create_ai_price_approval", () => {
  it("prepares a request without touching the price, de-duplicates, and is member-only", async () => {
    const before = await price();
    const r = await rpc(owner, `create_ai_price_approval($1, $2)`, [calc, variant]);
    expect(r).toMatchObject({ ok: true, duplicate: false, to_price_minor: suggested });
    expect(await price()).toBe(before);
    expect(await rpc(owner, `create_ai_price_approval($1, $2)`, [calc, variant])).toMatchObject({ ok: true, id: r.id, duplicate: true });
    expect(await rpc(otherOwner, `create_ai_price_approval($1, $2)`, [calc, variant])).toEqual({ ok: false, error: "not_found" });
    expect(await rpc(customer, `create_ai_price_approval($1, $2)`, [calc, variant])).toEqual({ ok: false, error: "not_found" });
    expect(await t.as(U(otherOwner), `select 1 from ai_approval_requests where id = $1`, [r.id])).toHaveLength(0);
    expect(await t.as(U(owner), `select 1 from ai_approval_requests where id = $1`, [r.id])).toHaveLength(1);
    await expect(t.as(U(owner), `update ai_approval_requests set status = 'approved' where id = $1`, [r.id])).rejects.toThrow();
  });
});

describe("decide_ai_approval", () => {
  it("rejecting changes nothing; outsiders cannot decide", async () => {
    const [{ id }] = await t.admin<{ id: string }>(`select id from ai_approval_requests where status = 'pending' and variant_id = $1`, [variant]);
    expect(await rpc(otherOwner, `decide_ai_approval($1, true, null)`, [id])).toEqual({ ok: false, error: "not_found" });
    const before = await price();
    expect(await rpc(owner, `decide_ai_approval($1, false, 'not now')`, [id])).toEqual({ ok: true, status: "rejected" });
    expect(await price()).toBe(before);
    expect(await rpc(owner, `decide_ai_approval($1, true, null)`, [id])).toEqual({ ok: false, error: "already_decided" });
  });

  it("approving applies the suggested price through the audited apply function", async () => {
    const { id } = await rpc(owner, `create_ai_price_approval($1, $2)`, [calc, variant]);
    expect(await rpc(owner, `decide_ai_approval($1, true, null)`, [id])).toEqual({ ok: true, status: "approved" });
    expect(await price()).toBe(suggested);
    const [audit] = await t.admin<{ outcome: string }>(`select outcome from audit_logs where action = 'pricing.applied' order by id desc limit 1`);
    expect(audit.outcome).toBe("success");
    expect(await rpc(owner, `create_ai_price_approval($1, $2)`, [calc, variant])).toEqual({ ok: false, error: "no_change" });
  });

  it("refuses a stale proposal when the dish price changed meanwhile", async () => {
    await t.admin(`update menu_variants set price_minor = price_minor + 1000 where id = $1`, [variant]);
    const { id } = await rpc(owner, `create_ai_price_approval($1, $2)`, [calc, variant]);
    await t.admin(`update menu_variants set price_minor = price_minor + 500 where id = $1`, [variant]);
    const before = await price();
    expect(await rpc(owner, `decide_ai_approval($1, true, null)`, [id])).toEqual({ ok: false, error: "stale" });
    expect(await price()).toBe(before);
    const [r] = await t.admin<{ status: string }>(`select status from ai_approval_requests where id = $1`, [id]);
    expect(r.status).toBe("failed");
  });

  it("expires after 7 days", async () => {
    await t.admin(`update menu_variants set price_minor = price_minor + 700 where id = $1`, [variant]);
    const { id } = await rpc(owner, `create_ai_price_approval($1, $2)`, [calc, variant]);
    await t.admin(`update ai_approval_requests set expires_at = now() - interval '1 minute' where id = $1`, [id]);
    expect(await rpc(owner, `decide_ai_approval($1, true, null)`, [id])).toEqual({ ok: false, error: "expired" });
  });
});
