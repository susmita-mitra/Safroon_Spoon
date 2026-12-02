import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0009: column privacy + public discovery functions, on the real fixture. */
let t: TestDb;
let draftOwner: string;
const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });

type Row = {
  slug: string;
  kitchen_slug: string;
  price_minor: string;
  currency: string;
  dietary: string[];
  allergens: string[];
  availability: { status: string; earliest?: string };
  total_count: string;
  is_sample: boolean;
};

/** Call search_dishes as anon with named args. */
async function search(args: Record<string, unknown> = {}, actor: Parameters<TestDb["as"]>[0] = anon): Promise<Row[]> {
  const names = Object.keys(args);
  const sql = `select * from search_dishes(${names.map((n, i) => `p_${n} => $${i + 1}`).join(", ")})`;
  return t.as<Row>(actor, sql, Object.values(args));
}
const slugs = (rows: Row[]) => rows.map((r) => r.slug);

beforeAll(async () => {
  t = await createTestDb();
  await loadMarketplaceFixture(t);
  // A draft kitchen whose dish must never appear publicly.
  draftOwner = await t.createUser("draft-owner@example.test");
  const [b] = await t.admin<{ id: string }>(
    `insert into businesses (kind, owner_id, slug, name, status) values ('home_chef', $1, 'secret-draft-kitchen', 'Secret Biryani House', 'draft') returning id`,
    [draftOwner],
  );
  await t.admin(`insert into chef_businesses (business_id) values ($1)`, [b.id]);
  await t.admin(`insert into business_members values ($1, $2, 'owner', now())`, [b.id, draftOwner]);
  const [i] = await t.admin<{ id: string }>(
    `insert into menu_items (business_id, slug, name, cuisine_key, is_published) values ($1, 'secret-biryani', 'Secret Biryani', 'south-asian', true) returning id`,
    [b.id],
  );
  await t.admin(`insert into menu_variants (menu_item_id, name, price_minor, currency, is_default) values ($1, 'Plate', 1000, 'BDT', true)`, [i.id]);
}, 120_000);

describe("column privacy (0009)", () => {
  it("anon cannot read owner ids or capacity limits", async () => {
    await expectDenied(t.as(anon, `select owner_id from businesses limit 1`));
    await expectDenied(t.as(anon, `select daily_order_limit from chef_businesses limit 1`));
    await expectDenied(t.as(anon, `select max_per_day from preorder_rules limit 1`));
    await expectDenied(t.as(anon, `select * from businesses limit 1`)); // select * includes owner_id
  });

  it("anon can still read every public column (and RLS still filters rows)", async () => {
    const rows = await t.as<{ slug: string }>(
      anon,
      `select id, slug, name, tagline, city, currency, time_zone, is_demo, temporarily_closed from businesses order by slug`,
    );
    expect(rows.length).toBe(6); // the draft kitchen is excluded by RLS
    const chef = await t.as(anon, `select cuisine_tags, offers_pickup, offers_delivery, default_lead_time_minutes from chef_businesses`);
    expect(chef.length).toBe(6);
    const rules = await t.as(anon, `select cutoff_time, cutoff_days_before, lead_time_minutes from preorder_rules`);
    expect(rules.length).toBeGreaterThan(0);
  });

  it("signed-in non-members cannot read capacity either", async () => {
    await expectDenied(t.as(U(draftOwner), `select daily_order_limit from chef_businesses limit 1`));
  });
});

describe("search_dishes — text search", () => {
  it("lists every public dish and nothing from drafts", async () => {
    const rows = await search({ limit: 48 });
    expect(rows.length).toBe(25);
    expect(Number(rows[0].total_count)).toBe(25);
    expect(slugs(rows)).not.toContain("secret-biryani");
    expect(rows.every((r) => r.is_sample)).toBe(true);
  });

  it("matches dish names in English, Bengali, and with typos", async () => {
    expect(slugs(await search({ query: "biryani" }))[0]).toBe("mutton-kacchi-biryani");
    expect(slugs(await search({ query: "বিরিয়ানি" }))).toContain("mutton-kacchi-biryani");
    expect(slugs(await search({ query: "biriyani" }))).toContain("mutton-kacchi-biryani");
    expect(slugs(await search({ query: "Biryani" }))).not.toContain("secret-biryani");
  });

  it("matches kitchen names and cuisine names", async () => {
    const lina = await search({ query: "Lina" });
    expect(new Set(lina.map((r) => r.kitchen_slug))).toEqual(new Set(["linas-levant-table"]));
    const mideast = await search({ query: "Middle Eastern" });
    expect(mideast.length).toBe(4);
  });

  it("returns an empty set (not an error) for no matches and treats wildcards literally", async () => {
    expect(await search({ query: "zzqx-no-such-dish" })).toEqual([]);
    expect(await search({ query: "%%%" })).toEqual([]);
    expect(await search({ query: "_" })).toEqual([]);
  });

  it("ranks the closest name match first", async () => {
    expect(slugs(await search({ query: "chicken suya" }))[0]).toBe("chicken-suya");
  });
});

