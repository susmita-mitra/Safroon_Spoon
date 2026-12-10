import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Real --primary / --foreground tokens (oklch in :root) converted to relative luminance. */
function tokenLum(name: string) {
  const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
  const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
  const m = root.match(new RegExp(`--${name}:\\s*oklch\\(([^)]+)\\)`));
  if (!m) throw new Error(`token ${name} not found`);
  const [L, C, H] = m[1].trim().split(/\s+/).map(parseFloat);
  const hr = (H * Math.PI) / 180, a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const [r, g, bl] = [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s].map((v) => Math.min(1, Math.max(0, v)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

/** "Rich & warm" landing colours (globals.css @theme) — WCAG 2.2 AA (rule 8). */
function lum(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const NIGHT = "#0d2419";
const NIGHT2 = "#143826";

describe("warm palette contrast", () => {
  it.each([
    ["cream on night", "#fdf6e8", NIGHT, 4.5],
    ["cream on night-2", "#fdf6e8", NIGHT2, 4.5],
    ["cream-muted on night", "#e6d9bf", NIGHT, 4.5],
    ["cream-muted on night-2", "#e6d9bf", NIGHT2, 4.5],
    ["saffron on night", "#f5b23d", NIGHT, 4.5],
    ["night on saffron (button)", NIGHT, "#f5b23d", 4.5],
    ["gradient start on night (large text)", "#f7c548", NIGHT, 3],
    ["gradient end on night (large text)", "#e4572e", NIGHT, 3],
    // Emerald & Gold luxe (2026-12-10)
    ["cream on ink", "#fdf6e8", "#0b1410", 4.5],
    ["cream-muted on ink", "#e6d9bf", "#0b1410", 4.5],
    ["gold on ink", "#c9a45c", "#0b1410", 4.5],
    ["gold on night", "#c9a45c", NIGHT, 4.5],
    ["gold-soft on ink", "#e5cf9f", "#0b1410", 4.5],
    ["gold foil darkest stop on ink (large text)", "#b88f45", "#0b1410", 3],
  ])("%s ≥ %s", (_name, fg, bg, min) => {
    expect(ratio(fg as string, bg as string)).toBeGreaterThanOrEqual(min as number);
  });

  it.each(["primary", "foreground", "muted-foreground"])("%s token on turmeric passes AA", (token) => {
    const t = tokenLum(token);
    const bg = lum("#f9e2ad");
    const [hi, lo] = [t, bg].sort((x, y) => y - x);
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});
