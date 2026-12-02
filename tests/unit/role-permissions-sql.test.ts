import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROLES, ROLE_PERMISSIONS } from "@/lib/auth/roles";

/** The DB role_permissions seed must equal the app-layer matrix (no drift). */
describe("role_permissions SQL seed", () => {
  it("matches src/lib/auth/roles.ts exactly", () => {
    const sql = readFileSync(
      path.resolve(__dirname, "../../supabase/migrations/20261202000002_identity.sql"),
      "utf8",
    );
    const seed = sql.slice(sql.indexOf("insert into public.role_permissions"), sql.indexOf(";", sql.indexOf("insert into public.role_permissions")));
    const pairs = new Set(Array.from(seed.matchAll(/\('([a-z_]+)', '([a-z_.]+)'\)/g), (m) => `${m[1]}:${m[2]}`));
    const expected = new Set(ROLES.flatMap((r) => [...ROLE_PERMISSIONS[r]].map((p) => `${r}:${p}`)));
    expect([...pairs].sort()).toEqual([...expected].sort());
  });
});
