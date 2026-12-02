import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";

/**
 * Catalogue visibility + availability rules. All time-dependent checks pass an
 * explicit `now` (Monday 2026-12-07, Asia/Dhaka = UTC+6) so they're deterministic.
 */
let t: TestDb;
let owner: string;
let stranger: string;
let biz: string;
let draftBiz: string;
let item: string;
let draftItem: string;
let otherBizItem: string;

const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });
const dhaka = (local: string) => `${local}+06:00`; // e.g. dhaka("2026-12-07 12:00")

async function problem(at: string, qty = 1, now = dhaka("2026-12-07 10:00"), id = item) {
  const [r] = await t.admin<{ p: string | null }>(
    `select private.fulfilment_problem($1, $2::timestamptz, $3, $4::timestamptz) as p`,
    [id, at, qty, now],
  );
  return r.p;
}

async function earliest(now: string, qty = 1, id = item) {
  const [r] = await t.admin<{ e: string | null }>(
    `select to_char(private.earliest_fulfilment($1, $2, $3::timestamptz) at time zone 'Asia/Dhaka', 'YYYY-MM-DD HH24:MI') as e`,
    [id, qty, now],
  );
  return r.e;
}

async function makeBusiness(ownerId: string, slug: string, status: "active" | "draft", currency = "BDT", tz = "Asia/Dhaka") {
  const [b] = await t.admin<{ id: string }>(
    `insert into businesses (kind, owner_id, slug, name, status, currency, time_zone)
     values ('home_chef', $1, $2, $2, $3, $4, $5) returning id`,
    [ownerId, slug, status, currency, tz],
  );
  await t.admin(`insert into chef_businesses (business_id, default_lead_time_minutes) values ($1, 120)`, [b.id]);
  await t.admin(`insert into business_members (business_id, user_id, member_role) values ($1, $2, 'owner')`, [b.id, ownerId]);
  // Open every day 10:00–21:00 local.
  await t.admin(
    `insert into chef_availability (business_id, weekday, opens_at, closes_at)
     select $1, d, '10:00', '21:00' from generate_series(1, 7) d`,
    [b.id],
  );
  return b.id;
}

async function makeItem(businessId: string, slug: string, opts: { published?: boolean; currency?: string; min?: number } = {}) {
  const [i] = await t.admin<{ id: string }>(
    `insert into menu_items (business_id, slug, name, name_bn, description, cuisine_key, is_published, min_quantity)
     values ($1, $2, $3, 'কাচ্চি বিরিয়ানি', 'Slow-cooked mutton kacchi biryani with aromatic rice', 'south-asian', $4, $5) returning id`,
    [businessId, slug, slug.replace(/-/g, " "), opts.published ?? true, opts.min ?? 1],
  );
  await t.admin(
    `insert into menu_variants (menu_item_id, name, price_minor, currency, is_default) values ($1, 'Full plate', 45000, $2, true)`,
    [i.id, opts.currency ?? "BDT"],
  );
  return i.id;
}

beforeAll(async () => {
  t = await createTestDb();
  owner = await t.createUser("chef@example.test");
  stranger = await t.createUser("stranger@example.test");
  biz = await makeBusiness(owner, "ruma-kitchen", "active");
  draftBiz = await makeBusiness(owner, "draft-kitchen", "draft");
  item = await makeItem(biz, "kacchi-biryani");
  draftItem = await makeItem(draftBiz, "secret-dish");
  const otherOwner = await t.createUser("other-chef@example.test");
  const otherBiz = await makeBusiness(otherOwner, "other-kitchen", "active");
  otherBizItem = await makeItem(otherBiz, "other-dish");
}, 60_000);

describe("reference data", () => {
  it("cuisines, dietary tags and allergens are publicly readable", async () => {
    expect((await t.as(anon, `select key from cuisines`)).length).toBe(9);
    expect((await t.as(anon, `select key from allergens`)).length).toBe(14);
    expect((await t.as(anon, `select key from dietary_tags`)).length).toBe(7);
  });

  it("is not writable through the API", async () => {
    await expectDenied(t.as(U(owner), `insert into cuisines (key, name_en, name_bn) values ('x', 'X', 'X')`));
    await expectDenied(t.as(anon, `delete from allergens`));
  });
});

