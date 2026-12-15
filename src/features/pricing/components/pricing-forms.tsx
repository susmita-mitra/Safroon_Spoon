"use client";

import { startTransition, useActionState, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Calculator, Check, Loader2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { fromMajor } from "@/lib/money";
import { formatPrice } from "@/features/marketplace/format";
import {
  computePricing,
  marginAt,
  MAX_INGREDIENTS,
  parsePercentBp,
  parseQuantityMilli,
  validatePricingInput,
  type PricingInput,
} from "@/lib/pricing";
import { applyPricingAction, deletePricingAction, savePricingAction, type PricingFormState } from "../actions";

const INIT: PricingFormState = { error: null };
const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

export interface VariantOption {
  variantId: string;
  label: string;
  priceMinor: number;
}

export interface CalcValues {
  calcId: string;
  name: string;
  notes: string;
  variantId: string;
  ingredients: { name: string; unit: string; quantity: string; unitCost: string }[];
  preparation: string;
  labour: string;
  packaging: string;
  delivery: string;
  overhead: string;
  servings: string;
  margin: string;
}

export const EMPTY_CALC: CalcValues = {
  calcId: "", name: "", notes: "", variantId: "",
  ingredients: [{ name: "", unit: "kg", quantity: "", unitCost: "" }],
  preparation: "", labour: "", packaging: "", delivery: "", overhead: "", servings: "1", margin: "30",
};

const OTHER_COSTS = ["preparation", "labour", "packaging", "delivery", "overhead"] as const;

/** Client-side parse for the live preview only — the server recomputes everything on save. */
function parse(v: CalcValues, currency: string): PricingInput | null {
  const minor = (s: string) => {
    try {
      return fromMajor(s.trim() || "0", currency).amountMinor;
    } catch {
      return null;
    }
  };
  const ingredients = v.ingredients.map((i) => ({ name: i.name || "-", unit: i.unit, quantityMilli: parseQuantityMilli(i.quantity || "0"), unitCostMinor: minor(i.unitCost) }));
  const others = OTHER_COSTS.map((k) => minor(v[k]));
  const servings = Number(v.servings);
  const marginBp = parsePercentBp(v.margin);
  if (ingredients.some((i) => i.quantityMilli === null || i.unitCostMinor === null) || others.some((o) => o === null) || marginBp === null) return null;
  const input: PricingInput = {
    ingredients: ingredients.map((i) => ({ ...i, quantityMilli: i.quantityMilli!, unitCostMinor: i.unitCostMinor! })),
    preparationMinor: others[0]!, labourMinor: others[1]!, packagingMinor: others[2]!, deliveryMinor: others[3]!, overheadMinor: others[4]!,
    servings, marginBp,
  };
  return validatePricingInput(input).length ? null : input;
}

function percent(bp: number, intl: string) {
  return new Intl.NumberFormat(intl, { style: "percent", maximumFractionDigits: 2 }).format(bp / 10000);
}

function Field({ id, label, hint, error, children, className }: { id: string; label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  const t = useTranslations("pricing.fieldErrors");
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-foreground">{label}</label>
      {children}
      {hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? <p id={`${id}-err`} className="text-xs font-medium text-destructive">{t(error)}</p> : null}
    </div>
  );
}
const describe = (id: string, hint?: string, error?: string) => [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;

function FormError({ state }: { state: PricingFormState }) {
  const t = useTranslations("pricing.errors");
  return (
    <p role="alert" className={state.error ? "rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive" : "sr-only"}>
      {state.error ? t(state.error) : ""}
    </p>
  );
}

// ---------------------------------------------------------------- calculator
export function PricingCalculator({
  businessId,
  currency,
  intl,
  variants,
  initial,
}: {
  businessId: string;
  currency: string;
  intl: string;
  variants: VariantOption[];
  initial: CalcValues;
}) {
  const t = useTranslations("pricing.calc");
  const [v, setV] = useState<CalcValues>(initial);
  const [state, action, pending] = useActionState(savePricingAction, INIT);
  const uid = useId();
  const fe = state.fieldErrors ?? {};
  const input = useMemo(() => parse(v, currency), [v, currency]);
  const result = useMemo(() => (input ? computePricing(input) : null), [input]);
  const linked = variants.find((x) => x.variantId === v.variantId);
  const atCurrent = linked && result ? marginAt(linked.priceMinor, result.costPerPortionMinor) : null;
  const money = (m: number) => formatPrice(m, currency, intl);
  const set = <K extends keyof CalcValues>(k: K, value: CalcValues[K]) => setV((p) => ({ ...p, [k]: value }));
  const setIng = (idx: number, k: keyof CalcValues["ingredients"][number], value: string) =>
    setV((p) => ({ ...p, ingredients: p.ingredients.map((i, n) => (n === idx ? { ...i, [k]: value } : i)) }));

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData();
    fd.set("payload", JSON.stringify({ businessId, currency, ...v }));
    startTransition(() => action(fd));
  };

  return (
    <form onSubmit={onSubmit} className="grid gap-8 xl:grid-cols-[1fr_22rem]" aria-labelledby={`${uid}-h`}>
      <div className="space-y-6 rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 id={`${uid}-h`} className="font-display text-xl text-primary">{v.calcId ? t("editTitle") : t("newTitle")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${uid}-name`} label={t("name")} error={fe.name}>
            <Input id={`${uid}-name`} value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={80} required aria-invalid={Boolean(fe.name)} aria-describedby={describe(`${uid}-name`, undefined, fe.name)} className="h-11 rounded-xl" />
          </Field>
          <Field id={`${uid}-dish`} label={t("dish")} hint={t("dishHint")}>
            <select id={`${uid}-dish`} value={v.variantId} onChange={(e) => set("variantId", e.target.value)} aria-describedby={`${uid}-dish-hint`} className={control}>
              <option value="">{t("noDish")}</option>
              {variants.map((x) => <option key={x.variantId} value={x.variantId}>{x.label} · {money(x.priceMinor)}</option>)}
            </select>
          </Field>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-base font-semibold text-foreground">{t("ingredients")}</legend>
          <p className="text-sm text-muted-foreground">{t("ingredientsHint")}</p>
          <ul className="space-y-3">
            {v.ingredients.map((ing, idx) => {
              const line = result?.lineCostsMinor[idx];
              const base = `${uid}-i${idx}`;
              const err = (k: string) => fe[`ingredients.${idx}.${k}`];
              return (
                <li key={idx} className="grid gap-2 rounded-2xl bg-muted/50 p-3 sm:grid-cols-[1.6fr_0.8fr_0.7fr_1fr_auto] sm:items-end">
                  <Field id={`${base}-n`} label={t("ingName", { n: idx + 1 })} error={err("name")}>
                    <Input id={`${base}-n`} value={ing.name} onChange={(e) => setIng(idx, "name", e.target.value)} maxLength={80} required className="h-11 rounded-xl" />
                  </Field>
                  <Field id={`${base}-q`} label={t("quantity")} error={err("quantity")}>
                    <Input id={`${base}-q`} value={ing.quantity} onChange={(e) => setIng(idx, "quantity", e.target.value)} inputMode="decimal" required className="h-11 rounded-xl" />
                  </Field>
                  <Field id={`${base}-u`} label={t("unit")} error={err("unit")}>
                    <Input id={`${base}-u`} value={ing.unit} onChange={(e) => setIng(idx, "unit", e.target.value)} maxLength={20} className="h-11 rounded-xl" />
                  </Field>
                  <Field id={`${base}-c`} label={t("unitCost", { currency })} error={err("unitCost")}>
                    <Input id={`${base}-c`} value={ing.unitCost} onChange={(e) => setIng(idx, "unitCost", e.target.value)} inputMode="decimal" required className="h-11 rounded-xl" />
                  </Field>
                  <div className="flex items-center gap-2 sm:pb-1">
                    <span className="min-w-20 text-sm font-semibold tabular-nums text-foreground">{line === undefined ? "—" : money(line)}</span>
                    <Button type="button" variant="ghost" size="icon" disabled={v.ingredients.length <= 1} onClick={() => set("ingredients", v.ingredients.filter((_, n) => n !== idx))} aria-label={t("removeIngredient", { n: idx + 1 })}>
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={v.ingredients.length >= MAX_INGREDIENTS} onClick={() => set("ingredients", [...v.ingredients, { name: "", unit: "kg", quantity: "", unitCost: "" }])}>
            <Plus aria-hidden className="size-4" /> {t("addIngredient")}
          </Button>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-base font-semibold text-foreground">{t("otherCosts")}</legend>
          <p className="text-sm text-muted-foreground">{t("otherCostsHint")}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {OTHER_COSTS.map((k) => (
              <Field key={k} id={`${uid}-${k}`} label={t(k, { currency })} error={fe[k]}>
                <Input id={`${uid}-${k}`} value={v[k]} onChange={(e) => set(k, e.target.value)} inputMode="decimal" placeholder="0" aria-invalid={Boolean(fe[k])} className="h-11 rounded-xl" />
              </Field>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${uid}-serv`} label={t("servings")} hint={t("servingsHint")} error={fe.servings}>
            <Input id={`${uid}-serv`} type="number" min={1} max={10000} value={v.servings} onChange={(e) => set("servings", e.target.value)} required aria-describedby={describe(`${uid}-serv`, t("servingsHint"), fe.servings)} className="h-11 rounded-xl" />
          </Field>
          <Field id={`${uid}-margin`} label={t("margin")} hint={t("marginHint")} error={fe.margin}>
            <Input id={`${uid}-margin`} value={v.margin} onChange={(e) => set("margin", e.target.value)} inputMode="decimal" required aria-describedby={describe(`${uid}-margin`, t("marginHint"), fe.margin)} className="h-11 rounded-xl" />
          </Field>
        </div>
        <Field id={`${uid}-notes`} label={t("notes")} error={fe.notes}>
          <Textarea id={`${uid}-notes`} value={v.notes} onChange={(e) => set("notes", e.target.value)} maxLength={1000} rows={2} className="rounded-xl" />
        </Field>
        <FormError state={state} />
        <Button type="submit" size="lg" disabled={pending || !result || !v.name.trim()} aria-busy={pending} className="rounded-full px-6">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Calculator aria-hidden className="size-4" />}
          {v.calcId ? t("saveChanges") : t("save")}
        </Button>
      </div>

      <aside aria-labelledby={`${uid}-res`} className="h-fit space-y-4 xl:sticky xl:top-24">
        <section className="rounded-3xl bg-ink p-6 text-cream ring-1 ring-gold/30">
          <h2 id={`${uid}-res`} className="font-display text-xl text-gold-soft">{t("results")}</h2>
          <div aria-live="polite">
            {result ? (
              <dl className="mt-4 space-y-2 text-sm">
                {[
                  [t("rIngredients"), money(result.ingredientsMinor)],
                  [t("rTotal"), money(result.totalCostMinor)],
                  [t("rPerPortion"), money(result.costPerPortionMinor)],
                  [t("rProfit"), money(result.grossProfitMinor)],
                  [t("rMargin"), percent(result.grossMarginBp, intl)],
                ].map(([k, val]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-cream/15 pb-2">
                    <dt className="text-cream-muted">{k}</dt>
                    <dd className="font-semibold tabular-nums">{val}</dd>
                  </div>
                ))}
                <div className="pt-2">
                  <dt className="text-cream-muted">{t("rSuggested")}</dt>
                  <dd className="font-display text-3xl text-gold-soft tabular-nums">{money(result.suggestedPriceMinor)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-sm text-cream-muted">{t("incomplete")}</p>
            )}
            {linked && atCurrent ? (
              <p className="mt-4 rounded-2xl bg-cream/10 p-3 text-sm">
                {atCurrent.marginBp === null
                  ? t("currentFree", { price: money(linked.priceMinor) })
                  : t("currentPrice", { price: money(linked.priceMinor), margin: percent(atCurrent.marginBp, intl), profit: money(atCurrent.profitMinor) })}
              </p>
            ) : null}
          </div>
        </section>
        <section className="rounded-3xl bg-card p-5 text-sm ring-1 ring-border">
          <h3 className="font-semibold text-foreground">{t("howTitle")}</h3>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted-foreground">
            <li>{t("how1")}</li>
            <li>{t("how2")}</li>
            <li>{t("how3")}</li>
            <li>{t("how4")}</li>
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">{t("disclaimer")}</p>
        </section>
      </aside>
    </form>
  );
}

// ---------------------------------------------------------------- apply (button + confirmation)
export function ApplyPriceForm({
  calcId,
  suggestedMinor,
  currency,
  intl,
  variants,
  defaultVariantId,
}: {
  calcId: string;
  suggestedMinor: number;
  currency: string;
  intl: string;
  variants: VariantOption[];
  defaultVariantId: string | null;
}) {
  const t = useTranslations("pricing.apply");
  const [variantId, setVariantId] = useState(defaultVariantId ?? "");
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(applyPricingAction, INIT);
  const uid = useId();
  const target = variants.find((x) => x.variantId === variantId);
  const money = (m: number) => formatPrice(m, currency, intl);
  if (!variants.length) return <p className="text-sm text-muted-foreground">{t("noDishes")}</p>;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
    setConfirming(false);
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <input type="hidden" name="calcId" value={calcId} />
      <input type="hidden" name="expected" value={suggestedMinor} />
      <div className="space-y-1.5">
        <label htmlFor={`${uid}-v`} className="text-sm font-semibold text-foreground">{t("target")}</label>
        <select id={`${uid}-v`} name="variantId" value={variantId} onChange={(e) => { setVariantId(e.target.value); setConfirming(false); }} className={control}>
          <option value="">{t("choose")}</option>
          {variants.map((x) => <option key={x.variantId} value={x.variantId}>{x.label} · {money(x.priceMinor)}</option>)}
        </select>
      </div>
      {confirming && target ? (
        <div role="group" aria-labelledby={`${uid}-c`} className="space-y-3 rounded-2xl bg-secondary/60 p-4 ring-1 ring-gold/40">
          <p id={`${uid}-c`} className="text-sm font-semibold text-foreground">
            {t("confirmText", { dish: target.label, from: money(target.priceMinor), to: money(suggestedMinor) })}
          </p>
          <p className="text-xs text-muted-foreground">{t("confirmHint")}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}
              {t("confirm")}
            </Button>
            <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => setConfirming(false)}>
              <X aria-hidden className="size-4" /> {t("cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" className="rounded-full" disabled={!target || pending} onClick={() => setConfirming(true)}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {t("apply", { price: money(suggestedMinor) })}
        </Button>
      )}
      <FormError state={state} />
      {state.done && !pending ? <p role="status" className="text-sm font-medium text-success">{t("applied")}</p> : null}
    </form>
  );
}

export function DeleteCalcButton({ calcId, businessId, name }: { calcId: string; businessId: string; name: string }) {
  const t = useTranslations("pricing.saved");
  const te = useTranslations("pricing.errors");
  const [state, action, pending] = useActionState(deletePricingAction, INIT);
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="calcId" value={calcId} />
      <input type="hidden" name="businessId" value={businessId} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} aria-busy={pending} className="rounded-full">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Trash2 aria-hidden className="size-4" />}
        {t("delete")}<span className="sr-only"> {name}</span>
      </Button>
      <p role="status" className={state.error ? "text-xs font-medium text-destructive" : "sr-only"}>{state.error ? te(state.error) : ""}</p>
    </form>
  );
}
