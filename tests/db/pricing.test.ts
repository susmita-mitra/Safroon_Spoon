import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";
import { computePricing, type PricingInput } from "@/lib/pricing";

/** Migration 0017: pricing calculator — SQL maths == TS maths, tenancy, explicit apply with stale guard. */
let t: TestDb;
let owner: string;
let otherOwner: string;
let customer: string;
let biz: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = Record<string, unknown> & { ok: boolean; error?: string; id?: string };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const j = (v: unknown) => JSON.stringify(v);

const toSql = (i: PricingInput, extra: Record<string, unknown> = {}) => ({
  name: "Chicken bhuna (batch)",
  ingredients: i.ingredients.map((x) => ({ name: x.name, unit: x.unit, quantity_milli: x.quantityMilli, unit_cost_minor: x.unitCostMinor })),
  preparation_minor: i.preparationMinor, labour_minor: i.labourMinor, packaging_minor: i.packagingMinor,
  delivery_minor: i.deliveryMinor, overhead_minor: i.overheadMinor, servings: i.servings, margin_bp: i.marginBp, ...extra,
});
const sample: PricingInput = {
  ingredients: [
    { name: "Chicken", quantityMilli: 2000, unit: "kg", unitCostMinor: 32000 },
    { name: "Onion", quantityMilli: 750, unit: "kg", unitCostMinor: 8000 },
  ],
  preparationMinor: 3000, labourMinor: 20000, packagingMinor: 4000, deliveryMinor: 0, overheadMinor: 5000, servings: 8, marginBp: 3000,
};

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  customer = await t.createUser("customer@example.test");
}, 120_000);

describe("SQL maths matches src/lib/pricing.ts", () => {
  it("agrees on 200 random inputs, field by field", async () => {
    let seed = 42;
    const rnd = (max: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % (max + 1));
    const cases: PricingInput[] = Array.from({ length: 200 }, () => ({
      ingredients: Array.from({ length: rnd(6) }, (_, k) => ({ name: `I${k}`, unit: "kg", quantityMilli: rnd(50000), unitCostMinor: rnd(200000) })),
      preparationMinor: rnd(50000), labourMinor: rnd(90000), packagingMinor: rnd(20000), deliveryMinor: rnd(20000), overheadMinor: rnd(30000),
      servings: 1 + rnd(60), marginBp: rnd(9000),
    }));
    const rows = await t.admin<{ r: Record<string, unknown> }>(
      `select private.pricing_compute(x) as r from jsonb_array_elements($1::jsonb) x`,
      [j(cases.map((c) => toSql(c)))],
    );
    rows.forEach(({ r }, idx) => {
      const ts = computePricing(cases[idx]);
      expect({
        lines: (r.line_costs_minor as number[]).map(Number),
        ingredients: Number(r.ingredients_minor), total: Number(r.total_cost_minor), pp: Number(r.cost_per_portion_minor),
        suggested: Number(r.suggested_price_minor), profit: Number(r.gross_profit_minor), margin: Number(r.gross_margin_bp),
      }).toEqual({
        lines: ts.lineCostsMinor, ingredients: ts.ingredientsMinor, total: ts.totalCostMinor, pp: ts.costPerPortionMinor,
        suggested: ts.suggestedPriceMinor, profit: ts.grossProfitMinor, margin: ts.grossMarginBp,
      });
    });
  });

  it("rejects invalid input without raising", async () => {
    for (const bad of [{ ...toSql(sample), servings: 0 }, { ...toSql(sample), margin_bp: 9500 }, { ...toSql(sample), labour_minor: "x" },
      { ...toSql(sample), ingredients: [{ name: "", unit: "kg", quantity_milli: 1, unit_cost_minor: 1 }] }]) {
      const [{ r }] = await t.admin<{ r: Res }>(`select private.pricing_compute($1::jsonb) as r`, [j(bad)]);
      expect(r).toMatchObject({ ok: false, error: "invalid" });
    }
  });
});

describe("saved calculations", () => {
  let calc: string;
  let variant: string;
  let currentPrice: number;
  it("members save; results are computed server-side; strangers and customers are refused", async () => {
    const [v] = await t.admin<{ id: string; menu_item_id: string; price_minor: string }>(
      `select v.id, v.menu_item_id, v.price_minor from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = 'chicken-bhuna-ruma' and v.is_default`,
    );
    variant = v.id;
    currentPrice = Number(v.price_minor);
    const r = await rpc(owner, `save_pricing_calculation($1, null, $2::jsonb)`, [biz, j(toSql(sample, { variant_id: variant }))]);
    expect(r).toMatchObject({ ok: true, suggested_price_minor: computePricing(sample).suggestedPriceMinor });
    calc = r.id!;
    const [row] = await t.admin<{ menu_item_id: string; currency: string }>(`select menu_item_id, currency from pricing_calculations where id = $1`, [calc]);
    expect(row).toEqual({ menu_item_id: v.menu_item_id, currency: "BDT" });
    expect(await rpc(otherOwner, `save_pricing_calculation($1, null, $2::jsonb)`, [biz, j(toSql(sample))])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(customer, `save_pricing_calculation($1, null, $2::jsonb)`, [biz, j(toSql(sample))])).toMatchObject({ ok: false, error: "not_found" });
    expect(await t.as(U(otherOwner), `select id from pricing_calculations where id = $1`, [calc])).toHaveLength(0);
    await expectDenied(t.as(U(owner), `update pricing_calculations set suggested_price_minor = 1 where id = $1`, [calc]));
  });

  it("cannot link another kitchen's dish", async () => {
    const [{ id: foreign }] = await t.admin<{ id: string }>(`select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id join businesses b on b.id = mi.business_id where b.slug = 'mama-ades-pot' limit 1`);
    expect(await rpc(owner, `save_pricing_calculation($1, null, $2::jsonb)`, [biz, j(toSql(sample, { variant_id: foreign }))])).toMatchObject({ ok: false, error: "invalid" });
  });

  it("applies the price only on an explicit call with the confirmed amount; audited with old and new", async () => {
    const suggested = computePricing(sample).suggestedPriceMinor;
    expect(await rpc(owner, `apply_pricing_suggestion($1, $2, $3)`, [calc, variant, suggested + 1])).toMatchObject({ ok: false, error: "stale" });
    expect(await rpc(otherOwner, `apply_pricing_suggestion($1, $2, $3)`, [calc, variant, suggested])).toMatchObject({ ok: false, error: "not_found" });
    const [{ price_minor: before }] = await t.admin<{ price_minor: string }>(`select price_minor from menu_variants where id = $1`, [variant]);
    expect(Number(before)).toBe(currentPrice); // saving never changed the published price
    expect(await rpc(owner, `apply_pricing_suggestion($1, $2, $3)`, [calc, variant, suggested])).toMatchObject({ ok: true, old_price_minor: currentPrice, new_price_minor: suggested });
    const [{ price_minor: after }] = await t.admin<{ price_minor: string }>(`select price_minor from menu_variants where id = $1`, [variant]);
    expect(Number(after)).toBe(suggested);
    const audit = await t.admin<{ metadata: { old_price_minor: number; new_price_minor: number } }>(
      `select metadata from audit_logs where action = 'pricing.applied' and outcome = 'success' order by id desc limit 1`,
    );
    expect(audit[0].metadata).toMatchObject({ old_price_minor: currentPrice, new_price_minor: suggested });
  });

  it("delete is member-only", async () => {
    expect(await rpc(otherOwner, `delete_pricing_calculation($1)`, [calc])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `delete_pricing_calculation($1)`, [calc])).toMatchObject({ ok: true });
  });
});
