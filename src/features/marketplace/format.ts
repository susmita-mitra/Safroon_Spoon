import { formatMoney, money } from "@/lib/money";

/**
 * Display formatting for the marketplace. Pure functions of their inputs:
 * times are ALWAYS rendered in the kitchen's own time zone (never the
 * server's or the visitor's), using the UI locale's digits and names.
 */

export type AvailabilityStatus = "available_today" | "preorder" | "sold_out" | "closed" | "unavailable";

export interface Availability {
  status: AvailabilityStatus;
  earliest?: string;
  low_stock?: boolean;
}

const KNOWN: readonly AvailabilityStatus[] = ["available_today", "preorder", "sold_out", "closed", "unavailable"];

/** Narrow untrusted RPC JSON to a known availability shape. */
export function toAvailability(v: unknown): Availability {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const status = KNOWN.includes(o.status as AvailabilityStatus) ? (o.status as AvailabilityStatus) : "unavailable";
  return {
    status,
    earliest: typeof o.earliest === "string" ? o.earliest : undefined,
    low_stock: o.low_stock === true,
  };
}

export const isOrderable = (a: Availability) => a.status === "available_today" || a.status === "preorder";

export function formatPrice(minor: number | string, currency: string, intlLocale: string) {
  return formatMoney(money(Number(minor), currency.trim()), intlLocale);
}

/** e.g. "Thu 3 Dec, 12:00" in the kitchen's zone. */
export function formatSlot(iso: string, timeZone: string, intlLocale: string) {
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

/** ISO weekday (1 = Monday … 7 = Sunday) → localised name. */
export function weekdayName(isoWeekday: number, intlLocale: string, style: "long" | "short" = "long") {
  // 2026-12-07 is a Monday; add (isoWeekday - 1) days, format in UTC.
  const d = new Date(Date.UTC(2026, 11, 6 + isoWeekday));
  return new Intl.DateTimeFormat(intlLocale, { weekday: style, timeZone: "UTC" }).format(d);
}

/** "11:00" / "11:00:00" → localised 24h time (Bengali digits in bn-BD). */
export function formatClock(hhmm: string, intlLocale: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Intl.DateTimeFormat(intlLocale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(
    new Date(Date.UTC(2026, 0, 1, h, m)),
  );
}

/** Minutes → "45 min" / "2 hr" / "1 hr 30 min" with localised numerals and units. */
export function formatDuration(minutes: number, intlLocale: string) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const unit = (n: number, u: "hour" | "minute") =>
    new Intl.NumberFormat(intlLocale, { style: "unit", unit: u, unitDisplay: "short" }).format(n);
  if (h === 0) return unit(m, "minute");
  return m === 0 ? unit(h, "hour") : `${unit(h, "hour")} ${unit(m, "minute")}`;
}

export interface HoursRow {
  weekday: number;
  opens_at: string;
  closes_at: string;
}

/** Group raw hours rows into Monday→Sunday lines; days without rows are closed. */
export function weeklySchedule(rows: HoursRow[]) {
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    windows: rows
      .filter((r) => r.weekday === weekday)
      .sort((a, b) => a.opens_at.localeCompare(b.opens_at))
      .map((r) => ({ opens: r.opens_at.slice(0, 5), closes: r.closes_at.slice(0, 5) })),
  }));
}

/** Pick the locale's text with English fallback. */
export const localized = (locale: string, en: string, bn?: string | null) => (locale === "bn" && bn ? bn : en);

/** ISO weekday (1 = Mon … 7 = Sun) of `at` in the given time zone. */
export function isoWeekdayIn(timeZone: string, at: Date = new Date()) {
  const short = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(at);
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(short) + 1;
}
