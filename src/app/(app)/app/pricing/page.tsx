import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { ApplyPriceForm, DeleteCalcButton, EMPTY_CALC, PricingCalculator, type CalcValues, type VariantOption } from "@/features/pricing/components/pricing-forms";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice, localized } from "@/features/marketplace/format";
import { toMajorString } from "@/features/menu/form-data";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { listCalculations, listPriceableVariants, type SavedCalculation } from "@/server/pricing/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pricing");
  return { title: t("title"), robots: { index: false } };
}

const qty = (milli: number) => (milli % 1000 === 0 ? String(milli / 1000) : (milli / 1000).toFixed(3).replace(/0+$/, ""));

function toValues(c: SavedCalculation): CalcValues {
  const m = (minor: number) => (minor ? toMajorString(minor, c.currency) : "");
  return {
    calcId: c.id,
    name: c.name,
    notes: c.notes ?? "",
    variantId: c.variantId ?? "",
    ingredients: c.input.ingredients.length
      ? c.input.ingredients.map((i) => ({ name: i.name, unit: i.unit, quantity: qty(i.quantityMilli), unitCost: toMajorString(i.unitCostMinor, c.currency) }))
      : EMPTY_CALC.ingredients,
    preparation: m(c.input.preparationMinor),
    labour: m(c.input.labourMinor),
    packaging: m(c.input.packagingMinor),
    delivery: m(c.input.deliveryMinor),
    overhead: m(c.input.overheadMinor),
    servings: String(c.input.servings),
    margin: String(c.input.marginBp / 100),
  };
}

/** /app/pricing — deterministic cost & price calculator with saved workings (spec §10). */
export default async function PricingPage({ searchParams }: PageProps<"/app/pricing">) {
  const sp = await searchParams;
  const session = await requireUser("/app/pricing");
  const [t, td, locale, intl] = await Promise.all([getTranslations("pricing"), getTranslations("dashboard"), getLocale(), intlLocale()]);
  if (!can(session.roles, "pricing.use")) {
    return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const b = typeof sp.b === "string" ? sp.b : undefined;
  const kitchen = kitchens ? pickKitchen(kitchens, b) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const [calcs, variants, settings] = await Promise.all([listCalculations(kitchen.id), listPriceableVariants(kitchen.id), getKitchenSettings(kitchen.id)]);
  if (!calcs || !variants || !settings) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  }
  const currency = settings.currency;
  const options: VariantOption[] = variants
    .filter((v) => v.currency === currency)
    .map((v) => ({ variantId: v.variantId, priceMinor: v.priceMinor, label: `${localized(locale, v.itemName, v.itemNameBn)} — ${localized(locale, v.variantName, v.variantNameBn)}` }));
  const selected = typeof sp.calc === "string" ? calcs.find((c) => c.id === sp.calc) : undefined;
  const canApply = can(session.roles, "menu.manage_own");
  const money = (m: number, cur: string) => formatPrice(m, cur, intl);
  const pct = (bp: number) => new Intl.NumberFormat(intl, { style: "percent", maximumFractionDigits: 2 }).format(bp / 10000);
  const dishLabel = (variantId: string | null) => options.find((o) => o.variantId === variantId)?.label;

  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/pricing" />
      <p className="mb-6 max-w-3xl text-foreground/75">{t("intro")}</p>
      {sp.saved && selected ? <p role="status" className="mb-6 rounded-2xl bg-success/10 p-4 text-sm font-medium text-success">{t("savedNotice")}</p> : null}
      {selected ? (
        <p className="mb-4 text-sm">
          <Link href={`/app/pricing?b=${kitchen.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("startNew")}</Link>
        </p>
      ) : null}

      <PricingCalculator
        key={selected ? `${selected.id}-${selected.updatedAt}` : "new"}
        businessId={kitchen.id}
        currency={currency}
        intl={intl}
        variants={options}
        initial={selected ? toValues(selected) : EMPTY_CALC}
      />

      <section aria-labelledby="saved-h" className="mt-12">
        <h2 id="saved-h" className="mb-4 font-display text-2xl text-primary">{t("saved.title")}</h2>
        {calcs.length ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {calcs.map((c) => {
              const dish = dishLabel(c.variantId);
              return (
                <li key={c.id} className={`rounded-3xl bg-card p-6 shadow-soft ring-1 ${c.id === selected?.id ? "ring-2 ring-gold" : "ring-border"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl text-primary">{c.name}</h3>
                      {dish ? <p className="text-sm text-muted-foreground">{t("saved.linked", { dish })}</p> : null}
                    </div>
                    {c.appliedAt && c.appliedPriceMinor !== null ? <Badge>{t("saved.applied", { price: money(c.appliedPriceMinor, c.currency) })}</Badge> : null}
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    <div><dt className="text-muted-foreground">{t("saved.perPortion")}</dt><dd className="font-semibold tabular-nums">{money(c.costPerPortionMinor, c.currency)}</dd></div>
                    <div><dt className="text-muted-foreground">{t("saved.suggested")}</dt><dd className="font-semibold tabular-nums text-brand">{money(c.suggestedPriceMinor, c.currency)}</dd></div>
                    <div><dt className="text-muted-foreground">{t("saved.margin")}</dt><dd className="font-semibold tabular-nums">{pct(c.grossMarginBp)}</dd></div>
                  </dl>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link href={`/app/pricing?b=${kitchen.id}&calc=${c.id}`} className="inline-flex h-8 items-center rounded-full border border-border px-3 text-sm font-semibold text-primary hover:bg-muted">
                      {t("saved.open")}<span className="sr-only"> {c.name}</span>
                    </Link>
                    <DeleteCalcButton calcId={c.id} businessId={kitchen.id} name={c.name} />
                  </div>
                  {canApply && c.currency === currency && c.suggestedPriceMinor > 0 ? (
                    <details className="mt-4 border-t border-border pt-4" open={c.id === selected?.id}>
                      <summary className="cursor-pointer text-sm font-semibold text-primary">{t("apply.title")}<span className="sr-only"> — {c.name}</span></summary>
                      <div className="mt-3">
                        <ApplyPriceForm calcId={c.id} suggestedMinor={c.suggestedPriceMinor} currency={c.currency} intl={intl} variants={options} defaultVariantId={c.variantId} />
                      </div>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("saved.empty")}</p>
        )}
      </section>
    </AccountShell>
  );
}
