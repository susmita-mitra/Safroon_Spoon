import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0031: location-wise discover on the real fixture. */
let t: TestDb;
const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });

beforeAll(async () => {
  t = await createTestDb();
  await loadMarketplaceFixture(t);
}, 120_000);

describe("search_dishes by location (0031)", () => {
  it("a district shows only kitchens cooking there, Sylheti food in Dhaka included", async () => {
    const rows = await t.as<{ kitchen_slug: string; kitchen_district: string }>(anon, `select * from search_dishes(p_district => 'dhaka', p_limit => 48)`);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.kitchen_district === "dhaka")).toBe(true);
    const kitchens = new Set(rows.map((r) => r.kitchen_slug));
    expect(kitchens.has("sylheti-ranna-ghor")).toBe(true);
    expect(kitchens.has("sylhet-saatkora-kitchen")).toBe(false);
  });

  it("choosing Sylhet shows the kitchen that is in Sylhet", async () => {
    const rows = await t.as<{ kitchen_slug: string }>(anon, `select * from search_dishes(p_district => 'sylhet', p_limit => 48)`);
    expect(new Set(rows.map((r) => r.kitchen_slug))).toEqual(new Set(["sylhet-saatkora-kitchen"]));
  });

  it("lists the customer's own area first (case-insensitive)", async () => {
    const rows = await t.as<{ kitchen_area: string }>(anon, `select * from search_dishes(p_district => 'dhaka', p_area => 'uttara', p_limit => 48)`);
    const firstOther = rows.findIndex((r) => r.kitchen_area !== "Uttara");
    expect(firstOther).toBeGreaterThan(0);
    expect(rows.slice(firstOther).some((r) => r.kitchen_area === "Uttara")).toBe(false);
  });

  it("list_kitchens filters by district and returns the area", async () => {
    const rows = await t.as<{ slug: string; area: string }>(anon, `select * from list_kitchens(p_district => 'chattogram')`);
    expect(rows).toEqual([expect.objectContaining({ slug: "chattogram-mezban-house", area: "Agrabad" })]);
  });
});

describe("set_kitchen_location (0031)", () => {
  let owner: string;
  let biz: string;
  beforeAll(async () => {
    [{ id: owner }] = await t.admin<{ id: string }>(`select id from auth.users where email = 'seed+ruma-kitchen@khaikhai.test'`);
    [{ id: biz }] = await t.admin<{ id: string }>(`select id from businesses where slug = 'ruma-kitchen'`);
  });

  it("the owner sets district and area; invalid input is refused", async () => {
    const [ok] = await t.as<{ r: { ok: boolean } }>(U(owner), `select set_kitchen_location($1, 'gazipur', ' Tongi ') as r`, [biz]);
    expect(ok.r.ok).toBe(true);
    const [row] = await t.admin<{ district_key: string; area: string }>(`select district_key, area from businesses where id = $1`, [biz]);
    expect(row).toEqual({ district_key: "gazipur", area: "Tongi" });
    const [bad] = await t.as<{ r: { ok: boolean; error: string } }>(U(owner), `select set_kitchen_location($1, 'atlantis', null) as r`, [biz]);
    expect(bad.r).toEqual({ ok: false, error: "invalid" });
  });

  it("someone else's kitchen looks like it does not exist", async () => {
    const stranger = await t.createUser("stranger-loc@example.test");
    const [r] = await t.as<{ r: { ok: boolean; error: string } }>(U(stranger), `select set_kitchen_location($1, 'dhaka', null) as r`, [biz]);
    expect(r.r).toEqual({ ok: false, error: "not_found" });
  });
});

describe("district from city (0031 trigger)", () => {
  it("a new Bangladesh kitchen named after a district city gets that district", async () => {
    const owner = await t.createUser("trigger-loc@example.test");
    const [b] = await t.admin<{ district_key: string | null }>(
      `insert into businesses (kind, owner_id, slug, name, city, country_code, status) values ('home_chef', $1, 'loc-trigger-kitchen', 'Loc Trigger', 'সিলেট', 'BD', 'draft') returning district_key`,
      [owner],
    );
    expect(b.district_key).toBe("sylhet");
  });
});
