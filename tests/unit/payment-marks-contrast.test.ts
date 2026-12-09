import { describe, expect, it } from "vitest";

/** White text on the bKash / Nagad badge colours must meet WCAG 2.2 AA (4.5:1) — rule 8. */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("payment mark colours", () => {
  it.each([["#E2136E", "bKash"], ["#DA1F26", "Nagad"]])("white on %s (%s) passes AA", (bg) => {
    expect(contrast("#FFFFFF", bg)).toBeGreaterThanOrEqual(4.5);
  });
});
