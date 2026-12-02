import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KITCHENS } from "../../supabase/seed/marketplace.fixture.mjs";
import { minorUnitDigits, toCurrencyCode } from "@/lib/money";

/** The fixture must satisfy every DB constraint before it ever reaches Supabase. */
const migrations = ["20261203000006_catalog.sql"].map((f) =>
  readFileSync(path.resolve(__dirname, "../../supabase/migrations", f), "utf8"),
).join("\n");
const keysOf = (table: string) => {
  const block = migrations.slice(migrations.indexOf(`insert into public.${table}`));
  return new Set(Array.from(block.slice(0, block.indexOf(";")).matchAll(/\('([a-z0-9_-]+)',/g), (m) => m[1]));
};
const cuisines = keysOf("cuisines");
const allergens = keysOf("allergens");
const tags = keysOf("dietary_tags");
const settings = readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261202000003_governance.sql"), "utf8");

describe("synthetic marketplace fixture", () => {
  const items = KITCHENS.flatMap((k) => k.items.map((i) => ({ ...i, kitchen: k })));

  it("has ~30 dishes across 6 clearly-sample kitchens", () => {
    expect(KITCHENS).toHaveLength(6);
    expect(items.length).toBeGreaterThanOrEqual(25);
    for (const k of KITCHENS) expect(k.description).toMatch(/^Sample kitchen \(synthetic demo data\)\./);
  });

  it("uses globally unique, URL-safe slugs", () => {
    const slugs = [...KITCHENS.map((k) => k.slug), ...items.map((i) => i.slug)];
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("references only seeded cuisines, allergens and dietary tags", () => {
    for (const k of KITCHENS) for (const c of k.cuisines) expect(cuisines, c).toContain(c);
    for (const i of items) {
      expect(cuisines, i.slug).toContain(i.cuisine);
      for (const a of i.allergens) expect(allergens, `${i.slug}:${a}`).toContain(a);
      for (const t of i.tags) expect(tags, `${i.slug}:${t}`).toContain(t);
      expect(i.kitchen.categories, i.slug).toContain(i.category);
    }
  });

  it("prices are valid integer minor units with exactly one default variant", () => {
    for (const i of items) {
      expect(i.variants.filter((v) => v[2]).length, i.slug).toBe(1);
      for (const [, price] of i.variants) expect(Number.isSafeInteger(price) && price > 0, i.slug).toBe(true);
      expect(minorUnitDigits(toCurrencyCode(i.kitchen.currency))).toBe(2);
    }
  });

  it("countries are enabled in the regions catalogue with matching currency", () => {
    for (const k of KITCHENS) {
      expect(settings).toContain(`"${k.country}":{"currency":"${k.currency}","time_zone":"${k.timeZone}"}`);
    }
  });

  it("hours and preorder rules are well-formed", () => {
    for (const k of KITCHENS) {
      for (const [d, open, close] of k.hours) {
        expect(d >= 1 && d <= 7).toBe(true);
        expect(open < close).toBe(true);
      }
    }
    for (const i of items) {
      if (i.preorder?.cutoff) expect(i.preorder.cutoff).toMatch(/^\d{2}:\d{2}$/);
      expect(i.minQty ?? 1).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("featured dishes", () => {
  it("reference existing fixture dishes", async () => {
    const { FEATURED_DISHES, KITCHENS: K } = await import("../../supabase/seed/marketplace.fixture.mjs");
    const all = new Set(K.flatMap((k) => k.items.map((i) => i.slug)));
    for (const s of FEATURED_DISHES) expect(all, s).toContain(s);
  });
});
