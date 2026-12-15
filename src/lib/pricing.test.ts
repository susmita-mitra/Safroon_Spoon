import { describe, expect, it } from "vitest";
import { MAX_COST_MINOR, MAX_MARGIN_BP, MAX_QUANTITY_MILLI, computePricing, marginAt, parsePercentBp, parseQuantityMilli, validatePricingInput, type PricingInput } from "./pricing";

const base: PricingInput = {
  ingredients: [
    { name: "Chicken", quantityMilli: 2000, unit: "kg", unitCostMinor: 32000 }, // 2 kg × ৳320
    { name: "Onion", quantityMilli: 750, unit: "kg", unitCostMinor: 8000 }, //   0.75 kg × ৳80
    { name: "Spices", quantityMilli: 1000, unit: "set", unitCostMinor: 4500 },
  ],
  preparationMinor: 3000,
  labourMinor: 20000,
  packagingMinor: 4000,
  deliveryMinor: 0,
  overheadMinor: 5000,
  servings: 8,
  marginBp: 3000,
};

describe("computePricing", () => {
  it("follows the documented formulas exactly (integer minor units)", () => {
    const r = computePricing(base);
    expect(r.lineCostsMinor).toEqual([64000, 6000, 4500]);
    expect(r.ingredientsMinor).toBe(74500);
    expect(r.totalCostMinor).toBe(74500 + 3000 + 20000 + 4000 + 0 + 5000); // 106 500
    expect(r.costPerPortionMinor).toBe(13313); // 106 500 / 8 = 13 312.5 → half-up
    expect(r.suggestedPriceMinor).toBe(19019); // 13 313 / 0.7 = 19 018.57 → 19 019
    expect(r.grossProfitMinor).toBe(5706);
    expect(r.grossMarginBp).toBe(3000); // 5 706 / 19 019 = 30.0015 % → 3000 bp
  });

  it("rounds fractional ingredient lines half-up", () => {
    const r = computePricing({ ...base, ingredients: [{ name: "Salt", quantityMilli: 5, unit: "g", unitCostMinor: 100 }] }); // 0.005 × 100 = 0.5
    expect(r.lineCostsMinor).toEqual([1]);
  });

  it("zero margin sells at cost; the largest valid input stays exact", () => {
    expect(computePricing({ ...base, marginBp: 0 }).suggestedPriceMinor).toBe(13313);
    const line = { name: "Bulk", quantityMilli: MAX_QUANTITY_MILLI, unit: "kg", unitCostMinor: MAX_COST_MINOR };
    const max = { ...base, ingredients: Array.from({ length: 50 }, () => line), servings: 1, marginBp: MAX_MARGIN_BP };
    expect(validatePricingInput(max)).toEqual([]);
    const r = computePricing(max);
    expect(r.ingredientsMinor).toBe(50 * 10_000_000_000_000);
    expect(Number.isSafeInteger(r.suggestedPriceMinor)).toBe(true);
    expect(validatePricingInput({ ...base, ingredients: [{ ...line, quantityMilli: MAX_QUANTITY_MILLI + 1 }] })).toContain("ingredient.0.quantity");
  });
});

describe("validatePricingInput", () => {
  it("accepts a sensible input and rejects bad ones", () => {
    expect(validatePricingInput(base)).toEqual([]);
    expect(validatePricingInput({ ...base, servings: 0 })).toContain("servings");
    expect(validatePricingInput({ ...base, marginBp: 9500 })).toContain("marginBp");
    expect(validatePricingInput({ ...base, labourMinor: -1 })).toContain("labourMinor");
    expect(validatePricingInput({ ...base, ingredients: [{ name: " ", quantityMilli: 1, unit: "kg", unitCostMinor: 1 }] })).toContain("ingredient.0.name");
  });
});

describe("helpers", () => {
  it("marginAt reports profit and margin at the current price, including losses", () => {
    expect(marginAt(20000, 13313)).toEqual({ profitMinor: 6687, marginBp: 3344 });
    expect(marginAt(10000, 13313)).toEqual({ profitMinor: -3313, marginBp: -3313 });
    expect(marginAt(0, 100).marginBp).toBeNull();
  });
  it("parses quantities and percentages without floats", () => {
    expect(parseQuantityMilli("1.25")).toBe(1250);
    expect(parseQuantityMilli("0.005")).toBe(5);
    expect(parseQuantityMilli("1.2345")).toBeNull();
    expect(parsePercentBp("30")).toBe(3000);
    expect(parsePercentBp("12.5")).toBe(1250);
    expect(parsePercentBp("95")).toBeNull();
  });
});
