import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KITCHENS } from "../../supabase/seed/marketplace.fixture.mjs";
import { SAMPLE_CHEFS } from "@/content/home";

/**
 * Project content policy (owner decision, 2026-12-02): NO beef items anywhere in
 * the project — seed data, sample content, UI copy or translations.
 * Matches English and Bengali terms. Extend BANNED when the policy grows.
 */
// JS `\b` only understands ASCII letters, so Bengali terms use explicit
// Bengali-letter boundaries (BN = any Bengali code point). Without them, "নলা"
// matched inside "অনলাইন" (online) and "বিফ" inside "বিফল" (unsuccessful).
const BN = "\\u0980-\\u09FF";
const BANNED = [
  /\bbeef\b/i, /\bbeefs?\b/i, /\bveal\b/i, /\bbrisket\b/i, /\bsteak\b/i, /\bcow\b/i, /\bbovine\b/i,
  /\boxtail\b/i, /bone[- ]marrow/i, /\bnihari\b/i,
  new RegExp(`(?<![${BN}])গরু`), // গরু, গরুর, গরুকে …
  new RegExp(`(?<![${BN}])গোমাংস`),
  new RegExp(`(?<![${BN}])বিফ(?!ল)`), // বিফ, বিফের — but not বিফল
  new RegExp(`(?<![${BN}])নলা(?:র)?(?![${BN}])`), // নলা / নলার (bone marrow) as a word
];
const hits = (text: string) => BANNED.filter((re) => re.test(text)).map(String);

function filesUnder(dir: string, exts: string[]): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return filesUnder(p, exts);
    return exts.some((e) => p.endsWith(e)) ? [p] : [];
  });
}

describe("content policy matcher", () => {
  it.each(["Beef bhuna", "গরুর মাংস ভুনা", "বিফ সুইয়া", "বিফের কাবাব", "নলার ঝোল", "নলা আর ডাল", "veal", "bone marrow soup"])(
    "flags %s",
    (s) => expect(hits(s).length).toBeGreaterThan(0),
  );
  it.each(["অনলাইন অর্ডার", "চেষ্টা বিফল হয়েছে", "Beefeater-free text? no: 'beefy' is fine", "cowpea curry", "jalna"])(
    "does not flag %s",
    (s) => expect(hits(s)).toEqual([]),
  );
});

describe("content policy: no beef items", () => {
  it("seed fixture dishes and variants contain no beef", () => {
    for (const k of KITCHENS) {
      expect(hits(`${k.name} ${k.tagline} ${k.description}`), k.slug).toEqual([]);
      for (const it of k.items) {
        const text = [it.slug, it.name, it.name_bn, it.description, it.description_bn, ...it.variants.map((v) => v[0])].join(" ");
        expect(hits(text), it.slug).toEqual([]);
      }
    }
  });

  it("homepage sample content contains no beef", () => {
    for (const c of SAMPLE_CHEFS) expect(hits(`${c.name} ${c.nameBn} ${c.specialty} ${c.specialtyBn}`), c.id).toEqual([]);
  });

  it("UI copy, translations and app source contain no beef terms", () => {
    const root = path.resolve(__dirname, "../..");
    const files = [
      ...filesUnder(path.join(root, "messages"), [".json"]),
      ...filesUnder(path.join(root, "src"), [".ts", ".tsx"]),
      ...filesUnder(path.join(root, "supabase"), [".sql", ".mjs"]),
    ];
    const offenders = files.flatMap((f) => {
      const found = hits(readFileSync(f, "utf8"));
      return found.length ? [`${path.relative(root, f)}: ${found.join(", ")}`] : [];
    });
    expect(offenders).toEqual([]);
  });
});