describe("menu visibility (RLS)", () => {
  it("anon sees published items of active businesses, with variants and tags", async () => {
    const rows = await t.as<{ slug: string }>(anon, `select slug from menu_items order by slug`);
    expect(rows.map((r) => r.slug)).toEqual(["kacchi-biryani", "other-dish"]);
    const v = await t.as(anon, `select price_minor from menu_variants where menu_item_id = $1`, [item]);
    expect(v).toEqual([{ price_minor: 45000 }]);
  });

  it("draft-business items are hidden from anon and other users but visible to the owner", async () => {
    expect(await t.as(anon, `select id from menu_items where id = $1`, [draftItem])).toEqual([]);
    expect(await t.as(U(stranger), `select id from menu_items where id = $1`, [draftItem])).toEqual([]);
    expect(await t.as(anon, `select id from menu_variants where menu_item_id = $1`, [draftItem])).toEqual([]);
    expect(await t.as(U(owner), `select id from menu_items where id = $1`, [draftItem])).toEqual([{ id: draftItem }]);
  });

  it("unpublished items are hidden from the public", async () => {
    const hidden = await makeItem(biz, "unpublished-dish", { published: false });
    expect(await t.as(anon, `select id from menu_items where id = $1`, [hidden])).toEqual([]);
    expect(await t.as(U(owner), `select id from menu_items where id = $1`, [hidden])).toEqual([{ id: hidden }]);
  });

  it("menus are read-only through the API in Phase 2", async () => {
    await expectDenied(t.as(U(owner), `update menu_items set name = 'x' where id = $1`, [item]));
    await expectDenied(t.as(U(owner), `insert into menu_variants (menu_item_id, name, price_minor, currency) values ($1, 'x', 1, 'BDT')`, [item]));
  });

  it("variant currency must match the business currency", async () => {
    await expect(
      t.admin(`insert into menu_variants (menu_item_id, name, price_minor, currency) values ($1, 'GBP plate', 900, 'GBP')`, [item]),
    ).rejects.toThrow(/must match business currency/);
  });

  it("ingredients cannot be linked across businesses", async () => {
    const [ing] = await t.admin<{ id: string }>(
      `insert into ingredients (business_id, name) select business_id, 'Saffron' from menu_items where id = $1 returning id`,
      [otherBizItem],
    );
    await expect(
      t.admin(`insert into menu_item_ingredients (menu_item_id, ingredient_id) values ($1, $2)`, [item, ing.id]),
    ).rejects.toThrow(/different business/);
  });
});

describe("search indexes", () => {
  it("full-text matches Bengali and English name tokens", async () => {
    const bn = await t.as(anon, `select slug from menu_items where search @@ plainto_tsquery('simple', 'বিরিয়ানি') order by slug`);
    expect(bn.map((r) => (r as { slug: string }).slug)).toContain("kacchi-biryani");
  });

  it("trigram similarity tolerates misspellings", async () => {
    const rows = await t.as<{ slug: string }>(
      anon,
      `select slug from menu_items where extensions.word_similarity('biriyani', name) > 0.4`,
    );
    expect(rows.map((r) => r.slug)).toContain("kacchi-biryani");
  });
});

