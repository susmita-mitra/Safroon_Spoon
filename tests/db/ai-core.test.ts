import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0022: private AI chats, run log without content, per-user + global daily quota. */
let t: TestDb;
let alice: string;
let bob: string;
let owner: string;
let admin: string;
let biz: string;
let other: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; used?: number; conversation_id?: string };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const run = (extra: Record<string, unknown> = {}) => JSON.stringify({ agent: "support", route: "rules", provider: "deterministic", status: "fallback", fallback_reason: "no_key", tools: ["recent_orders"], latency_ms: 12, ...extra });
const exchange = (id: string, conv: string | null, q = "Where is my order?", extra: Record<string, unknown> = {}) =>
  rpc(id, `ai_record_exchange($1, $2, 'It is being prepared.', 'support', 'deterministic', '[{"label":"Order KK-1","href":"/app/orders/KK-1"}]'::jsonb, $3::jsonb)`, [conv, q, run(extra)]);

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  other = businessIds["mama-ades-pot"];
  alice = await t.createUser("alice@example.test");
  bob = await t.createUser("bob@example.test");
  owner = await t.createUser("owner@example.test");
  admin = await t.createUser("admin@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'platform_admin')`, [admin]);
  await t.admin(`insert into business_members (business_id, user_id, member_role) values ($1, $2, 'owner')`, [biz, owner]);
}, 120_000);

describe("ai conversations", () => {
  it("records a question and answer in a new private chat, titled from the question", async () => {
    const r = await exchange(alice, null, "  Where   is my order?  ");
    expect(r.ok).toBe(true);
    const conv = r.conversation_id!;
    const [c] = await t.as<{ title: string }>(U(alice), `select title from ai_conversations where id = $1`, [conv]);
    expect(c.title).toBe("Where is my order?");
    const msgs = await t.as<{ role: string; agent: string | null; citations: unknown[] }>(U(alice), `select role, agent, citations from ai_messages where conversation_id = $1 order by id`, [conv]);
    expect(msgs.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(msgs[1].agent).toBe("support");
    expect(msgs[1].citations).toHaveLength(1);
    expect(await exchange(alice, conv, "And now?")).toMatchObject({ ok: true, conversation_id: conv });
  });

  it("is invisible to everyone else, including admins, and cannot be written into by them", async () => {
    const { conversation_id: conv } = await exchange(alice, null);
    for (const who of [bob, owner, admin]) {
      expect(await t.as(U(who), `select 1 from ai_conversations where id = $1`, [conv])).toHaveLength(0);
      expect(await t.as(U(who), `select 1 from ai_messages where conversation_id = $1`, [conv])).toHaveLength(0);
    }
    expect(await exchange(bob, conv!)).toEqual({ ok: false, error: "not_found" });
    expect(await t.as(U(bob), `delete from ai_conversations where id = $1 returning id`, [conv])).toHaveLength(0);
    expect(await t.as(U(alice), `delete from ai_conversations where id = $1 returning id`, [conv])).toHaveLength(1);
    expect(await t.admin(`select 1 from ai_messages where conversation_id = $1`, [conv])).toHaveLength(0);
  });

  it("rejects invalid exchanges and has no direct write path", async () => {
    expect(await rpc(alice, `ai_record_exchange(null, '', 'x', 'support', 'deterministic', '[]'::jsonb, $1::jsonb)`, [run()])).toMatchObject({ error: "invalid" });
    expect(await rpc(alice, `ai_record_exchange(null, 'q', 'x', 'support', 'deterministic', '[]'::jsonb, $1::jsonb)`, [run({ status: "denied" })])).toMatchObject({ error: "invalid" });
    await expect(t.as(U(alice), `insert into ai_messages (conversation_id, user_id, role, content) values (gen_random_uuid(), $1, 'user', 'x')`, [alice])).rejects.toThrow();
    await expect(t.as(U(alice), `insert into ai_agent_runs (user_id, route, provider, status) values ($1, 'rules', 'none', 'ok')`, [alice])).rejects.toThrow();
  });
});

describe("ai_agent_runs", () => {
  it("stores metadata only, keeps a kitchen only for its members, and is readable by the user and admins", async () => {
    await exchange(owner, null, "My menu?", { agent: "support", business_id: biz });
    await exchange(alice, null, "Sneaky", { business_id: other });
    const mine = await t.as<{ business_id: string | null; tools: string[] }>(U(owner), `select business_id, tools from ai_agent_runs where user_id = $1`, [owner]);
    expect(mine[0].business_id).toBe(biz);
    expect(mine[0].tools).toEqual(["recent_orders"]);
    const sneaky = await t.admin<{ business_id: string | null }>(`select business_id from ai_agent_runs where user_id = $1 order by id desc limit 1`, [alice]);
    expect(sneaky[0].business_id).toBeNull();
    expect(await t.as(U(bob), `select 1 from ai_agent_runs where user_id = $1`, [alice])).toHaveLength(0);
    expect((await t.as(U(admin), `select 1 from ai_agent_runs where user_id = $1`, [alice])).length).toBeGreaterThan(0);
    const cols = await t.admin<{ column_name: string }>(`select column_name from information_schema.columns where table_name = 'ai_agent_runs'`);
    expect(cols.map((c) => c.column_name)).not.toContain("content");
  });

  it("logs denied / quota runs without a chat", async () => {
    expect(await rpc(bob, `ai_log_run($1::jsonb)`, [run({ status: "quota", provider: "none" })])).toEqual({ ok: true });
    expect(await rpc(bob, `ai_log_run($1::jsonb)`, [run({ status: "ok" })])).toMatchObject({ error: "invalid" });
  });
});

describe("ai_take_quota", () => {
  it("enforces the per-user daily limit", async () => {
    const carol = await t.createUser("carol@example.test");
    expect(await rpc(carol, `ai_take_quota(2, 1000)`)).toMatchObject({ ok: true, used: 1 });
    expect(await rpc(carol, `ai_take_quota(2, 1000)`)).toMatchObject({ ok: true, used: 2 });
    expect(await rpc(carol, `ai_take_quota(2, 1000)`)).toMatchObject({ ok: false, error: "quota" });
    expect(await t.as(U(alice), `select 1 from ai_usage_counters where user_id = $1`, [carol])).toHaveLength(0);
    await expect(t.as(U(carol), `update ai_usage_counters set requests = 0 where user_id = $1`, [carol])).rejects.toThrow();
  });

  it("enforces the platform-wide daily cap", async () => {
    const dave = await t.createUser("dave@example.test");
    const [{ n }] = await t.admin<{ n: string }>(`select coalesce(sum(requests), 0) n from ai_usage_counters where day = (now() at time zone 'Asia/Dhaka')::date`);
    expect(await rpc(dave, `ai_take_quota(100, $1)`, [Number(n)])).toMatchObject({ ok: false, error: "quota_global" });
    expect(await rpc(dave, `ai_take_quota(100, $1)`, [Number(n) + 1])).toMatchObject({ ok: true });
  });
});
