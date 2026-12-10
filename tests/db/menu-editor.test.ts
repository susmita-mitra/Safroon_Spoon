import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0015: menu editor functions — validation, tenancy, publishing, stock, photos. */
let t: TestDb;
let owner: string;
let otherOwner: string;
let customer: string;
let biz: string;
const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; id?: string; slug?: string };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;

const dish = (over: Record<string, unknown> = {}) => ({
  name: "Aloo Posto",
  name_bn: "আলু পোস্ত",
  description: "Potatoes in poppy-seed paste.",
  cuisine_key: "bengali",
  serves: 2,
  prep_time_minutes: 40,
  min_quantity: 1,
  offers_pickup: true,
  offers_delivery: false,
  variants: [
    { name: "Regular", price_minor: 18000, is_default: true },
    { name: "Family", price_minor: 42000 },
  ],
  allergens: ["mustard"],
  dietary: ["vegetarian"],
  ingredients: ["Potato", "Poppy seeds", "Mustard oil"],
  preorder: { lead_time_minutes: 120, cutoff_time: "20:00", cutoff_days_before: 1, allowed_weekdays: [5, 6], max_per_day: 10 },
  ...over,
});

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  customer = await t.createUser("customer@example.test");
}, 120_000);

describe("categories", () => {
  it("members create, rename and delete categories; duplicates and strangers refused", async () => {
    const created = await rpc(owner, `save_menu_category($1, null, 'Vegetarian', 'নিরামিষ', 50)`, [biz]);
    expect(created).toMatchObject({ ok: true });
    expect(await rpc(owner, `save_menu_category($1, null, 'vegetarian')`, [biz])).toMatchObject({ ok: false, error: "duplicate" });
    expect(await rpc(otherOwner, `save_menu_category($1, null, 'Hack')`, [biz])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(customer, `save_menu_category($1, null, 'Hack')`, [biz])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `save_menu_category($1, $2, 'Veg plates')`, [biz, created.id])).toMatchObject({ ok: true });
    expect(await rpc(owner, `delete_menu_category($1)`, [created.id])).toMatchObject({ ok: true });
  });
});

