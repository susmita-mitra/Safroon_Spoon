import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Info } from "lucide-react";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { PayoutButton } from "@/features/ledger/components/ledger-forms";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { currentRule, getLedgerSummary, listCommissionRules, listLedgerEntries } from "@/server/ledger/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ledger");
  return { title: t("title"), robots: { index: false } };
}

/** /app/kitchen/earnings — the kitchen's ledger: balance, commission, entries, simulated payouts. */
export default async function EarningsPage({ searchParams }: PageProps<"/app/kitchen/earnings">) {
  const sp = await searchParams;
  const session = await requireUser("/app/kitchen/earnings");
  const [t, td, intl] = await Promise.all([getTranslations("ledger"), getTranslations("dashboard"), intlLocale()]);
  if (!can(session.roles, "analytics.view_own")) return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, typeof sp.b === "string" ? sp.b : undefined) : null;
  if (!kitchens || !kitchen) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  const [summary, entries, rules] = await Promise.all([getLedgerSummary(kitchen.id), listLedgerEntries(kitchen.id), listCommissionRules()]);
  if (!summary || !entries || !rules) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  const rule = currentRule(rules);
  const pct = (bp: number) => new Intl.NumberFormat(intl, { style: "percent", maximumFractionDigits: 2 }).format(bp / 10000);
  const money = (m: number, c: string) => formatPrice(m, c, intl);
  const canPayout = kitchen.memberRole === "owner" && can(session.roles, "business.manage_own");
  const day = (iso: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/kitchen/earnings" />
      <p className="mb-4 max-w-3xl text-foreground/75">{t("intro", { rate: rule ? pct(rule.rateBp) : "—" })}</p>
      <p role="note" className="mb-8 flex max-w-3xl gap-2 rounded-2xl border border-dashed border-primary/40 p-4 text-sm text-foreground/80">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />{t("simulatedNote")}
      </p>
      {summary.length ? (
        <div className="mb-10 grid gap-4 md:grid-cols-2">
          {summary.map((s) => (
            <section key={s.currency} aria-labelledby={`bal-${s.currency}`} className="rounded-3xl bg-ink p-6 text-cream ring-1 ring-gold/30">
              <h2 id={`bal-${s.currency}`} className="text-sm font-semibold tracking-wide text-gold-soft uppercase">{t("balance", { currency: s.currency })}</h2>
              <p className="mt-2 font-display text-4xl text-cream tabular-nums">{money(s.balanceMinor, s.currency)}</p>
              <p className="mt-1 text-sm text-cream-muted">{s.balanceMinor < 0 ? t("owes") : t("owed")}</p>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                {([["sales", s.salesMinor], ["commission", s.commissionMinor], ["cash", s.cashCollectedMinor], ["refunds", s.refundsMinor], ["payouts", s.payoutsMinor]] as const).map(([k, v]) => (
                  <div key={k}><dt className="text-cream-muted">{t(`sum.${k}`)}</dt><dd className="font-semibold tabular-nums">{money(v, s.currency)}</dd></div>
                ))}
              </dl>
              {canPayout ? (
                <div className="mt-4 rounded-2xl bg-card p-3 text-foreground">
                  <PayoutButton businessId={kitchen.id} currency={s.currency} balanceMinor={s.balanceMinor} balanceLabel={money(s.balanceMinor, s.currency)} />
                </div>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <p className="mb-10 rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
      )}
      {entries.length ? (
        <section aria-labelledby="entries-h">
          <h2 id="entries-h" className="mb-3 font-display text-2xl text-primary">{t("entries")}</h2>
          <div className="overflow-x-auto rounded-3xl bg-card ring-1 ring-border">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("entries")}</caption>
              <thead><tr className="text-muted-foreground">{["when", "what", "order", "amount"].map((k) => <th key={k} scope="col" className={cn("px-4 py-3 font-semibold", k === "amount" ? "text-end" : "text-start")}>{t(`col.${k}`)}</th>)}</tr></thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-t border-border">
                    <td className="px-4 py-2.5 whitespace-nowrap">{day(e.createdAt)}</td>
                    <td className="px-4 py-2.5">
                      {t(`kind.${e.kind}`)}{e.rateBp !== null ? ` (${pct(e.rateBp)})` : ""}
                      {e.isSimulated ? <span className="ms-2 rounded-full border border-dashed border-primary/40 px-2 py-0.5 text-xs font-semibold text-primary">{t("simulated")}</span> : null}
                    </td>
                    <td className="px-4 py-2.5">{e.orderNumber ? <Link href={`/app/orders/${e.orderNumber}`} className="font-mono text-primary underline-offset-4 hover:underline">{e.orderNumber}</Link> : "—"}</td>
                    <td className={cn("px-4 py-2.5 text-end font-semibold tabular-nums", e.amountMinor < 0 ? "text-destructive" : "text-foreground")}>{money(e.amountMinor, e.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </AccountShell>
  );
}