describe("search_dishes — filters combine", () => {
  it("cuisine: ANY of the selected", async () => {
    const rows = await search({ cuisines: ["african", "middle-eastern"], limit: 48 });
    expect(rows.length).toBe(8);
  });

  it("dietary: ALL of the selected", async () => {
    const veg = await search({ dietary: ["vegetarian"], limit: 48 });
    const vegan = await search({ dietary: ["vegetarian", "vegan"], limit: 48 });
    expect(vegan.length).toBeLessThan(veg.length);
    for (const r of vegan) expect(r.dietary).toEqual(expect.arrayContaining(["vegetarian", "vegan"]));
  });

  it("allergens: NONE of the excluded", async () => {
    const rows = await search({ exclude_allergens: ["milk", "gluten", "fish"], limit: 48 });
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.allergens.some((a) => ["milk", "gluten", "fish"].includes(a))).toBe(false);
  });

  it("category matches case-insensitively across kitchens", async () => {
    const rows = await search({ categories: ["mains"], limit: 48 });
    expect(rows.length).toBeGreaterThan(5);
    expect(new Set(rows.map((r) => r.kitchen_slug)).size).toBeGreaterThan(2);
  });

  it("price range applies within the chosen currency only", async () => {
    const rows = await search({ currency: "BDT", min_price: 20000, max_price: 40000, limit: 48 });
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.currency).toBe("BDT");
      expect(Number(r.price_minor)).toBeGreaterThanOrEqual(20000);
      expect(Number(r.price_minor)).toBeLessThanOrEqual(40000);
    }
    // Without a currency, price bounds are ignored (never compare across currencies).
    expect((await search({ min_price: 999999, limit: 48 })).length).toBe(25);
  });

  it("combines cuisine + dietary + fulfilment + query", async () => {
    const rows = await search({ query: "dal", cuisines: ["bengali"], dietary: ["vegetarian"], fulfilment: "pickup" });
    expect(slugs(rows)).toEqual(expect.arrayContaining(["mezbani-chana-dal", "shatkora-dal"]));
    for (const r of rows) expect(r.dietary).toContain("vegetarian");
  });

  it("kitchen filter scopes to one kitchen", async () => {
    const rows = await search({ kitchen: "mama-ades-pot", limit: 48 });
    expect(rows.length).toBe(4);
    expect(rows.every((r) => r.currency === "CAD")).toBe(true);
  });

  it("availability filter uses computed availability, never raw stock", async () => {
    const orderable = await search({ availability: "orderable", limit: 48 });
    for (const r of orderable) expect(["available_today", "preorder"]).toContain(r.availability.status);
    const today = await search({ availability: "today", limit: 48 });
    for (const r of today) expect(r.availability.status).toBe("available_today");
    expect(today.length).toBeLessThanOrEqual(orderable.length);
    for (const r of orderable) expect(Object.keys(r.availability).sort()).toEqual(["earliest", "low_stock", "status"]);
  });

  it("sorts and paginates with a stable total", async () => {
    const asc = await search({ currency: "BDT", sort: "price_asc", limit: 48 });
    const prices = asc.map((r) => Number(r.price_minor));
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const p1 = await search({ limit: 10, offset: 0 });
    const p3 = await search({ limit: 10, offset: 20 });
    expect(p1.length).toBe(10);
    expect(p3.length).toBe(5);
    expect(p1[0].total_count).toBe(p3[0].total_count);
    expect(slugs(p1).some((s) => slugs(p3).includes(s))).toBe(false);
  });

  it("clamps abusive limits", async () => {
    expect((await search({ limit: 100000 })).length).toBeLessThanOrEqual(48);
  });
});

describe("discover_facets & list_kitchens", () => {
  it("facet counts reflect only the public catalogue", async () => {
    const [{ f }] = await t.as<{ f: Record<string, unknown> & { cuisines: { key: string; count: number }[]; currencies: { code: string }[] } }>(
      anon,
      `select discover_facets() as f`,
    );
    expect(f.dish_count).toBe(25);
    expect(f.kitchen_count).toBe(6);
    expect(f.cuisines.reduce((s, c) => s + c.count, 0)).toBe(25);
    expect(f.currencies.map((c) => c.code).sort()).toEqual(["BDT", "CAD", "GBP"]);
  });

  it("lists active kitchens with public dish counts and no private fields", async () => {
    const rows = await t.as<Record<string, unknown>>(anon, `select * from list_kitchens()`);
    expect(rows.length).toBe(6);
    expect(rows.find((r) => r.slug === "ruma-kitchen")?.dish_count).toBe(5);
    expect(Object.keys(rows[0])).not.toContain("owner_id");
    expect(Object.keys(rows[0])).not.toContain("daily_order_limit");
    const levant = await t.as<{ slug: string }>(anon, `select slug from list_kitchens(p_cuisine => 'middle-eastern')`);
    expect(levant.map((r) => r.slug)).toEqual(["linas-levant-table"]);
    const byCity = await t.as<{ slug: string }>(anon, `select slug from list_kitchens(p_query => 'Toronto')`);
    expect(byCity.map((r) => r.slug)).toEqual(["mama-ades-pot"]);
  });

  it("featured setting exists, is public and starts empty", async () => {
    const [row] = await t.as<{ value: unknown }>(anon, `select value from platform_settings where key = 'discover.featured_dishes'`);
    expect(row.value).toEqual([]);
  });
});

describe("search_dishes — editorial slugs", () => {
  it("returns only the requested dishes, in the requested order, skipping non-public ones", async () => {
    const rows = await search({ slugs: ["shahi-firni", "secret-biryani", "lamb-mandi", "no-such-dish"] });
    expect(slugs(rows)).toEqual(["shahi-firni", "lamb-mandi"]);
  });
});
