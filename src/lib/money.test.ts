import { describe, expect, it } from "vitest";
import {
  CurrencyMismatchError,
  add,
  formatMoney,
  fromMajor,
  minorUnitDigits,
  money,
  multiply,
  subtract,
  sum,
  toCurrencyCode,
} from "./money";

describe("money", () => {
  it("parses major units without float error", () => {
    expect(fromMajor("0.10", "BDT").amountMinor).toBe(10);
    expect(fromMajor("125.5", "BDT").amountMinor).toBe(12550);
    expect(fromMajor(0.1 + 0.2, "USD").amountMinor).toBe(30);
    expect(fromMajor("-3.25", "GBP").amountMinor).toBe(-325);
  });

  it("respects currencies with zero minor digits", () => {
    expect(minorUnitDigits(toCurrencyCode("JPY"))).toBe(0);
    expect(fromMajor("1500", "JPY").amountMinor).toBe(1500);
    expect(() => fromMajor("1.5", "JPY")).toThrow(RangeError);
  });

  it("rejects invalid input", () => {
    expect(() => toCurrencyCode("TAKA")).toThrow(RangeError);
    expect(() => money(1.5, "BDT")).toThrow(RangeError);
    expect(() => fromMajor("12.345", "BDT")).toThrow(RangeError);
  });

  it("adds, subtracts and sums same-currency values", () => {
    const a = money(1000, "BDT");
    const b = money(250, "bdt");
    expect(add(a, b).amountMinor).toBe(1250);
    expect(subtract(a, b).amountMinor).toBe(750);
    expect(sum([a, b, b], "BDT").amountMinor).toBe(1500);
  });

  it("refuses to combine different currencies", () => {
    expect(() => add(money(100, "BDT"), money(100, "USD"))).toThrow(CurrencyMismatchError);
    expect(() => sum([money(1, "GBP")], "BDT")).toThrow(CurrencyMismatchError);
  });

  it("multiplies with half-away-from-zero rounding", () => {
    expect(multiply(money(333, "BDT"), 1.5).amountMinor).toBe(500); // 499.5 → 500
    expect(multiply(money(-333, "BDT"), 1.5).amountMinor).toBe(-500);
    expect(multiply(money(1999, "USD"), 3).amountMinor).toBe(5997);
  });

  it("formats per locale", () => {
    expect(formatMoney(money(129900, "GBP"), "en-GB")).toBe("£1,299.00");
    expect(formatMoney(money(125050, "BDT"), "en-GB")).toBe("৳1,250.50");
    expect(formatMoney(money(1500, "BDT"), "bn-BD")).toContain("১৫"); // Bengali digits
  });
});
