import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

/** Migration 0028: CMS text overrides — public read, content admins write (audited). */
let t: TestDb;
let admin: string;
let superAdmin: string;
let customer: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string };
const save = async (id: string, key: string, en: string | null, bn: string | null) =>
  (await t.as<{ r: Res }>(U(id), `select save_content_override($1, $2, $3) as r`, [key, en, bn]))[0].r;

beforeAll(async () => {
  t = await createTestDb();
  admin = await t.createUser("admin@example.test");
  superAdmin = await t.createUser("root@example.test");
  customer = await t.createUser("c@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'platform_admin'), ($2, 'super_admin')`, [admin, superAdmin]);
}, 120_000);

describe("content_overrides", () => {
  it("lets platform and super admins save; refuses others and audits the denial", async () => {
    expect(await save(customer, "info.pricing.title", "Hacked", null)).toEqual({ ok: false, error: "forbidden" });
    expect(await save(admin, "info.pricing.title", "Fair and simple", null)).toEqual({ ok: true });
    expect(await save(superAdmin, "info.pricing.intro", null, "নতুন লেখা")).toEqual({ ok: true });
    expect(await save(admin, "not a key", "x", null)).toEqual({ ok: false, error: "invalid" });
    const [{ n }] = await t.admin<{ n: number }>(`select count(*)::int n from audit_logs where action = 'content.saved' and outcome = 'denied'`);
    expect(n).toBe(1);
  });

  it("is publicly readable, not writable directly, and empty values reset to default", async () => {
    expect(await t.as({ kind: "anon" }, `select key, en from content_overrides where key = 'info.pricing.title'`)).toEqual([{ key: "info.pricing.title", en: "Fair and simple" }]);
    await expect(t.as(U(admin), `insert into content_overrides (key, en) values ('a.b', 'x')`)).rejects.toThrow();
    expect(await save(admin, "info.pricing.title", "", null)).toEqual({ ok: true });
    expect(await t.as({ kind: "anon" }, `select 1 from content_overrides where key = 'info.pricing.title'`)).toHaveLength(0);
  });
});
