import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { minorUnitDigits, toCurrencyCode } from "@/lib/money";
import { getDailyStats, minorToMajorString, parseRange, toCsv } from "@/server/admin/analytics";
import { getPlatformRevenue } from "@/server/ledger/queries";

/**
 * CSV export for admin analytics: auth → admin.reports.view → validated query → RLS /
 * permission-checked SQL reads. Money columns keep integer minor units and add a plain
 * major-unit column per row's own currency (never summed across currencies).
 */
export async function GET(req: Request) {
  const deny = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const session = await getSession();
  if (!session || !can(session.roles, "admin.reports.view")) return deny();
  const url = new URL(req.url);
  const kind = z.enum(["daily", "revenue"]).safeParse(url.searchParams.get("kind"));
  if (!kind.success) return deny();
  const today = new Date().toISOString().slice(0, 10);

  let csv: string;
  let name: string;
  if (kind.data === "daily") {
    const days = parseRange(url.searchParams.get("days"));
    const rows = await getDailyStats(days);
    if (!rows) return deny();
    csv = toCsv(["date", "orders", "completed", "cancelled_or_rejected", "new_users"], rows.map((r) => [r.day, r.orders, r.completed, r.cancelled, r.newUsers]));
    name = `saffron-spoon-daily-${days}d-${today}.csv`;
  } else {
    const rows = await getPlatformRevenue();
    if (!rows) return deny();
    csv = toCsv(
      ["month", "currency", "orders", "gross_sales_minor", "gross_sales", "commission_minor", "commission", "simulated_payouts_minor", "simulated_payouts"],
      rows.map((r) => {
        const d = minorUnitDigits(toCurrencyCode(r.currency));
        return [r.month, r.currency, r.orders, r.grossSalesMinor, minorToMajorString(r.grossSalesMinor, d), r.commissionMinor, minorToMajorString(r.commissionMinor, d), r.simulatedPayoutsMinor, minorToMajorString(r.simulatedPayoutsMinor, d)];
      }),
    );
    name = `saffron-spoon-revenue-${today}.csv`;
  }
  // UTF-8 BOM so Excel opens it with the right encoding.
  return new NextResponse(`\uFEFF${csv}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
}
