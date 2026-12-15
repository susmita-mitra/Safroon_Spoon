import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { CommissionRateForm } from "@/features/ledger/components/ledger-forms";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { currentRule, getPlatformRevenue, listCommissionRules } from "@/server/ledger/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ledger.admin");
  return { title: t("title"), robots: { index: false } };
}

/** /app/admin/revenue — platform commission by month (admin.reports.view); rate changes (admin.settings.manage). */
export default async function RevenuePage() {
  const session = await requireUser("/app/admin/revenue");
  const [t, tl, intl] = await Promise.all([getTranslations("ledger.admin"), getTranslations("ledger"), intlLocale()]);
  if (!can(session.roles, "admin.reports.view")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("forbidden")}</p></AccountShell>;
  const [rows, rules] = await Promise.all([getPlatformRevenue(), listCommissionRules()]);
  if (!rows || !rules) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{tl("unavailable")}</p></AccountShell>;
  const rule = currentRule(rules);
  const pct = (bp: number) => new Intl.NumberFormat(intl, { style: "percent", maximumFractionDigits: 2 }).format(bp / 10000);
  const month = (iso: string) => new Intl.DateTimeFormat(intl, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const when = (iso: string) => new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-6 max-w-3xl text-foreground/75">{t("intro", { rate: rule ? pct(rule.rateBp) : "—" })}</p>
      <section aria-labelledby="rev-h" className="mb-10">
        <h2 id="rev-h" className="mb-3 font-display text-2xl text-primary">{t("byMonth")}</h2>
        {rows.length ? (
          <div className="overflow-x-auto rounded-3xl bg-card ring-1 ring-border">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("byMonth")}</caption>
              <thead><tr className="text-muted-foreground">{["month", "orders", "gross", "commission", "payouts"].map((k) => <th key={k} scope="col" className="px-4 py-3 text-start font-semibold">{t(`col.${k}`)}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.month}-${r.currency}`} className="border-t border-border">
                    <th scope="row" className="px-4 py-2.5 text-start font-semibold">{month(r.month)} · {r.currency}</th>
                    <td className="px-4 py-2.5 tabular-nums">{r.orders}</td>
                    <td className="px-4 py-2.5 tabular-nums">{formatPrice(r.grossSalesMinor, r.currency, intl)}</td>
                    <td className="px-4 py-2.5 font-semibold tabular-nums">{formatPrice(r.commissionMinor, r.currency, intl)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{formatPrice(r.simulatedPayoutsMinor, r.currency, intl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>}
        <p className="mt-2 text-xs text-muted-foreground">{t("note")}</p>
      </section>
      <section aria-labelledby="rules-h" className="max-w-3xl rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 id="rules-h" className="mb-3 font-display text-2xl text-primary">{t("rules")}</h2>
        <ul className="mb-5 space-y-1 text-sm">
          {rules.map((r) => <li key={r.id}><span className="font-semibold">{pct(r.rateBp)}</span> · {t("from", { date: when(r.effectiveFrom) })}{r.note ? ` · ${r.note}` : ""}</li>)}
        </ul>
        {can(session.roles, "admin.settings.manage") ? <CommissionRateForm currentPercent={rule ? String(rule.rateBp / 100) : "10"} /> : <p className="text-sm text-muted-foreground">{t("superOnly")}</p>}
      </section>
    </AccountShell>
  );
}
