import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { X } from "lucide-react";
import { clearFiltersHref, withoutFilter, type DiscoverFilters, type RemovableFilter } from "../search-params";

/** Removable chips for each active filter + "Clear filters". Plain links (no JS). */
export async function ActiveFilters({
  filters,
  labels,
}: {
  filters: DiscoverFilters;
  labels: { cuisine: Record<string, string>; diet: Record<string, string>; allergen: Record<string, string>; prep?: string };
}) {
  const t = await getTranslations("market");
  const chips: { label: string; filter: RemovableFilter }[] = [
    ...(filters.q ? [{ label: `“${filters.q}”`, filter: { kind: "q" } as const }] : []),
    ...filters.cuisine.map((v) => ({ label: labels.cuisine[v] ?? v, filter: { kind: "cuisine", value: v } as const })),
    ...filters.category.map((v) => ({ label: v, filter: { kind: "category", value: v } as const })),
    ...filters.diet.map((v) => ({ label: labels.diet[v] ?? v, filter: { kind: "diet", value: v } as const })),
    ...filters.noAllergen.map((v) => ({ label: `− ${labels.allergen[v] ?? v}`, filter: { kind: "noAllergen", value: v } as const })),
    ...(filters.avail ? [{ label: t(`filters.availabilityOptions.${filters.avail}`), filter: { kind: "avail" } as const }] : []),
    ...(filters.fulfil ? [{ label: t(`filters.fulfilmentOptions.${filters.fulfil}`), filter: { kind: "fulfil" } as const }] : []),
    ...(filters.prep && labels.prep ? [{ label: t("filters.prepUpTo", { duration: labels.prep }), filter: { kind: "prep" } as const }] : []),
    ...(filters.min || filters.max
      ? [{ label: t("filters.priceChip", { range: `${filters.min ?? "0"}–${filters.max ?? "∞"} ${filters.currency}` }), filter: { kind: "price" } as const }]
      : filters.currency
        ? [{ label: filters.currency, filter: { kind: "currency" } as const }]
        : []),
  ];
  if (!chips.length) return null;
  const onlyQuery = chips.length === 1 && filters.q;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={t("discover.activeFilters")} role="group">
      {chips.map((c) => (
        <Link
          key={`${c.filter.kind}-${"value" in c.filter ? c.filter.value : ""}`}
          href={withoutFilter(filters, c.filter)}
          scroll={false}
          aria-label={t("discover.removeFilter", { label: c.label })}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
        >
          {c.label}
          <X aria-hidden className="size-3.5" />
        </Link>
      ))}
      {!onlyQuery ? (
        <Link href={clearFiltersHref(filters)} scroll={false} className="px-2 text-sm font-semibold text-brand underline-offset-4 hover:underline">
          {t("discover.clearFilters")}
        </Link>
      ) : null}
    </div>
  );
}
