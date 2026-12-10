import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0016: catering — opt-in, packages, inquiries, itemised quotes, negotiation, acceptance, booking. */
let t: TestDb;
let owner: string;
let otherOwner: string;
let alice: string;
let bob: string;
let biz: string;
const anon = { kind: "anon" as const };
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; id?: string; version?: number; total_minor?: number; deposit_minor?: number };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const j = (v: unknown) => JSON.stringify(v);

/** A date `days` from today in the kitchen's zone (Asia/Dhaka for the fixture), as YYYY-MM-DD. */
async function inDays(days: number) {
  return (await t.admin<{ d: string }>(`select ((now() at time zone 'Asia/Dhaka')::date + $1::int)::text as d`, [days]))[0].d;
}
const profile = { accepts_catering: true, min_guests: 20, max_guests: 300, lead_days: 3, event_types: ["wedding", "corporate"] };
async function inquiry(who: string, over: Record<string, unknown> = {}) {
  return rpc(who, `submit_catering_inquiry($1, $2::jsonb)`, [biz, j({
    event_type: "wedding", event_date: await inDays(30), event_time: "19:00", venue: "Community hall", city: "Dhaka",
    guest_count: 120, budget_minor: 6000000, dietary: "No peanuts", service_style: "buffet", delivery_preference: "on_site", ...over,
  })]);
}
async function quote(inquiryId: string, over: Record<string, unknown> = {}) {
  return rpc(owner, `send_catering_quote($1, $2::jsonb)`, [inquiryId, j({
    items: [
      { kind: "per_person", label: "Chicken roast + polao set", unit_minor: 45000 },
      { kind: "fixed", label: "Serving staff (4)", unit_minor: 800000 },
      { kind: "extra", label: "Borhani (litre)", quantity: 20, unit_minor: 24000 },
    ],
    discount_minor: 100000, deposit_percent: 30, valid_until: await inDays(10), note: "Includes setup.", ...over,
  })]);
}

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  alice = await t.createUser("alice@example.test", { display_name: "Alice R." });
  bob = await t.createUser("bob@example.test", { display_name: "Bob" });
}, 120_000);

describe("opt-in profile", () => {
  it("is off by default: inquiries are refused until the kitchen opts in", async () => {
    expect(await inquiry(alice)).toMatchObject({ ok: false, error: "not_found" });
  });
  it("only members with permission may save it; values are validated", async () => {
    expect(await rpc(otherOwner, `save_catering_profile($1, $2::jsonb)`, [biz, j(profile)])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `save_catering_profile($1, $2::jsonb)`, [biz, j(profile)])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `save_catering_profile($1, $2::jsonb)`, [biz, j({ ...profile, min_guests: 500 })])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `save_catering_profile($1, $2::jsonb)`, [biz, j({ ...profile, event_types: ["rave"] })])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `save_catering_profile($1, $2::jsonb)`, [biz, j(profile)])).toMatchObject({ ok: true });
    const rows = await t.as<{ accepts_catering: boolean }>(anon, `select accepts_catering from catering_profiles where business_id = $1`, [biz]);
    expect(rows).toEqual([{ accepts_catering: true }]);
  });
  it("tables are read-only to the API", async () => {
    await expectDenied(t.as(U(owner), `update catering_profiles set max_guests = 9 where business_id = $1`, [biz]));
    await expectDenied(t.as(U(alice), `insert into catering_inquiries (business_id, customer_id, customer_name, event_type, event_date, city, guest_count, currency)
      values ($1, $2, 'x', 'wedding', now()::date + 30, 'Dhaka', 50, 'BDT')`, [biz, alice]));
  });
});

describe("packages", () => {
  let pkg: string;
  it("members create packages in the kitchen currency; unpublished ones are private", async () => {
    const r = await rpc(owner, `save_catering_package($1, null, $2::jsonb)`, [biz, j({
      name: "Biye Bari Feast", name_bn: "বিয়েবাড়ির ভোজ", description: "Polao, roast, rezala, firni.",
      items: ["Chinigura polao", "Chicken roast", "Mutton rezala", "Shahi firni"], price_per_person_minor: 55000, min_guests: 50, max_guests: 300,
    })]);
    expect(r).toMatchObject({ ok: true });
    pkg = r.id!;
    const [{ currency }] = await t.admin<{ currency: string }>(`select currency from catering_packages where id = $1`, [pkg]);
    expect(currency).toBe("BDT");
    expect(await t.as(anon, `select id from catering_packages where id = $1`, [pkg])).toHaveLength(0);
    expect(await rpc(owner, `set_catering_package_published($1, true)`, [pkg])).toMatchObject({ ok: true });
    expect(await t.as(anon, `select id from catering_packages where id = $1`, [pkg])).toHaveLength(1);
  });
  it("validation and tenancy", async () => {
    expect(await rpc(owner, `save_catering_package($1, null, $2::jsonb)`, [biz, j({ name: "X", price_per_person_minor: 100 })])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `save_catering_package($1, null, $2::jsonb)`, [biz, j({ name: "Bad", price_per_person_minor: "abc" })])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(otherOwner, `set_catering_package_published($1, false)`, [pkg])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(otherOwner, `delete_catering_package($1)`, [pkg])).toMatchObject({ ok: false, error: "not_found" });
  });
  it("an inquiry may pick a published package of the same kitchen only", async () => {
    const r = await inquiry(bob, { package_id: pkg });
    expect(r).toMatchObject({ ok: true });
    expect(await inquiry(bob, { package_id: "00000000-0000-4000-8000-000000000000" })).toMatchObject({ ok: false, error: "invalid" });
  });
});

