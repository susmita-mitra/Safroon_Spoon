import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Admin analytics reads (admin.reports.view is checked again in SQL: admin_daily_stats, 0029). */
export interface DailyStat {
  day: string;
  orders: number;
  completed: number;
  cancelled: number;
  newUsers: number;
}

export const ANALYTICS_RANGES = [7, 30, 90] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export function parseRange(v: unknown): AnalyticsRange {
  const n = Number(v);
  return (ANALYTICS_RANGES as readonly number[]).includes(n) ? (n as AnalyticsRange) : 30;
}

export async function getDailyStats(days: AnalyticsRange): Promise<DailyStat[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("admin_daily_stats", { p_days: days });
  if (error) return undefined;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    day: String(r.day),
    orders: Number(r.orders) || 0,
    completed: Number(r.completed) || 0,
    cancelled: Number(r.cancelled) || 0,
    newUsers: Number(r.new_users) || 0,
  }));
}

/** Minor units → plain major-unit string ("1234.50") with integer maths only (CSV export). */
export function minorToMajorString(minor: number, digits: number): string {
  if (digits === 0) return String(minor);
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(minor));
  const base = 10 ** digits;
  return `${sign}${Math.floor(abs / base)}.${String(abs % base).padStart(digits, "0")}`;
}

/** RFC 4180 CSV. Cells are numbers, dates and currency codes only, so no formula injection risk;
 *  any text cell starting with = + - @ is still prefixed with ' to be safe. */
export function toCsv(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
