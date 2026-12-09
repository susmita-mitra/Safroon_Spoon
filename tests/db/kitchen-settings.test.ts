import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0014: members read private settings via a function; owners edit; hours/closures validated + audited. */
let t: TestDb;
let owner: string;
let stranger: string;
let biz: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  stranger = await t.createUser("stranger@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'home_chef')`, [stranger]);
}, 120_000);

describe("kitchen_settings", () => {
  it("gives members their private settings and gives nothing to others", async () => {
    const [{ s }] = await t.as<{ s: Record<string, unknown> }>(U(owner), `select kitchen_settings($1) s`, [biz]);
    expect(s).toMatchObject({ slug: "ruma-kitchen", daily_order_limit: 25, is_owner: true, delivery_fee_minor: 6000 });
    expect(Array.isArray(s.hours)).toBe(true);
    const [{ s: none }] = await t.as<{ s: unknown }>(U(stranger), `select kitchen_settings($1) s`, [biz]);
    expect(none).toBeNull();
    // The private column itself stays ungranted (0009).
    await expectDenied(t.as(U(owner), `select daily_order_limit from chef_businesses where business_id = $1`, [biz]));
  });
});

describe("update_kitchen_profile", () => {
  const good = { name: "Ruma's Kitchen", tagline: "Home cooking", cuisine_tags: ["bengali"], offers_pickup: true, offers_delivery: true, delivery_fee_minor: 5000, default_lead_time_minutes: 90, daily_order_limit: 20, accepting_orders: true, temporarily_closed: false };

  it("lets the owner save validated settings, and audits it", async () => {
    expect(await rpc(owner, `update_kitchen_profile($1, $2)`, [biz, JSON.stringify(good)])).toEqual({ ok: true });
    const [{ s }] = await t.as<{ s: Record<string, unknown> }>(U(owner), `select kitchen_settings($1) s`, [biz]);
    expect(s).toMatchObject({ delivery_fee_minor: 5000, daily_order_limit: 20, default_lead_time_minutes: 90 });
    expect((await t.admin(`select 1 from audit_logs where action = 'kitchen.profile_update' and outcome = 'success'`)).length).toBe(1);
  });

  it("rejects invalid input and non-owners", async () => {
    for (const bad of [{ ...good, name: "x" }, { ...good, cuisine_tags: ["not-a-cuisine"] }, { ...good, offers_pickup: false, offers_delivery: false }, { ...good, daily_order_limit: 0 }]) {
      expect(await rpc(owner, `update_kitchen_profile($1, $2)`, [biz, JSON.stringify(bad)])).toMatchObject({ ok: false, error: "invalid" });
    }
    expect(await rpc(stranger, `update_kitchen_profile($1, $2)`, [biz, JSON.stringify(good)])).toMatchObject({ ok: false, error: "not_found" });
  });
});

describe("hours and closures", () => {
  it("replaces the week and rejects overlaps", async () => {
    const week = [1, 2, 3, 4, 5].map((d) => ({ weekday: d, opens: "11:00", closes: "15:00" })).concat([{ weekday: 5, opens: "18:00", closes: "22:00" }]);
    expect(await rpc(owner, `set_weekly_hours($1, $2)`, [biz, JSON.stringify(week)])).toEqual({ ok: true });
    expect((await t.admin(`select 1 from chef_availability where business_id = $1`, [biz])).length).toBe(6);
    const overlap = [{ weekday: 1, opens: "10:00", closes: "14:00" }, { weekday: 1, opens: "13:00", closes: "16:00" }];
    expect(await rpc(owner, `set_weekly_hours($1, $2)`, [biz, JSON.stringify(overlap)])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `set_weekly_hours($1, $2)`, [biz, JSON.stringify([{ weekday: 1, opens: "16:00", closes: "10:00" }])])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(stranger, `set_weekly_hours($1, '[]')`, [biz])).toMatchObject({ ok: false, error: "not_found" });
  });

  it("adds a private-reason closure and removes it", async () => {
    const [{ d1, d2 }] = await t.admin<{ d1: string; d2: string }>(`select (current_date + 3)::text d1, (current_date + 5)::text d2`);
    expect(await rpc(owner, `add_closure($1, $2, $3, 'Family wedding')`, [biz, d1, d2])).toEqual({ ok: true });
    expect(await rpc(owner, `add_closure($1, $2, $3)`, [biz, d2, d1])).toMatchObject({ ok: false, error: "invalid" });
    const [{ s }] = await t.as<{ s: { closures: { id: string; reason: string }[] } }>(U(owner), `select kitchen_settings($1) s`, [biz]);
    const closure = s.closures.find((c) => c.reason === "Family wedding");
    expect(closure).toBeTruthy();
    expect(await rpc(stranger, `remove_closure($1)`, [closure!.id])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `remove_closure($1)`, [closure!.id])).toEqual({ ok: true });
  });
});

describe("submit_kitchen_for_review", () => {
  it("moves a draft kitchen with hours to pending review, once", async () => {
    const chef = await t.createUser("newchef@example.test");
    const [{ id }] = await t.admin<{ id: string }>(`insert into businesses (kind, owner_id, slug, name) values ('home_chef', $1, 'new-chef-kitchen', 'New Chef') returning id`, [chef]);
    await t.admin(`insert into chef_businesses (business_id) values ($1)`, [id]);
    await t.admin(`insert into business_members (business_id, user_id, member_role) values ($1, $2, 'owner')`, [id, chef]);
    expect(await rpc(chef, `submit_kitchen_for_review($1)`, [id])).toMatchObject({ ok: false, error: "hours_required" });
    await t.admin(`insert into chef_availability (business_id, weekday, opens_at, closes_at) values ($1, 1, '10:00', '18:00')`, [id]);
    expect(await rpc(chef, `submit_kitchen_for_review($1)`, [id])).toEqual({ ok: true });
    expect(await rpc(chef, `submit_kitchen_for_review($1)`, [id])).toMatchObject({ ok: false, error: "invalid_transition" });
  });
});
