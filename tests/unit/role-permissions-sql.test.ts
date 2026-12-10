import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROLES, ROLE_PERMISSIONS } from "@/lib/auth/roles";

/** The DB role_permissions seed must equal the app-layer matrix (no drift). */
describe("role_permissions SQL seed", () => {
  it("matches src/lib/auth/roles.ts exactly (identity seed + later grants)", () => {
    const dir = path.resolve(__dirname, "../../supabase/migrations");
    const pairs = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      const sql = readFileSync(path.join(dir, file), "utf8");
      for (const m of sql.matchAll(/insert into public\.role_permissions[^;]*;/g)) {
        for (const p of m[0].matchAll(/\('([a-z_]+)', '([a-z_.]+)'\)/g)) pairs.add(`${p[1]}:${p[2]}`);
      }
    }
    const expected = new Set(ROLES.flatMap((r) => [...ROLE_PERMISSIONS[r]].map((p) => `${r}:${p}`)));
    expect([...pairs].sort()).toEqual([...expected].sort());
  });
});
