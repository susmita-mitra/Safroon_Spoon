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
const NIGHT = "#1c1033";
const NIGHT2 = "#2b1850";

describe("warm palette contrast", () => {
  it.each([
    ["cream on night", "#faf7ff", NIGHT, 4.5],
    ["cream on night-2", "#faf7ff", NIGHT2, 4.5],
    ["cream-muted on night", "#d9cff0", NIGHT, 4.5],
    ["cream-muted on night-2", "#d9cff0", NIGHT2, 4.5],
    ["saffron on night", "#c4a8ff", NIGHT, 4.5],
    ["night on saffron (button)", NIGHT, "#c4a8ff", 4.5],
    ["gradient start on night (large text)", "#c4a8ff", NIGHT, 3],
    ["gradient end on night (large text)", "#e879f9", NIGHT, 3],
    // Hero gradient headline stops on the lavender hero end (large text)
    ["hero grad #faf7ff on night-2", "#faf7ff", NIGHT2, 4.5],
    ["hero grad #c4a8ff on night-2", "#c4a8ff", NIGHT2, 4.5],
    ["hero grad #f0abfc on night-2", "#f0abfc", NIGHT2, 4.5],
    ["hero grad #ddd0fa on night-2", "#ddd0fa", NIGHT2, 4.5],
    ["hero grad #fdba74 on night-2", "#fdba74", NIGHT2, 4.5],
    ["hero grad #a5b4fc on night-2", "#a5b4fc", NIGHT2, 4.5],
    // Emerald & Gold luxe (2026-12-10)
    ["cream on ink", "#faf7ff", "#120a20", 4.5],
    ["cream-muted on ink", "#d9cff0", "#120a20", 4.5],
    ["gold on ink", "#b49be6", "#120a20", 4.5],
    ["gold on night", "#b49be6", NIGHT, 4.5],
    ["gold-soft on ink", "#ddd0fa", "#120a20", 4.5],
    ["gold foil darkest stop on ink (large text)", "#9f86dc", "#120a20", 3],
  ])("%s ≥ %s", (_name, fg, bg, min) => {
    expect(ratio(fg as string, bg as string)).toBeGreaterThanOrEqual(min as number);
  });

  it.each(["primary", "foreground", "muted-foreground"])("%s token on turmeric passes AA", (token) => {
    const t = tokenLum(token);
    const bg = lum("#ebe3ff");
    const [hi, lo] = [t, bg].sort((x, y) => y - x);
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});
