import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0023: opt-in consent, user memory, kitchen knowledge (tenant-scoped FTS), chat retention. */
let t: TestDb;
let alice: string;
let bob: string;
let owner: string;
let otherOwner: string;
let biz: string;
let other: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; id?: string; conversation_id?: string };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  other = businessIds["mama-ades-pot"];
  alice = await t.createUser("alice@example.test");
  bob = await t.createUser("bob@example.test");
  owner = await t.createUser("owner@example.test");
  otherOwner = await t.createUser("other@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'home_chef'), ($2, 'home_chef')`, [owner, otherOwner]);
  await t.admin(`insert into business_members (business_id, user_id, member_role) values ($1, $2, 'owner'), ($3, $4, 'owner')`, [biz, owner, other, otherOwner]);
}, 120_000);

describe("consent + memory", () => {
  it("starts undecided, is private, and memory needs consent", async () => {
    expect(await t.as(U(alice), `select 1 from ai_consents`)).toHaveLength(0);
    expect(await rpc(alice, `add_ai_memory('I am vegetarian')`)).toEqual({ ok: false, error: "no_consent" });
    expect(await rpc(alice, `set_ai_consent(true, true)`)).toEqual({ ok: true });
    expect(await rpc(alice, `add_ai_memory('  I am vegetarian  ')`)).toEqual({ ok: true });
    const [c] = await t.as<{ use_gemini: boolean; use_memory: boolean }>(U(alice), `select use_gemini, use_memory from ai_consents`);
    expect(c).toEqual({ use_gemini: true, use_memory: true });
    expect(await t.as<{ content: string }>(U(alice), `select content from ai_memory_items`)).toEqual([{ content: "I am vegetarian" }]);
    expect(await t.as(U(bob), `select 1 from ai_memory_items where user_id = $1`, [alice])).toHaveLength(0);
    expect(await t.as(U(bob), `select 1 from ai_consents where user_id = $1`, [alice])).toHaveLength(0);
  });

  it("null keeps a setting; turning memory off deletes stored memory", async () => {
    expect(await rpc(alice, `set_ai_consent(null, false)`)).toEqual({ ok: true });
    const [c] = await t.as<{ use_gemini: boolean; use_memory: boolean }>(U(alice), `select use_gemini, use_memory from ai_consents`);
    expect(c).toEqual({ use_gemini: true, use_memory: false });
    expect(await t.admin(`select 1 from ai_memory_items where user_id = $1`, [alice])).toHaveLength(0);
  });

  it("caps memory at 20 items and validates length", async () => {
    await rpc(bob, `set_ai_consent(false, true)`);
    for (let i = 0; i < 20; i++) expect((await rpc(bob, `add_ai_memory($1)`, [`note ${i}`])).ok).toBe(true);
    expect(await rpc(bob, `add_ai_memory('one more')`)).toEqual({ ok: false, error: "limit" });
    expect(await rpc(bob, `add_ai_memory($1)`, ["x".repeat(201)])).toEqual({ ok: false, error: "invalid" });
    await expect(t.as(U(bob), `insert into ai_memory_items (user_id, content) values ($1, 'x')`, [bob])).rejects.toThrow();
  });
});

