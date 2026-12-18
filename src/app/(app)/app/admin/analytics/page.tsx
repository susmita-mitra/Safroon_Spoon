import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { AccountShell } from "@/components/layout/account-shell";
import { Button } from "@/components/ui/button";
import { BarChart } from "@/features/admin/components/bar-chart";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { ANALYTICS_RANGES, getDailyStats, parseRange, type DailyStat } from "@/server/admin/analytics";
import { getPlatformRevenue } from "@/server/ledger/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.analytics");
  return { title: t("title"), robots: { index: false } };
}

/** /app/admin/analytics — daily orders / sign-ups and monthly sales, with CSV export (admin.reports.view). */
export default async function AdminAnalyticsPage({ searchParams }: PageProps<"/app/admin/analytics">) {
  const sp = await searchParams;
  const session = await requireUser("/app/admin/analytics");
  const [t, ta, intl] = await Promise.all([getTranslations("admin.analytics"), getTranslations("admin"), intlLocale()]);
  if (!can(session.roles, "admin.reports.view")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{ta("forbidden")}</p></AccountShell>;
  const days = parseRange(sp.days);
  const [stats, revenue] = await Promise.all([getDailyStats(days), getPlatformRevenue()]);
  if (!stats) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;

  const n = new Intl.NumberFormat(intl);
  const short = new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeZone: "UTC" });
  const monthFmt = new Intl.DateTimeFormat(intl, { month: "short", year: "numeric", timeZone: "UTC" });
  const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const every = days === 7 ? 1 : days === 30 ? 5 : 15;
  const totals = stats.reduce((a, s) => ({ orders: a.orders + s.orders, completed: a.completed + s.completed, cancelled: a.cancelled + s.cancelled, newUsers: a.newUsers + s.newUsers }), { orders: 0, completed: 0, cancelled: 0, newUsers: 0 });
  const series = (pick: (s: DailyStat) => number) =>
    stats.map((s) => ({ label: short.format(date(s.day)), full: long.format(date(s.day)), value: pick(s), display: n.format(pick(s)) }));
  // One chart per currency: amounts in different currencies are never added together.
  const currencies = [...new Set((revenue ?? []).map((r) => r.currency))];

  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-6 max-w-3xl text-foreground/75">{t("intro")}</p>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <nav aria-label={t("range")} className="flex gap-1 rounded-full bg-secondary p-1">
          {ANALYTICS_RANGES.map((d) => (
            <Link key={d} href={`/app/admin/analytics?days=${d}`} aria-current={d === days ? "page" : undefined} className={cn("rounded-full px-4 py-1.5 text-sm font-semibold", d === days ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-card")}>
              {t("days", { count: d })}
            </Link>
          ))}
        </nav>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <a href={`/app/admin/analytics/export?kind=daily&days=${days}`} download><Download aria-hidden className="size-4" />{t("csvDaily")}</a>
        </Button>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <a href="/app/admin/analytics/export?kind=revenue" download><Download aria-hidden className="size-4" />{t("csvRevenue")}</a>
        </Button>
      </div>

      <dl className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(["orders", "completed", "cancelled", "newUsers"] as const).map((k) => (
          <div key={k} className="rounded-3xl bg-card p-5 ring-1 ring-border">
            <dt className="text-sm text-foreground/75">{t(`kpi.${k}`)}</dt>
            <dd className="mt-1 font-display text-3xl tabular-nums">{n.format(totals[k])}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 xl:grid-cols-2">
        <BarChart title={t("chart.orders")} valueLabel={t("kpi.orders")} tableLabel={t("table")} data={series((s) => s.orders)} labelEvery={every} />
        <BarChart title={t("chart.newUsers")} valueLabel={t("kpi.newUsers")} tableLabel={t("table")} data={series((s) => s.newUsers)} labelEvery={every} />
        {currencies.map((c) => {
          const rows = (revenue ?? []).filter((r) => r.currency === c).slice(0, 12).reverse();
          return (
            <BarChart
              key={c}
              title={t("chart.sales", { currency: c })}
              valueLabel={t("chart.salesTotal")}
              tableLabel={t("table")}
              data={rows.map((r) => ({ label: monthFmt.format(date(r.month)), full: monthFmt.format(date(r.month)), value: r.grossSalesMinor, display: formatPrice(r.grossSalesMinor, c, intl) }))}
            />
          );
        })}
      </div>
      {currencies.length === 0 ? <p className="mt-6 rounded-3xl border border-dashed border-border p-6 text-center text-foreground/75">{t("noSales")}</p> : null}
      <p className="mt-6 max-w-3xl text-xs text-muted-foreground">{t("note")}</p>
    </AccountShell>
  );
}
