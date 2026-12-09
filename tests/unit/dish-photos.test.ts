import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KITCHENS } from "../../supabase/seed/marketplace.fixture.mjs";
import { DISH_PHOTOS, samplePhotoFor } from "@/content/dish-photos";

/** Stock photos: only for real sample-dish slugs, self-hosted, credited to a free-licence source. */
const sampleSlugs = new Set(
  (KITCHENS as { items?: { slug: string }[]; dishes?: { slug: string }[] }[]).flatMap((k) => (k.items ?? k.dishes ?? []).map((d) => d.slug)),
);

describe("dish photos", () => {
  it.each(Object.entries(DISH_PHOTOS))("%s is a credited, self-hosted free-licence photo", (slug, p) => {
    expect(sampleSlugs.has(slug)).toBe(true);
    expect(p.src).toBe(`/images/dishes/${slug}.jpg`);
    expect(existsSync(path.join(process.cwd(), "public", p.src))).toBe(true);
    const host = p.source === "Unsplash" ? "https://unsplash.com/" : "https://www.pexels.com/";
    expect(p.photoUrl.startsWith(host)).toBe(true);
    expect(p.photographerUrl.startsWith(host)).toBe(true);
    expect(p.photographer.trim().length).toBeGreaterThan(0);
  });

  it("is never used for a non-sample kitchen", () => {
    const slug = Object.keys(DISH_PHOTOS)[0];
    expect(samplePhotoFor(slug, true)).not.toBeNull();
    expect(samplePhotoFor(slug, false)).toBeNull();
  });
});
