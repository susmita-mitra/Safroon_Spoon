import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0010: BD districts, favourites and the address book — privacy, limits, defaults. */
let t: TestDb;
let alice: string;
let bob: string;
let noRole: string;
let kitchenOwner: string;
let businessIds: Record<string, string>;
const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });

const setFav = async (id: string, kind: string, slug: string, saved: boolean) =>
  (await t.as<{ r: string }>(U(id), `select set_favorite($1, $2, $3) as r`, [kind, slug, saved]))[0].r;

beforeAll(async () => {
  t = await createTestDb();
  ({ businessIds } = await loadMarketplaceFixture(t));
  alice = await t.createUser("alice@example.test", { display_name: "Alice" });
  bob = await t.createUser("bob@example.test", { display_name: "Bob" });
  noRole = await t.createUser("norole@example.test", { display_name: "No role" });
  await t.admin(`delete from user_roles where user_id = $1`, [noRole]);
  [{ owner_id: kitchenOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'ruma-kitchen'`);
  // A draft dish that must never be saveable.
  await t.admin(
    `insert into menu_items (business_id, slug, name, cuisine_key, is_published) values ($1, 'hidden-draft-dish', 'Hidden Draft', 'bengali', false)`,
    [businessIds["ruma-kitchen"]],
  );
}, 120_000);

describe("Bangladesh divisions and districts (reference data)", () => {
  it("has 8 divisions and 64 districts, readable by anon, each with a Bengali name", async () => {
    const divisions = await t.as<{ key: string }>(anon, `select key from bd_divisions`);
    expect(divisions).toHaveLength(8);
    const districts = await t.as<{ division_key: string; name_bn: string }>(anon, `select division_key, name_bn from bd_districts`);
    expect(districts).toHaveLength(64);
    expect(districts.every((d) => /[ঀ-৿]/.test(d.name_bn))).toBe(true);
    const per = Object.fromEntries(
      (await t.as<{ division_key: string; n: number }>(anon, `select division_key, count(*)::int n from bd_districts group by 1`)).map((r) => [r.division_key, r.n]),
    );
    expect(per).toEqual({ barishal: 6, chattogram: 11, dhaka: 13, khulna: 10, mymensingh: 4, rajshahi: 8, rangpur: 8, sylhet: 4 });
  });

  it("is read-only for end users", async () => {
    await expectDenied(t.as(U(alice), `insert into bd_districts (key, division_key, name_en, name_bn) values ('x', 'dhaka', 'X', 'এক্স')`));
    await expectDenied(t.as(anon, `delete from bd_divisions`));
  });
});

describe("favourites", () => {
  it("anon can neither read favourites nor call the save function", async () => {
    await expectDenied(t.as(anon, `select * from favorites`));
    await expectDenied(t.as(anon, `select set_favorite('dish', 'chicken-bhuna-ruma', true)`));
    await expectDenied(t.as(anon, `select * from my_favorites()`));
  });

  it("saves dishes and kitchens idempotently and lists them newest first", async () => {
    expect(await setFav(alice, "dish", "chicken-bhuna-ruma", true)).toBe("saved");
    expect(await setFav(alice, "dish", "chicken-bhuna-ruma", true)).toBe("saved");
    expect(await setFav(alice, "kitchen", "ruma-kitchen", true)).toBe("saved");
    const mine = await t.as<{ kind: string; slug: string }>(U(alice), `select kind, slug from my_favorites()`);
    expect(mine.map((r) => `${r.kind}:${r.slug}`).sort()).toEqual(["dish:chicken-bhuna-ruma", "kitchen:ruma-kitchen"]);
    const kitchens = await t.as<{ slug: string; dish_count: number }>(U(alice), `select slug, dish_count from my_saved_kitchens()`);
    expect(kitchens).toEqual([{ slug: "ruma-kitchen", dish_count: 5 }]);
  });

  it("refuses unknown, draft or malformed targets", async () => {
    expect(await setFav(alice, "dish", "does-not-exist", true)).toBe("not_found");
    expect(await setFav(alice, "dish", "hidden-draft-dish", true)).toBe("not_found");
    expect(await setFav(alice, "recipe", "chicken-bhuna-ruma", true)).toBe("not_found");
  });

  it("is private: other users and the kitchen owner cannot see who saved what", async () => {
    expect(await t.as(U(bob), `select * from favorites`)).toHaveLength(0);
    expect(await t.as(U(kitchenOwner), `select * from favorites where business_id = $1`, [businessIds["ruma-kitchen"]])).toHaveLength(0);
    expect(await t.as(U(bob), `select * from my_favorites()`)).toHaveLength(0);
    await t.as(U(bob), `delete from favorites`); // RLS: deletes nothing of Alice's
    expect(await t.as(U(alice), `select * from favorites`)).toHaveLength(2);
  });

  it("cannot be written for someone else, edited, or point at two targets", async () => {
    await expectDenied(t.as(U(bob), `insert into favorites (user_id, business_id) values ($1, $2)`, [alice, businessIds["ruma-kitchen"]]));
    await expectDenied(t.as(U(alice), `update favorites set created_at = now()`));
    await expectDenied(
      t.as(U(alice), `insert into favorites (menu_item_id, business_id) select mi.id, mi.business_id from menu_items mi where mi.slug = 'chicken-suya'`),
      /favorites_one_target/,
    );
  });

  it("requires the favorites.manage permission", async () => {
    expect(await setFav(noRole, "dish", "chicken-suya", true)).toBe("forbidden");
    await expectDenied(t.as(U(noRole), `insert into favorites (business_id) values ($1)`, [businessIds["mama-ades-pot"]]));
  });

  it("removes idempotently", async () => {
    expect(await setFav(alice, "dish", "chicken-bhuna-ruma", false)).toBe("removed");
    expect(await setFav(alice, "dish", "chicken-bhuna-ruma", false)).toBe("removed");
    const mine = await t.as<{ slug: string }>(U(alice), `select slug from my_favorites()`);
    expect(mine.map((r) => r.slug)).toEqual(["ruma-kitchen"]);
  });

  it("hides saved items whose kitchen is no longer public", async () => {
    expect(await setFav(bob, "dish", "party-jollof", true)).toBe("saved");
    await t.admin(`update businesses set status = 'suspended' where slug = 'mama-ades-pot'`);
    expect(await t.as(U(bob), `select * from my_favorites()`)).toHaveLength(0);
    await t.admin(`update businesses set status = 'active' where slug = 'mama-ades-pot'`);
    expect(await t.as(U(bob), `select * from my_favorites()`)).toHaveLength(1);
  });

  it("caps saved items at 500 per account", async () => {
    const carol = await t.createUser("carol@example.test", { display_name: "Carol" });
    const biz = businessIds["linas-levant-table"];
    await t.admin(
      `insert into menu_items (business_id, slug, name, cuisine_key, is_published)
       select $1, 'bulk-dish-' || g, 'Bulk ' || g, 'fusion', true from generate_series(1, 500) g`,
      [biz],
    );
    await t.admin(
      `insert into favorites (user_id, menu_item_id) select $1, id from menu_items where slug like 'bulk-dish-%'`,
      [carol],
    );
    expect(await setFav(carol, "kitchen", "linas-levant-table", true)).toBe("limit");
    await expectDenied(t.as(U(carol), `insert into favorites (business_id) values ($1)`, [biz]), /favorites_limit/);
  });
});

describe("address book", () => {
  const BD = (label: string, extra = "") =>
    `insert into customer_addresses (label, recipient_name, division_key, district_key, area, address_line${extra ? ", is_default" : ""})
     values ('${label}', 'Alice', 'dhaka', 'dhaka', 'Dhanmondi', 'House 1, Road 2'${extra ? `, ${extra}` : ""}) returning id, is_default`;

  it("anon has no access", async () => {
    await expectDenied(t.as(anon, `select * from customer_addresses`));
    await expectDenied(t.as(anon, BD("Home")));
  });

  it("makes the first address the default and moves the default on request", async () => {
    const [home] = await t.as<{ id: string; is_default: boolean }>(U(alice), BD("Home"));
    expect(home.is_default).toBe(true);
    const [office] = await t.as<{ id: string; is_default: boolean }>(U(alice), BD("Office"));
    expect(office.is_default).toBe(false);
    await t.as(U(alice), `update customer_addresses set is_default = true where id = $1`, [office.id]);
    const rows = await t.as<{ label: string; is_default: boolean }>(U(alice), `select label, is_default from customer_addresses order by label`);
    expect(rows).toEqual([{ label: "Home", is_default: false }, { label: "Office", is_default: true }]);
    // Inserting a new default also moves it.
    await t.as(U(alice), BD("Parents", "true"));
    const defaults = await t.as<{ label: string }>(U(alice), `select label from customer_addresses where is_default`);
    expect(defaults).toEqual([{ label: "Parents" }]);
  });

  it("promotes the newest remaining address when the default is deleted", async () => {
    await t.as(U(alice), `delete from customer_addresses where is_default`);
    const defaults = await t.as<{ label: string }>(U(alice), `select label from customer_addresses where is_default`);
    expect(defaults).toEqual([{ label: "Office" }]);
  });

  it("validates Bangladesh districts and international addresses", async () => {
    // District from another division.
    await expectDenied(
      t.as(U(alice), `insert into customer_addresses (label, recipient_name, division_key, district_key, address_line) values ('X', 'A', 'sylhet', 'dhaka', 'Line')`),
      /customer_addresses_district_fk/,
    );
    // BD without a district.
    await expectDenied(
      t.as(U(alice), `insert into customer_addresses (label, recipient_name, address_line) values ('X', 'A', 'Line')`),
      /customer_addresses_region/,
    );
    // Non-BD needs a city and no district.
    await expectDenied(
      t.as(U(alice), `insert into customer_addresses (label, recipient_name, country_code, address_line) values ('X', 'A', 'GB', 'Line')`),
      /customer_addresses_region/,
    );
    await expectDenied(
      t.as(U(alice), `insert into customer_addresses (label, recipient_name, country_code, city, division_key, district_key, address_line) values ('X', 'A', 'GB', 'London', 'dhaka', 'dhaka', 'Line')`),
      /customer_addresses_region/,
    );
    const [gb] = await t.as<{ id: string }>(
      U(alice),
      `insert into customer_addresses (label, recipient_name, country_code, city, postal_code, address_line, phone) values ('London', 'A', 'GB', 'London', 'E1 6AN', '1 High St', '+447700900123') returning id`,
    );
    expect(gb.id).toBeTruthy();
  });

  it("accepts an optional map pin only as a valid latitude/longitude pair (0012)", async () => {
    const ins = (lat: string, lng: string) =>
      t.as(U(alice), `insert into customer_addresses (label, recipient_name, division_key, district_key, address_line, latitude, longitude) values ('Pin', 'A', 'dhaka', 'dhaka', 'Line', ${lat}, ${lng}) returning id`);
    await expectDenied(ins("23.75", "null"), /customer_addresses_pin_pair/);
    await expectDenied(ins("91", "90.4"), /customer_addresses_latitude_check/);
    const [row] = await ins("23.746466", "90.376015");
    expect(row).toBeTruthy();
  });

  it("stores phones only in E.164 form", async () => {
    await expectDenied(
      t.as(U(alice), `insert into customer_addresses (label, recipient_name, division_key, district_key, address_line, phone) values ('P', 'A', 'dhaka', 'dhaka', 'Line', '01712345678')`),
      /customer_addresses_phone_check/,
    );
  });

  it("is owner-only: other users and kitchen owners cannot read, change or delete it", async () => {
    expect(await t.as(U(bob), `select * from customer_addresses`)).toHaveLength(0);
    expect(await t.as(U(kitchenOwner), `select phone from customer_addresses`)).toHaveLength(0);
    expect(await t.as(U(bob), `update customer_addresses set label = 'pwned' returning id`)).toHaveLength(0);
    expect(await t.as(U(bob), `delete from customer_addresses returning id`)).toHaveLength(0);
    await expectDenied(
      t.as(U(bob), `insert into customer_addresses (user_id, label, recipient_name, division_key, district_key, address_line) values ($1, 'X', 'A', 'dhaka', 'dhaka', 'Line')`, [alice]),
    );
    await expectDenied(t.as(U(alice), `update customer_addresses set user_id = $1`, [bob]));
  });

  it("requires the addresses.manage permission", async () => {
    await expectDenied(
      t.as(U(noRole), `insert into customer_addresses (label, recipient_name, division_key, district_key, address_line) values ('X', 'A', 'dhaka', 'dhaka', 'Line')`),
    );
  });

  it("caps the address book at 10", async () => {
    const dave = await t.createUser("dave@example.test", { display_name: "Dave" });
    for (let i = 0; i < 10; i++) await t.as(U(dave), BD(`A${i}`));
    await expectDenied(t.as(U(dave), BD("Eleven")), /addresses_limit/);
    expect(await t.as(U(dave), `select * from customer_addresses where is_default`)).toHaveLength(1);
  });

  it("is removed with the account", async () => {
    await t.admin(`delete from auth.users where id = $1`, [alice]);
    expect(await t.admin(`select * from customer_addresses where user_id = $1`, [alice])).toHaveLength(0);
    expect(await t.admin(`select * from favorites where user_id = $1`, [alice])).toHaveLength(0);
  });
});