describe("inquiry rules", () => {
  it("validates guests, lead time, horizon and the kitchen itself", async () => {
    expect(await inquiry(alice, { guest_count: 5 })).toMatchObject({ ok: false, error: "guests_out_of_range" });
    expect(await inquiry(alice, { event_date: await inDays(1) })).toMatchObject({ ok: false, error: "too_soon" });
    expect(await inquiry(alice, { event_date: await inDays(400) })).toMatchObject({ ok: false, error: "too_far" });
    expect(await inquiry(alice, { event_type: "rave" })).toMatchObject({ ok: false, error: "invalid" });
    expect(await inquiry(alice, { event_date: "not-a-date" })).toMatchObject({ ok: false, error: "invalid" });
    expect(await inquiry(owner)).toMatchObject({ ok: false, error: "own_kitchen" });
    expect((await t.as<{ r: Res }>(anon, `select submit_catering_inquiry($1, '{}'::jsonb) as r`, [biz]).catch(() => [{ r: { ok: false } }]))[0].r.ok).toBe(false);
  });
});

describe("full lifecycle", () => {
  let inq: string;
  let q1: string;
  let q2: string;
  it("customer submits; kitchen reviews; only the two parties can see it", async () => {
    const r = await inquiry(alice);
    expect(r).toMatchObject({ ok: true });
    inq = r.id!;
    const [{ customer_name, status }] = await t.admin<{ customer_name: string; status: string }>(`select customer_name, status from catering_inquiries where id = $1`, [inq]);
    // Display-name snapshot (the harness derives it from the e-mail's local part).
    expect({ customer_name, status }).toEqual({ customer_name: "alice", status: "inquiry" });
    expect(await t.as(U(bob), `select id from catering_inquiries where id = $1`, [inq])).toHaveLength(0);
    expect(await t.as(U(otherOwner), `select id from catering_inquiries where id = $1`, [inq])).toHaveLength(0);
    expect(await t.as(U(owner), `select id from catering_inquiries where id = $1`, [inq])).toHaveLength(1);
    expect(await rpc(otherOwner, `mark_catering_inquiry_reviewing($1)`, [inq])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `mark_catering_inquiry_reviewing($1)`, [inq])).toMatchObject({ ok: true });
  });

  it("quote totals are deterministic integer maths (per-person × guests, fixed, extras, discount, deposit %)", async () => {
    const r = await quote(inq);
    // 120 × 45 000 + 800 000 + 20 × 24 000 = 5 400 000 + 800 000 + 480 000 = 6 680 000; − 100 000 = 6 580 000
    expect(r).toMatchObject({ ok: true, version: 1, total_minor: 6580000, deposit_minor: 1974000 });
    q1 = r.id!;
    const items = await t.as<{ quantity: number; line_total_minor: string }>(U(alice), `select quantity, line_total_minor from catering_quote_items where quote_id = $1 order by sort_order`, [q1]);
    expect(items.map((i) => [i.quantity, Number(i.line_total_minor)])).toEqual([[120, 5400000], [1, 800000], [20, 480000]]);
    expect(await t.as(U(bob), `select id from catering_quote_items where quote_id = $1`, [q1])).toHaveLength(0);
  });

  it("rejects bad quotes: no lines, discount above subtotal, validity past the event, strangers", async () => {
    expect(await quote(inq, { items: [] })).toMatchObject({ ok: false, error: "invalid" });
    expect(await quote(inq, { discount_minor: 999999999 })).toMatchObject({ ok: false, error: "invalid_total" });
    expect(await quote(inq, { valid_until: await inDays(60) })).toMatchObject({ ok: false, error: "invalid" });
    expect(await quote(inq, { items: [{ kind: "per_person", label: "x", unit_minor: -5 }] })).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(alice, `send_catering_quote($1, '{}'::jsonb)`, [inq])).toMatchObject({ ok: false, error: "not_found" });
  });

  it("a customer reply opens negotiation; a revised quote supersedes the first", async () => {
    expect(await rpc(alice, `post_catering_message($1, 'Could you do 100 guests?')`, [inq])).toMatchObject({ ok: true });
    expect(await rpc(bob, `post_catering_message($1, 'hi')`, [inq])).toMatchObject({ ok: false, error: "not_found" });
    expect((await t.admin<{ status: string }>(`select status from catering_inquiries where id = $1`, [inq]))[0].status).toBe("negotiation");
    expect(await rpc(owner, `post_catering_message($1, 'Yes — revised quote sent.')`, [inq])).toMatchObject({ ok: true });
    const r = await quote(inq, { guest_count: 100, deposit_percent: 25 });
    // 100 × 45 000 + 800 000 + 480 000 − 100 000 = 5 680 000; 25 % = 1 420 000
    expect(r).toMatchObject({ ok: true, version: 2, total_minor: 5680000, deposit_minor: 1420000 });
    q2 = r.id!;
    const statuses = await t.admin<{ version: number; status: string }>(`select version, status from catering_quotes where inquiry_id = $1 order by version`, [inq]);
    expect(statuses).toEqual([{ version: 1, status: "superseded" }, { version: 2, status: "sent" }]);
  });

  it("only the customer accepts, only the live quote; a simulated deposit is recorded", async () => {
    expect(await rpc(alice, `accept_catering_quote($1, 'simulated_online')`, [q1])).toMatchObject({ ok: false, error: "bad_state" });
    expect(await rpc(owner, `accept_catering_quote($1, 'cash')`, [q2])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(alice, `accept_catering_quote($1, 'bitcoin')`, [q2])).toMatchObject({ ok: false, error: "invalid" });
    // Not a booking yet: confirmation before acceptance is refused.
    expect(await rpc(owner, `confirm_catering_booking($1)`, [inq])).toMatchObject({ ok: false, error: "bad_state" });
    expect(await rpc(alice, `accept_catering_quote($1, 'simulated_online')`, [q2])).toMatchObject({ ok: true });
    const pays = await t.as<{ amount_minor: string; is_simulated: boolean; method: string }>(U(alice), `select amount_minor, is_simulated, method from catering_payments where inquiry_id = $1`, [inq]);
    expect(pays.map((p) => [Number(p.amount_minor), p.is_simulated, p.method])).toEqual([[1420000, true, "simulated_online"]]);
    expect(await t.as(U(alice), `select id from catering_bookings where inquiry_id = $1`, [inq])).toHaveLength(0);
    expect(await rpc(alice, `cancel_catering_inquiry($1)`, [inq])).toMatchObject({ ok: false, error: "bad_state" });
  });

  it("kitchen confirms → booking snapshot; cash payments capped at the balance; progress to completed", async () => {
    expect(await rpc(otherOwner, `confirm_catering_booking($1)`, [inq])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(owner, `confirm_catering_booking($1)`, [inq])).toMatchObject({ ok: true });
    const [b] = await t.as<{ total_minor: string; guest_count: number }>(U(alice), `select total_minor, guest_count from catering_bookings where inquiry_id = $1`, [inq]);
    expect([Number(b.total_minor), b.guest_count]).toEqual([5680000, 100]);
    expect(await rpc(owner, `record_catering_payment($1, 'balance', 9999999)`, [inq])).toMatchObject({ ok: false, error: "exceeds_balance" });
    expect(await rpc(owner, `record_catering_payment($1, 'balance', 4260000)`, [inq])).toMatchObject({ ok: true });
    expect(await rpc(owner, `record_catering_payment($1, 'balance', 1)`, [inq])).toMatchObject({ ok: false, error: "exceeds_balance" });
    expect(await rpc(owner, `advance_catering_booking($1, 'completed')`, [inq])).toMatchObject({ ok: false, error: "bad_state" });
    expect(await rpc(owner, `advance_catering_booking($1, 'in_preparation')`, [inq])).toMatchObject({ ok: true });
    expect(await rpc(owner, `advance_catering_booking($1, 'completed')`, [inq])).toMatchObject({ ok: true });
    expect(await rpc(alice, `post_catering_message($1, 'Thanks!')`, [inq])).toMatchObject({ ok: false, error: "bad_state" });
  });

  it("writes an audit trail", async () => {
    const rows = await t.admin<{ action: string }>(`select distinct action from audit_logs where action like 'catering.%'`);
    const actions = rows.map((r) => r.action);
    for (const a of ["catering.profile_save", "catering.package_save", "catering.inquiry_submitted", "catering.quote_sent",
      "catering.quote_accepted", "catering.booking_confirmed", "catering.payment_recorded", "catering.booking_progress"]) {
      expect(actions).toContain(a);
    }
  });
});

describe("decline, cancel, expiry", () => {
  it("customer may cancel before acceptance; kitchen may decline; expired quotes cannot be accepted", async () => {
    const a = (await inquiry(alice, { guest_count: 40 })).id!;
    expect(await rpc(alice, `cancel_catering_inquiry($1)`, [a])).toMatchObject({ ok: true });
    expect(await quote(a)).toMatchObject({ ok: false, error: "bad_state" });

    const b = (await inquiry(alice, { guest_count: 60 })).id!;
    expect(await rpc(owner, `decline_catering_inquiry($1, 'Fully booked that week')`, [b])).toMatchObject({ ok: true });
    expect(await rpc(alice, `post_catering_message($1, 'Please?')`, [b])).toMatchObject({ ok: false, error: "bad_state" });

    const c = (await inquiry(alice, { guest_count: 80 })).id!;
    const q = (await quote(c)).id!;
    await t.admin(`update catering_quotes set valid_until = created_at::date - 1 where id = $1`, [q]);
    expect(await rpc(alice, `accept_catering_quote($1, 'cash')`, [q])).toMatchObject({ ok: false, error: "expired" });
  });
});