describe("business_knowledge", () => {
  let pub: string;
  let priv: string;
  it("only members with business.manage_own write, with validation", async () => {
    const r = await rpc(owner, `save_business_knowledge($1, null, 'delivery', 'Friday delivery', 'We deliver on Fridays after Jummah, within Dhanmondi only.', true)`, [biz]);
    expect(r.ok).toBe(true);
    pub = r.id!;
    priv = (await rpc(owner, `save_business_knowledge($1, null, 'policy', 'Supplier', 'Chicken comes from the Mohammadpur market.', false)`, [biz])).id!;
    expect(await rpc(alice, `save_business_knowledge($1, null, 'faq', 'x', 'y', true)`, [biz])).toEqual({ ok: false, error: "forbidden" });
    expect(await rpc(otherOwner, `save_business_knowledge($1, $2, 'faq', 'x', 'y', true)`, [other, pub])).toEqual({ ok: false, error: "not_found" });
    expect(await rpc(owner, `save_business_knowledge($1, null, 'nonsense', 'x', 'y', true)`, [biz])).toEqual({ ok: false, error: "invalid" });
    expect(await rpc(otherOwner, `delete_business_knowledge($1)`, [pub])).toEqual({ ok: false, error: "not_found" });
  });

  it("public entries of active kitchens are readable; private ones only by members", async () => {
    const asAlice = await t.as<{ id: string }>(U(alice), `select id from business_knowledge where business_id = $1`, [biz]);
    expect(asAlice.map((r) => r.id)).toEqual([pub]);
    const asOwner = await t.as<{ id: string }>(U(owner), `select id from business_knowledge where business_id = $1`, [biz]);
    expect(asOwner).toHaveLength(2);
    expect(await t.as(U(otherOwner), `select 1 from business_knowledge where id = $1`, [priv])).toHaveLength(0);
  });

  it("searches one kitchen with full text, by any shared word, Bengali included", async () => {
    const hits = await t.as<{ id: string }>(U(alice), `select id from search_business_knowledge($1, 'Do you deliver on Friday?')`, [biz]);
    expect(hits.map((h) => h.id)).toEqual([pub]);
    expect(await t.as(U(alice), `select 1 from search_business_knowledge($1, 'supplier chicken')`, [biz])).toHaveLength(0);
    expect(await t.as(U(owner), `select 1 from search_business_knowledge($1, 'supplier chicken')`, [biz])).toHaveLength(1);
    expect(await t.as(U(alice), `select 1 from search_business_knowledge($1, 'Friday')`, [other])).toHaveLength(0);
    await rpc(owner, `save_business_knowledge($1, null, 'faq', 'ঝাল', 'আমাদের সব তরকারি মাঝারি ঝাল, কম ঝাল চাইলে নোটে লিখুন।', true)`, [biz]);
    expect(await t.as(U(alice), `select 1 from search_business_knowledge($1, 'তরকারি কতটা ঝাল?')`, [biz])).toHaveLength(1);
  });

  it("caps a kitchen at 100 entries", async () => {
    await t.admin(`insert into business_knowledge (business_id, kind, title, body) select $1, 'faq', 'q' || g, 'a' from generate_series(1, 97) g`, [biz]);
    expect(await rpc(owner, `save_business_knowledge($1, null, 'faq', 'x', 'y', true)`, [biz])).toEqual({ ok: false, error: "limit" });
  });
});

describe("retention + run log", () => {
  it("deletes the caller's chats idle for 180 days, never others'", async () => {
    const run = JSON.stringify({ agent: "support", route: "rules", provider: "deterministic", status: "fallback", fallback_reason: "no_consent" });
    const ex = (who: string) => rpc(who, `ai_record_exchange(null, 'q', 'a', 'support', 'deterministic', '[]'::jsonb, $1::jsonb)`, [run]);
    const old = (await ex(alice)).conversation_id!;
    const bobs = (await ex(bob)).conversation_id!;
    await t.admin(`update ai_conversations set updated_at = now() - interval '181 days' where id in ($1, $2)`, [old, bobs]);
    expect((await ex(alice)).ok).toBe(true);
    expect(await t.admin(`select 1 from ai_conversations where id = $1`, [old])).toHaveLength(0);
    expect(await t.admin(`select 1 from ai_conversations where id = $1`, [bobs])).toHaveLength(1);
    const [r] = await t.admin<{ fallback_reason: string }>(`select fallback_reason from ai_agent_runs where user_id = $1 order by id desc limit 1`, [alice]);
    expect(r.fallback_reason).toBe("no_consent");
  });
});