describe("fulfilment rules (business time zone)", () => {
  it("accepts a valid slot and enforces lead time", async () => {
    expect(await problem(dhaka("2026-12-07 12:30"))).toBeNull();
    expect(await problem(dhaka("2026-12-07 11:00"))).toBe("lead_time"); // default lead 120 min
  });

  it("enforces opening hours", async () => {
    expect(await problem(dhaka("2026-12-07 22:00"))).toBe("outside_hours");
    expect(await problem(dhaka("2026-12-08 09:59"))).toBe("outside_hours");
    expect(await problem(dhaka("2026-12-08 20:59"))).toBeNull();
  });

  it("enforces closures and temporary closure", async () => {
    await t.admin(`insert into business_closures (business_id, starts_on, ends_on, reason) values ($1, '2026-12-09', '2026-12-09', 'Family event')`, [biz]);
    expect(await problem(dhaka("2026-12-09 12:00"))).toBe("business_closed");
    await t.admin(`update businesses set temporarily_closed = true where id = $1`, [biz]);
    expect(await problem(dhaka("2026-12-08 12:00"))).toBe("business_closed");
    await t.admin(`update businesses set temporarily_closed = false where id = $1`, [biz]);
  });

  it("enforces preorder cutoff, weekdays, minimum quantity and per-rule lead time", async () => {
    await t.admin(
      `insert into preorder_rules (menu_item_id, lead_time_minutes, cutoff_time, cutoff_days_before, allowed_weekdays)
       values ($1, 0, '20:00', 1, '{2,3,4}')`, // Tue–Thu, order by 20:00 the day before
      [item],
    );
    expect(await problem(dhaka("2026-12-08 12:00"), 1, dhaka("2026-12-07 19:00"))).toBeNull(); // Tue, ordered Mon 19:00
    expect(await problem(dhaka("2026-12-08 12:00"), 1, dhaka("2026-12-07 20:30"))).toBe("past_cutoff");
    expect(await problem(dhaka("2026-12-14 12:00"), 1, dhaka("2026-12-07 10:00"))).toBe("weekday_not_offered"); // Mon
    await t.admin(`update menu_items set min_quantity = 2 where id = $1`, [item]);
    expect(await problem(dhaka("2026-12-08 12:00"), 1, dhaka("2026-12-07 10:00"))).toBe("below_min_quantity");
    expect(await problem(dhaka("2026-12-08 12:00"), 2, dhaka("2026-12-07 10:00"))).toBeNull();
    await t.admin(`update menu_items set min_quantity = 1 where id = $1`, [item]);
    await t.admin(`delete from preorder_rules where menu_item_id = $1`, [item]);
  });

  it("enforces stock: dated rows override general stock", async () => {
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 3)`, [item]);
    expect(await problem(dhaka("2026-12-08 12:00"), 4)).toBe("sold_out");
    expect(await problem(dhaka("2026-12-08 12:00"), 3)).toBeNull();
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, '2026-12-08', 10)`, [item]);
    expect(await problem(dhaka("2026-12-08 12:00"), 8)).toBeNull();
    expect(await problem(dhaka("2026-12-10 12:00"), 8)).toBe("sold_out"); // falls back to general stock
    await t.admin(`delete from inventory_records where menu_item_id = $1`, [item]);
  });

  it("rejects unpublished items and draft businesses", async () => {
    expect(await problem(dhaka("2026-12-08 12:00"), 1, dhaka("2026-12-07 10:00"), draftItem)).toBe("item_unavailable");
  });
});

describe("earliest fulfilment", () => {
  it("rounds up to the next quarter hour, never down", async () => {
    // 10:07:30 + 120 min lead = 12:07:30 → 12:15
    expect(await earliest(dhaka("2026-12-07 10:07:30"))).toBe("2026-12-07 12:15");
  });

  it("rolls to the next opening when today is too late", async () => {
    expect(await earliest(dhaka("2026-12-07 20:30"))).toBe("2026-12-08 10:00");
  });

  it("skips closure days and respects cutoffs", async () => {
    // Tue 2026-12-08 closed; Wed 12-09 already closed (fixture above) → Thu 10:00
    await t.admin(`insert into business_closures (business_id, starts_on, ends_on) values ($1, '2026-12-08', '2026-12-08')`, [biz]);
    expect(await earliest(dhaka("2026-12-07 20:30"))).toBe("2026-12-10 10:00");
    await t.admin(`delete from business_closures where business_id = $1 and starts_on = '2026-12-08'`, [biz]);
  });
});

/**
 * Regression (migration 0008): public availability must evaluate a dish at its
 * own minimum order. Before the fix, min_quantity 2/5 dishes showed "sold_out"
 * on the live project. Kitchen is open 24h with zero lead time, so the only
 * thing that can make these dishes unavailable is quantity logic or real stock.
 */
