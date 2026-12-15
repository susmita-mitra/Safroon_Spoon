import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0026: MCP personal access tokens + the read-only mcp_call entry point. */
let t: TestDb;
let owner: string;
let otherOwner: string;
let biz: string;
let otherBiz: string;
const U = (id: string) => ({ kind: "user" as const, id });
const ANON = { kind: "anon" as const };
type Res = { ok: boolean; error?: string; id?: string; data?: unknown };
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const asUser = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const call = async (token: string, tool: string, args: Record<string, unknown> = {}) =>
  (await t.as<{ r: Res }>(ANON, `select mcp_call($1, $2, $3::jsonb) as r`, [hash(token), tool, JSON.stringify(args)]))[0].r;

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  otherBiz = businessIds["mama-ades-pot"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [otherBiz]);
  expect(await asUser(owner, `create_mcp_token('Laptop', $1, 'abcd')`, [hash("tok-owner")])).toMatchObject({ ok: true });
}, 120_000);

describe("mcp tokens", () => {
  it("stores only the hash, is readable by its owner only, and caps active tokens at 5", async () => {
    const rows = await t.as<{ token_hash: string }>(U(owner), `select token_hash from mcp_tokens`);
    expect(rows).toEqual([{ token_hash: hash("tok-owner") }]);
    expect(await t.as(U(otherOwner), `select 1 from mcp_tokens`)).toHaveLength(0);
    for (let i = 0; i < 4; i++) expect((await asUser(otherOwner, `create_mcp_token('t', $1, 'wxyz')`, [hash(`o${i}`)])).ok).toBe(true);
    expect(await asUser(otherOwner, `create_mcp_token('t', $1, 'wxyz')`, [hash("o4")])).toMatchObject({ ok: true });
    expect(await asUser(otherOwner, `create_mcp_token('t', $1, 'wxyz')`, [hash("o5")])).toEqual({ ok: false, error: "limit" });
    expect(await asUser(owner, `create_mcp_token('x', 'not-a-hash', 'abcd')`)).toEqual({ ok: false, error: "invalid" });
  });
});

describe("mcp_call", () => {
  it("rejects unknown and revoked tokens", async () => {
    expect(await call("nope", "list_my_kitchens")).toEqual({ ok: false, error: "unauthorized" });
    await asUser(owner, `create_mcp_token('Temp', $1, 'temp')`, [hash("tok-temp")]);
    const [{ id }] = await t.admin<{ id: string }>(`select id from mcp_tokens where token_hash = $1`, [hash("tok-temp")]);
    expect(await asUser(otherOwner, `revoke_mcp_token($1)`, [id])).toEqual({ ok: false, error: "not_found" });
    expect(await asUser(owner, `revoke_mcp_token($1)`, [id])).toEqual({ ok: true });
    expect(await call("tok-temp", "list_my_kitchens")).toEqual({ ok: false, error: "unauthorized" });
  });

  it("answers read-only tools for the token's own kitchens only and logs each call", async () => {
    const kitchens = await call("tok-owner", "list_my_kitchens");
    expect(kitchens.ok).toBe(true);
    expect((kitchens.data as { business_id: string }[]).map((k) => k.business_id)).toEqual([biz]);
    expect(await call("tok-owner", "list_kitchen_menu", { business_id: biz })).toMatchObject({ ok: true });
    expect(await call("tok-owner", "list_kitchen_orders", { business_id: biz, limit: 5 })).toMatchObject({ ok: true });
    expect(await call("tok-owner", "list_kitchen_menu", { business_id: otherBiz })).toEqual({ ok: false, error: "forbidden" });
    expect(await call("tok-owner", "list_kitchen_menu", { business_id: "not-a-uuid" })).toEqual({ ok: false, error: "forbidden" });
    expect(await call("tok-owner", "delete_everything")).toEqual({ ok: false, error: "unknown_tool" });
    expect(await call("tok-owner", "list_my_orders", { limit: "abc" })).toEqual({ ok: false, error: "invalid" });
    const log = await t.as<{ tool: string; ok: boolean }>(U(owner), `select c.tool, c.ok from mcp_calls c join mcp_tokens tk on tk.id = c.token_id where tk.token_hash = $1 order by c.id`, [hash("tok-owner")]);
    expect(log.map((l) => `${l.tool}:${l.ok}`)).toEqual([
      "list_my_kitchens:true", "list_kitchen_menu:true", "list_kitchen_orders:true",
      "list_kitchen_menu:false", "list_kitchen_menu:false", "delete_everything:false",
    ]);
    expect(await t.as(U(otherOwner), `select 1 from mcp_calls`)).toHaveLength(0);
  });

  it("rate-limits at 30 calls a minute per token", async () => {
    await asUser(owner, `create_mcp_token('Burst', $1, 'brst')`, [hash("tok-burst")]);
    for (let i = 0; i < 30; i++) expect((await call("tok-burst", "list_my_kitchens")).ok).toBe(true);
    expect(await call("tok-burst", "list_my_kitchens")).toEqual({ ok: false, error: "rate_limited" });
  });
});
