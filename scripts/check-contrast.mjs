#!/usr/bin/env node
/**
 * Verifies WCAG 2.2 contrast for semantic token pairs in src/app/globals.css.
 * Usage: node scripts/check-contrast.mjs   (exit code 1 on any failure)
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");

function block(selector) {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Block ${selector} not found`);
  const end = css.indexOf("}", start);
  const vars = {};
  for (const m of css.slice(start, end).matchAll(/--([\w-]+):\s*oklch\(([^)]+)\)/g)) {
    const [l, c, h, alpha] = m[2].replace("/", " ").split(/\s+/).filter(Boolean);
    if (alpha) continue; // translucent tokens are not text/background pairs
    vars[m[1]] = [parseFloat(l), parseFloat(c), parseFloat(h)];
  }
  return vars;
}

function oklchToLinearSrgb([L, C, H]) {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr);
  const b = C * Math.sin(hr);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

const luminance = (c) => {
  const [r, g, b] = oklchToLinearSrgb(c);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [foreground, background, minimum ratio]  4.5 = AA body text, 3 = UI/large text
const PAIRS = [
  ["foreground", "background", 4.5],
  ["foreground", "card", 4.5],
  ["muted-foreground", "background", 4.5],
  ["muted-foreground", "muted", 4.5],
  ["muted-foreground", "card", 4.5],
  ["primary-foreground", "primary", 4.5],
  ["secondary-foreground", "secondary", 4.5],
  ["accent-foreground", "accent", 4.5],
  ["brand-foreground", "brand", 4.5],
  ["brand", "background", 3],
  ["highlight-foreground", "highlight", 4.5],
  ["surface-inverse-foreground", "surface-inverse", 4.5],
  ["success-foreground", "success", 4.5],
  ["warning-foreground", "warning", 4.5],
  ["info-foreground", "info", 4.5],
  ["destructive-foreground", "destructive", 4.5],
  ["destructive", "background", 4.5],
  ["destructive", "card", 4.5], // order errors and rejected badge (on a 10% tint of itself, close to card)
  ["success", "card", 4.5], // "Added to cart" confirmation
  ["success", "background", 4.5],
  ["ring", "background", 3],
  ["sidebar-foreground", "sidebar", 4.5],
  ["sidebar-primary-foreground", "sidebar-primary", 4.5],
];

let failures = 0;
for (const [name, sel] of [["light", ":root"], ["dark", ".dark"]]) {
  const v = block(sel);
  console.log(`\n${name.toUpperCase()}`);
  for (const [fg, bg, min] of PAIRS) {
    if (!v[fg] || !v[bg]) {
      console.log(`  ?    ${fg} on ${bg}: missing token`);
      failures++;
      continue;
    }
    const r = ratio(v[fg], v[bg]);
    const ok = r >= min;
    if (!ok) failures++;
    console.log(`  ${ok ? "PASS" : "FAIL"} ${r.toFixed(2).padStart(5)}:1 (≥${min}) ${fg} on ${bg}`);
  }
}
console.log(failures ? `\n${failures} contrast failure(s)` : "\nAll contrast pairs pass");
process.exit(failures ? 1 : 0);
