import { describe, expect, it } from "vitest";
import { contrastRatio, readableTextOn } from "./color";
import { COLLECTIONS } from "@/content/home";

describe("color contrast helpers", () => {
  it("computes WCAG ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("picks dark text on saffron and light text on forest", () => {
    expect(readableTextOn("#ebb353")).toBe("#0a2015");
    expect(readableTextOn("#26523c")).toBe("#fefcf7");
  });

  it("every cuisine avatar colour gets AA-compliant initials (≥ 4.5:1)", () => {
    for (const c of COLLECTIONS) {
      const bg = c.palette[0];
      expect(contrastRatio(readableTextOn(bg), bg), c.key).toBeGreaterThanOrEqual(4.5);
    }
  });
});