describe("save_menu_item", () => {
  let itemId: string;

  it("creates a draft dish with variants, tags, ingredients and a preorder rule", async () => {
    const res = await rpc(owner, `save_menu_item($1, null, $2)`, [biz, JSON.stringify(dish())]);
    expect(res).toMatchObject({ ok: true });
    expect(res.slug).toMatch(/^aloo-posto-[0-9a-f]{5}$/);
    itemId = res.id!;
    const [{ e }] = await t.as<{ e: Record<string, unknown> }>(U(owner), `select menu_editor_item($1) e`, [itemId]);
    expect(e).toMatchObject({ name: "Aloo Posto", is_published: false, allergens: ["mustard"], dietary: ["vegetarian"], ingredients: ["Potato", "Poppy seeds", "Mustard oil"] });
    expect((e.preorder as Record<string, unknown>).max_per_day).toBe(10);
    const variants = e.variants as { name: string; price_minor: number; is_default: boolean }[];
    expect(variants.map((v) => [v.name, Number(v.price_minor), v.is_default])).toEqual([["Regular", 18000, true], ["Family", 42000, false]]);
    // Drafts are invisible to the public.
    expect(await t.as(anon, `select id from menu_items where id = $1`, [itemId])).toHaveLength(0);
  });

  it("updates variants in place (keeps ids), and never re-parents another dish's variant", async () => {
    const [{ e }] = await t.as<{ e: { variants: { id: string; name: string }[] } }>(U(owner), `select menu_editor_item($1) e`, [itemId]);
    const regular = e.variants.find((v) => v.name === "Regular")!;
    const foreign = (await t.admin<{ id: string }>(`select v.id from menu_variants v join menu_items mi on mi.id = v.menu_item_id where mi.slug = 'chicken-bhuna-ruma' limit 1`))[0].id;
    const res = await rpc(owner, `save_menu_item($1, $2, $3)`, [biz, itemId, JSON.stringify(dish({
      variants: [{ id: regular.id, name: "Single", price_minor: 20000, is_default: true }, { id: foreign, name: "Party", price_minor: 90000 }],
    }))]);
    expect(res).toMatchObject({ ok: true });
    const rows = await t.admin<{ id: string; name: string; menu_item_id: string }>(`select id, name, menu_item_id from menu_variants where menu_item_id = $1 order by sort_order`, [itemId]);
    expect(rows.map((r) => r.name)).toEqual(["Single", "Party"]);
    expect(rows[0].id).toBe(regular.id);
    expect(rows[1].id).not.toBe(foreign);
    expect((await t.admin(`select 1 from menu_variants where id = $1 and menu_item_id <> $2`, [foreign, itemId])).length).toBe(1);
  });

  it("rejects invalid dishes and other kitchens' categories", async () => {
    const otherCat = (await t.admin<{ id: string }>(`select c.id from menu_categories c join businesses b on b.id = c.business_id where b.slug = 'mama-ades-pot' limit 1`))[0].id;
    for (const bad of [
      dish({ name: "X" }),
      dish({ variants: [] }),
      dish({ variants: [{ name: "A", price_minor: 1 }, { name: "a", price_minor: 2 }] }),
      dish({ allergens: ["not-an-allergen"] }),
      dish({ offers_pickup: false, offers_delivery: false }),
      dish({ category_id: otherCat }),
      dish({ variants: [{ name: "A", price_minor: -5 }] }),
    ]) {
      expect(await rpc(owner, `save_menu_item($1, null, $2)`, [biz, JSON.stringify(bad)])).toMatchObject({ ok: false, error: "invalid" });
    }
    expect(await rpc(otherOwner, `save_menu_item($1, $2, $3)`, [biz, itemId, JSON.stringify(dish())])).toMatchObject({ ok: false, error: "not_found" });
  });

  it("publishes (public can see it), unpublishes, tracks stock and soft-deletes", async () => {
    expect(await rpc(owner, `set_menu_item_published($1, true)`, [itemId])).toEqual({ ok: true });
    expect(await t.as(anon, `select id from menu_items where id = $1`, [itemId])).toHaveLength(1);
    expect(await rpc(owner, `set_menu_item_stock($1, 4)`, [itemId])).toEqual({ ok: true });
    expect((await t.admin<{ q: number }>(`select quantity q from inventory_records where menu_item_id = $1 and on_date is null`, [itemId]))[0].q).toBe(4);
    expect(await rpc(owner, `set_menu_item_stock($1, null)`, [itemId])).toEqual({ ok: true });
    expect(await t.admin(`select 1 from inventory_records where menu_item_id = $1`, [itemId])).toHaveLength(0);
    expect(await rpc(otherOwner, `set_menu_item_published($1, false)`, [itemId])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `delete_menu_item($1)`, [itemId])).toEqual({ ok: true });
    expect(await t.as(anon, `select id from menu_items where id = $1`, [itemId])).toHaveLength(0);
    expect((await t.as<{ e: unknown }>(U(owner), `select menu_editor_item($1) e`, [itemId]))[0].e).toBeNull();
  });

  it("refuses to publish without an available variant", async () => {
    const res = await rpc(owner, `save_menu_item($1, null, $2)`, [biz, JSON.stringify(dish({ name: "Sold Out Dish", variants: [{ name: "One", price_minor: 100, is_available: false }] }))]);
    expect(await rpc(owner, `set_menu_item_published($1, true)`, [res.id])).toMatchObject({ ok: false, error: "no_available_variant" });
  });

  it("accepts only photo paths inside the kitchen's own folder", async () => {
    const res = await rpc(owner, `save_menu_item($1, null, $2)`, [biz, JSON.stringify(dish({ name: "Photo Dish" }))]);
    const good = `${biz}/${res.id}/00000000-0000-4000-8000-000000000001.jpg`;
    expect(await rpc(owner, `set_menu_item_photo($1, $2)`, [res.id, good])).toEqual({ ok: true });
    const otherBiz = (await t.admin<{ id: string }>(`select id from businesses where slug = 'mama-ades-pot'`))[0].id;
    expect(await rpc(owner, `set_menu_item_photo($1, $2)`, [res.id, `${otherBiz}/${res.id}/00000000-0000-4000-8000-000000000001.jpg`])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `set_menu_item_photo($1, $2)`, [res.id, `${biz}/${res.id}/../x.jpg`])).toMatchObject({ ok: false, error: "invalid" });
  });

  it("keeps the tables themselves read-only for end users", async () => {
    await expectDenied(t.as(U(owner), `insert into menu_items (business_id, slug, name) values ($1, 'direct-insert', 'Direct')`, [biz]));
    await expectDenied(t.as(U(owner), `update menu_variants set price_minor = 1`));
  });
});
