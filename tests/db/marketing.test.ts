import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0025: Marketing Studio drafts — kitchen members only (RLS), nothing published. */
let t: TestDb;
let owner: string;
let otherOwner: string;
let customer: string;
let biz: string;
const U = (id: string) => ({ kind: "user" as const, id });

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  customer = await t.createUser("customer@example.test");
}, 120_000);

describe("marketing_drafts", () => {
  it("lets the kitchen owner create, edit and delete drafts; created_by defaults to the caller", async () => {
    const [row] = await t.as<{ id: string; created_by: string }>(U(owner),
      `insert into marketing_drafts (business_id, channel, language, body) values ($1, 'facebook', 'bn', 'আজকের চিকেন বিরিয়ানি!') returning id, created_by`, [biz]);
    expect(row.created_by).toBe(owner);
    expect(await t.as(U(owner), `update marketing_drafts set body = 'Edited' where id = $1 returning id`, [row.id])).toHaveLength(1);
    expect(await t.as(U(owner), `delete from marketing_drafts where id = $1 returning id`, [row.id])).toHaveLength(1);
  });

  it("hides drafts from other kitchens and customers, and blocks writing into another kitchen", async () => {
    const [{ id }] = await t.admin<{ id: string }>(`insert into marketing_drafts (business_id, channel, language, body) values ($1, 'other', 'en', 'Private draft') returning id`, [biz]);
    expect(await t.as(U(otherOwner), `select 1 from marketing_drafts where id = $1`, [id])).toHaveLength(0);
    expect(await t.as(U(customer), `select 1 from marketing_drafts where id = $1`, [id])).toHaveLength(0);
    expect(await t.as(U(otherOwner), `update marketing_drafts set body = 'x' where id = $1 returning id`, [id])).toHaveLength(0);
    await expect(t.as(U(customer), `insert into marketing_drafts (business_id, channel, language, body) values ($1, 'other', 'en', 'x')`, [biz])).rejects.toThrow();
  });

  it("rejects empty bodies and unknown channels", async () => {
    await expect(t.as(U(owner), `insert into marketing_drafts (business_id, channel, language, body) values ($1, 'facebook', 'en', '  ')`, [biz])).rejects.toThrow();
    await expect(t.as(U(owner), `insert into marketing_drafts (business_id, channel, language, body) values ($1, 'tiktok', 'en', 'x')`, [biz])).rejects.toThrow();
  });
});
