"use client";

import Form from "next/form";
import Link from "next/link";
import { useId, type ChangeEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AVAILABILITY, FULFILMENT, PREP_LIMITS, priceStep, type DiscoverFilters } from "../search-params";

export interface FilterFacets {
  cuisines: { key: string; label: string; count?: number }[];
  categories: { key: string; label: string; count: number }[];
  dietary: { key: string; label: string; count?: number }[];
  allergens: { key: string; label: string }[];
  currencies: string[];
  prepLabels: Record<number, string>;
  defaultCurrency: string;
}

/**
 * Filter form (GET /discover). Works without JS via the Apply button; with JS,
 * checkboxes/radios/selects submit immediately (price inputs wait for Enter or
 * Apply so typing doesn't navigate mid-number). Every control is labelled.
 */
export function FilterPanel({
  facets,
  filters,
  clearHref,
  onNavigate,
}: {
  facets: FilterFacets;
  filters: DiscoverFilters;
  clearHref: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("market.filters");
  const td = useTranslations("market.discover");
  const uid = useId();

  function autoSubmit(e: ChangeEvent<HTMLFormElement>) {
    const el = e.target as HTMLElement;
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) e.currentTarget.requestSubmit();
    if (el instanceof HTMLSelectElement) e.currentTarget.requestSubmit();
  }
  const currency = filters.currency ?? facets.defaultCurrency;

  return (
    <Form
      action="/discover"
      scroll={false}
      onChange={autoSubmit}
      onSubmit={() => onNavigate?.()}
      className="space-y-6"
      aria-label={td("filtersHeading")}
    >
      {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
      {filters.sort !== "relevance" ? <input type="hidden" name="sort" value={filters.sort} /> : null}

      <Group legend={t("availability")}>
        <Radio name="avail" value="" label={t("availabilityOptions.any")} checked={!filters.avail} uid={uid} />
        {AVAILABILITY.map((a) => (
          <Radio key={a} name="avail" value={a} label={t(`availabilityOptions.${a}`)} checked={filters.avail === a} uid={uid} />
        ))}
      </Group>

      <Group legend={t("cuisine")}>
        {facets.cuisines.map((c) => (
          <Check key={c.key} name="cuisine" value={c.key} label={c.label} count={c.count} checked={filters.cuisine.includes(c.key)} uid={uid} />
        ))}
      </Group>

      {facets.categories.length ? (
        <Group legend={t("category")}>
          {facets.categories.map((c) => (
            <Check key={c.key} name="category" value={c.label} label={c.label} count={c.count}
              checked={filters.category.some((x) => x.toLowerCase() === c.key)} uid={uid} />
          ))}
        </Group>
      ) : null}

      <Group legend={t("dietary")} hint={t("dietaryNote")}>
        {facets.dietary.map((d) => (
          <Check key={d.key} name="diet" value={d.key} label={d.label} count={d.count} checked={filters.diet.includes(d.key)} uid={uid} />
        ))}
      </Group>

      <details open={filters.noAllergen.length > 0} className="group rounded-2xl border border-border p-4">
        <summary className="cursor-pointer text-sm font-bold tracking-wide text-foreground">
          {t("allergens")}
          {filters.noAllergen.length ? <span className="ml-2 rounded-full bg-primary px-2 text-xs text-primary-foreground">{filters.noAllergen.length}</span> : null}
        </summary>
        <div className="mt-3 grid gap-1">
          {facets.allergens.map((a) => (
            <Check key={a.key} name="noallergen" value={a.key} label={a.label} checked={filters.noAllergen.includes(a.key)} uid={uid} />
          ))}
        </div>
      </details>

      <Group legend={t("fulfilment")}>
        <Radio name="fulfil" value="" label={t("fulfilmentOptions.any")} checked={!filters.fulfil} uid={uid} />
        {FULFILMENT.map((f) => (
          <Radio key={f} name="fulfil" value={f} label={t(`fulfilmentOptions.${f}`)} checked={filters.fulfil === f} uid={uid} />
        ))}
      </Group>

      <div className="space-y-1.5">
        <label htmlFor={`${uid}-prep`} className="text-sm font-bold tracking-wide">
          {t("prep")}
        </label>
        <select id={`${uid}-prep`} name="prep" defaultValue={filters.prep ? String(filters.prep) : ""} className={selectCls}>
          <option value="">{t("prepAny")}</option>
          {PREP_LIMITS.map((p) => (
            <option key={p} value={p}>
              {t("prepUpTo", { duration: facets.prepLabels[p] })}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-bold tracking-wide">{t("priceRange")}</legend>
        {facets.currencies.length > 1 ? (
          <>
            <label htmlFor={`${uid}-cur`} className="sr-only">
              {t("currency")}
            </label>
            <select id={`${uid}-cur`} name="currency" defaultValue={filters.currency ?? ""} className={selectCls}>
              <option value="">{t("currencyAny")}</option>
              {facets.currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </>
        ) : null /* one currency (Taka): price bounds default to it */}
        <div className="grid grid-cols-2 gap-2">
          {(["min", "max"] as const).map((k) => (
            <div key={k} className="space-y-1">
              <label htmlFor={`${uid}-${k}`} className="text-xs font-semibold text-muted-foreground">
                {t(k)}
              </label>
              <input
                id={`${uid}-${k}`}
                name={k}
                type="number"
                inputMode="decimal"
                min="0"
                step={priceStep(currency)}
                defaultValue={filters[k] ?? ""}
                className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              />
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{t("priceNote", { currency })}</p>
      </fieldset>

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button type="submit" className="rounded-full">
          {td("applyFilters")}
        </Button>
        <Button asChild variant="ghost" className="rounded-full">
          <Link href={clearHref} scroll={false} onClick={onNavigate}>
            {td("clearFilters")}
          </Link>
        </Button>
      </div>
    </Form>
  );
}

const selectCls =
  "h-10 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function Group({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-sm font-bold tracking-wide">{legend}</legend>
      {hint ? <p className="mb-2 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="grid gap-0.5">{children}</div>
    </fieldset>
  );
}

function Check({ name, value, label, count, checked, uid }: { name: string; value: string; label: string; count?: number; checked: boolean; uid: string }) {
  const id = `${uid}-${name}-${value}`.replace(/\s+/g, "_");
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-muted", checked && "font-semibold")}>
      <input id={id} type="checkbox" name={name} value={value} defaultChecked={checked} className="size-4 accent-[var(--primary)]" />
      <span className="flex-1">{label}</span>
      {count !== undefined ? <span className="text-xs text-muted-foreground tabular-nums">{count}</span> : null}
    </label>
  );
}

function Radio({ name, value, label, checked, uid }: { name: string; value: string; label: string; checked: boolean; uid: string }) {
  const id = `${uid}-${name}-${value || "any"}`;
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-muted", checked && "font-semibold")}>
      <input id={id} type="radio" name={name} value={value} defaultChecked={checked} className="size-4 accent-[var(--primary)]" />
      {label}
    </label>
  );
}