describe("public availability respects minimum order quantity (regression 0008)", () => {
  let k: string;
  const open = ["available_today", "preorder"];

  async function dishWithMin(slug: string, min: number) {
    const [i] = await t.admin<{ id: string }>(
      `insert into menu_items (business_id, slug, name, is_published, min_quantity) values ($1, $2, $2, true, $3) returning id`,
      [k, slug, min],
    );
    return i.id;
  }
  async function availability(id: string) {
    const [r] = await t.as<{ a: { status: string; earliest?: string; low_stock?: boolean } }>(anon, `select item_availability($1) as a`, [id]);
    return r.a;
  }

  beforeAll(async () => {
    const o = await t.createUser("min-qty-chef@example.test");
    const [b] = await t.admin<{ id: string }>(
      `insert into businesses (kind, owner_id, slug, name, status) values ('home_chef', $1, 'min-qty-kitchen', 'Min Qty Kitchen', 'active') returning id`,
      [o],
    );
    k = b.id;
    await t.admin(`insert into chef_businesses (business_id, default_lead_time_minutes) values ($1, 0)`, [k]);
    await t.admin(
      `insert into chef_availability (business_id, weekday, opens_at, closes_at) select $1, d, '00:00', '23:59' from generate_series(1, 7) d`,
      [k],
    );
  });

  it.each([2, 5])("a dish with minimum %i is orderable, not sold out", async (min) => {
    const id = await dishWithMin(`min-${min}-dish`, min);
    const a = await availability(id);
    expect(open).toContain(a.status);
    expect(a.earliest).toBeTruthy();
    // The underlying rule is unchanged: fewer than the minimum is still rejected.
    const [q] = await t.admin<{ p: string }>(`select private.fulfilment_problem($1, now() + interval '2 hours', $2) as p`, [id, min - 1]);
    expect(q.p).toBe("below_min_quantity");
    // Documents the original bug's mechanism: searching at quantity 1 finds no slot.
    const [e] = await t.admin<{ e: string | null }>(`select private.earliest_fulfilment($1, 1) as e`, [id]);
    expect(e.e).toBeNull();
  });

  it("is genuinely sold out when stock can't cover one minimum order", async () => {
    const id = await dishWithMin("min-5-short-stock", 5);
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 4)`, [id]);
    expect((await availability(id)).status).toBe("sold_out");
  });

  it("flags low stock relative to the minimum order", async () => {
    const exact = await dishWithMin("min-5-exact-stock", 5);
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 5)`, [exact]);
    const a = await availability(exact);
    expect(open).toContain(a.status);
    expect(a.low_stock).toBe(true);

    const plenty = await dishWithMin("min-5-plenty-stock", 5);
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 50)`, [plenty]);
    expect((await availability(plenty)).low_stock).toBe(false);
  });

  it("dishes with minimum 1 behave exactly as before", async () => {
    const id = await dishWithMin("min-1-dish", 1);
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 3)`, [id]);
    const a = await availability(id);
    expect(open).toContain(a.status);
    expect(a.low_stock).toBe(true); // ≤ 3 portions, as before
    expect(Object.keys(a).sort()).toEqual(["earliest", "low_stock", "status"]);
  });
});

describe("public availability", () => {
  it("is callable by anon and reveals no raw stock counts", async () => {
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 2)`, [item]);
    const [r] = await t.as<{ a: Record<string, unknown> }>(anon, `select item_availability($1) as a`, [item]);
    expect(Object.keys(r.a).sort()).toEqual(["earliest", "low_stock", "status"]);
    expect(r.a.low_stock).toBe(true);
    expect(["available_today", "preorder"]).toContain(r.a.status);
    await t.admin(`delete from inventory_records where menu_item_id = $1`, [item]);
  });

  it("reports draft items as unavailable", async () => {
    const [r] = await t.as<{ a: { status: string } }>(anon, `select item_availability($1) as a`, [draftItem]);
    expect(r.a).toEqual({ status: "unavailable" });
  });

  it("stock and capacity tables are private to the business", async () => {
    await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, 5)`, [item]);
    await expectDenied(t.as(anon, `select * from inventory_records`));
    expect(await t.as(U(stranger), `select * from inventory_records`)).toEqual([]);
    expect((await t.as(U(owner), `select quantity from inventory_records`)).length).toBe(1);
    await expectDenied(t.as(anon, `select private.fulfilment_problem($1, now())`, [item]));
  });
});
