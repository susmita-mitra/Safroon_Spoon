/**
 * Money primitives. Amounts are INTEGER MINOR UNITS (e.g. poisha, cents) paired
 * with an explicit ISO-4217 code — never floats, never currency-less numbers.
 * DB mirror: `amount_minor bigint` + `currency char(3)` columns.
 * Cross-currency arithmetic throws: conversion needs a dated rate source (not built in).
 */

export type CurrencyCode = string & { readonly __brand: "CurrencyCode" };

export interface Money {
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
}

export class CurrencyMismatchError extends Error {
  constructor(a: string, b: string) {
    super(`Cannot combine ${a} with ${b} without a dated conversion rate.`);
    this.name = "CurrencyMismatchError";
  }
}

export function toCurrencyCode(code: string): CurrencyCode {
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(upper)) throw new RangeError(`Invalid ISO-4217 code: ${code}`);
  // Throws RangeError for codes Intl does not know.
  new Intl.NumberFormat("en", { style: "currency", currency: upper });
  return upper as CurrencyCode;
}

export function minorUnitDigits(currency: CurrencyCode): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;
}

export function money(amountMinor: number, currency: string): Money {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`amountMinor must be a safe integer, got ${amountMinor}`);
  }
  return { amountMinor, currency: toCurrencyCode(currency) };
}

/** Parse a major-unit decimal string ("125.50") without float rounding errors. */
export function fromMajor(major: string | number, currency: string): Money {
  const code = toCurrencyCode(currency);
  const digits = minorUnitDigits(code);
  const str = typeof major === "number" ? major.toFixed(digits) : major.trim();
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(str);
  if (!m) throw new RangeError(`Invalid amount: ${major}`);
  const [, sign, int, frac = ""] = m;
  if (frac.length > digits) throw new RangeError(`${code} allows ${digits} decimal places`);
  const minor = Number(int) * 10 ** digits + Number(frac.padEnd(digits, "0") || "0");
  return money(sign ? -minor : minor, code);
}

function assertSame(a: Money, b: Money) {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
}

export function add(a: Money, b: Money): Money {
  assertSame(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSame(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

/** Multiply by a quantity/ratio, rounding half away from zero to the minor unit. */
export function multiply(a: Money, factor: number): Money {
  const raw = a.amountMinor * factor;
  return money(Math.sign(raw) * Math.round(Math.abs(raw)), a.currency);
}

export function sum(items: readonly Money[], currency: string): Money {
  return items.reduce((acc, m) => add(acc, m), money(0, currency));
}

export function formatMoney(m: Money, locale = "en"): string {
  const digits = minorUnitDigits(m.currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: m.currency,
    currencyDisplay: "narrowSymbol", // "৳1,250.50" rather than "BDT 1,250.50"
  }).format(m.amountMinor / 10 ** digits);
}
