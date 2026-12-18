import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

/** Migration 0029: CMS image slots (content admins) + daily stats (report viewers). */
let t: TestDb;
let admin: string;
let customer: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; old_path?: string | null };
const PATH = "hero-main/0b3c1f8e-6a1d-4f3e-9a51-2d1f9c7e8a10.jpg";
const PATH2 = "hero-main/1c4d2a9f-7b2e-4a4f-8b62-3e2a8d6f9b21.webp";
const save = async (id: string, slot: string, path: string | null) =>
  (await t.as<{ r: Res }>(U(id), `select save_image_override($1, $2) as r`, [slot, path]))[0].r;

beforeAll(async () => {
  t = await createTestDb();
  admin = await t.createUser("admin@example.test");
  customer = await t.createUser("c@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'platform_admin')`, [admin]);
}, 120_000);

describe("image_overrides", () => {
  it("lets content admins point a slot at a file and returns the old path", async () => {
    expect(await save(customer, "hero-main", PATH)).toEqual({ ok: false, error: "forbidden" });
    expect(await save(admin, "hero-main", PATH)).toEqual({ ok: true, old_path: null });
    expect(await save(admin, "hero-main", PATH2)).toEqual({ ok: true, old_path: PATH });
    expect(await t.as({ kind: "anon" }, `select slot, path from image_overrides`)).toEqual([{ slot: "hero-main", path: PATH2 }]);
  });

  it("refuses bad slots, paths outside the slot's folder, and direct writes", async () => {
    expect(await save(admin, "Hero Main", PATH)).toEqual({ ok: false, error: "invalid" });
    expect(await save(admin, "story-cook", PATH)).toEqual({ ok: false, error: "invalid" });
    expect(await save(admin, "hero-main", "hero-main/../x.jpg")).toEqual({ ok: false, error: "invalid" });
    await expect(t.as(U(admin), `insert into image_overrides (slot, path) values ('a', 'a/0b3c1f8e-6a1d-4f3e-9a51-2d1f9c7e8a10.jpg')`)).rejects.toThrow();
  });

  it("resets to default with a null path and audits", async () => {
    expect(await save(admin, "hero-main", null)).toEqual({ ok: true, old_path: PATH2 });
    expect(await t.as({ kind: "anon" }, `select 1 from image_overrides`)).toHaveLength(0);
    const [{ n }] = await t.admin<{ n: number }>(`select count(*)::int n from audit_logs where action = 'content.image_saved'`);
    expect(n).toBe(4);
  });
});

describe("admin_daily_stats", () => {
  it("returns one row per day for admins and nothing for others", async () => {
    const rows = await t.as<{ day: string; new_users: number }>(U(admin), `select * from admin_daily_stats(7)`);
    expect(rows).toHaveLength(7);
    expect(rows.reduce((s, r) => s + r.new_users, 0)).toBeGreaterThanOrEqual(2);
    expect(await t.as(U(customer), `select * from admin_daily_stats(7)`)).toHaveLength(0);
    expect(await t.as(U(admin), `select * from admin_daily_stats(9999)`)).toHaveLength(366);
  });
});
