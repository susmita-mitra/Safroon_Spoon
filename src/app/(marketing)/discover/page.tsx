import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { PageHero } from "@/components/layout/page-hero";
import { SITE_PHOTOS } from "@/content/site-photos";
import { RevealGrid } from "@/components/motion/reveal-grid";
import { DEFAULT_REGION } from "@/config/regions";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { ActiveFilters } from "@/features/marketplace/components/active-filters";
import { DishCard } from "@/features/marketplace/components/dish-card";
import { FilterPanel, type FilterFacets } from "@/features/marketplace/components/filter-panel";
import { FilterHiddenInputs } from "@/features/marketplace/components/filter-hidden-inputs";
import { KitchenCard } from "@/features/marketplace/components/kitchen-card";
import { LocationBar } from "@/features/marketplace/components/location-bar";
import { districtOptions } from "@/features/customers/district-options";
import { getSession } from "@/lib/auth/session";
import { listBdDistricts, listMyAddresses } from "@/server/customers/queries";
import { MobileFilters } from "@/features/marketplace/components/mobile-filters";
import { Pagination } from "@/features/marketplace/components/pagination";
import { SearchForm } from "@/features/marketplace/components/search-form";
import { SortSelect } from "@/features/marketplace/components/sort-select";
import { formatDuration, localized } from "@/features/marketplace/format";
import {
  activeFilterCount,
  clearFiltersHref,
  emptyFilters,
  hasAnyCriteria,
  PAGE_SIZE,
  parseDiscoverParams,
  PREP_LIMITS,
  toQueryString,
} from "@/features/marketplace/search-params";
import { getFacets, getFeaturedDishes, listKitchens, searchDishes, type DishSummary } from "@/server/catalog/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("market.discover");
  return { title: t("title"), description: t("subtitle") };
}

export default async function DiscoverPage({ searchParams }: PageProps<"/discover">) {
  const parsed = parseDiscoverParams(await searchParams);
  const landing = !hasAnyCriteria(parsed) && parsed.page === 1;
  const [t, locale, session, divisions] = await Promise.all([getTranslations("market"), getLocale(), getSession(), listBdDistricts()]);
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];

  // Location: from the URL, else the signed-in customer's default address (district + area).
  const addresses = session ? await listMyAddresses().catch(() => null) : null;
  const home = addresses?.find((a) => a.isDefault && a.districtKey) ?? addresses?.find((a) => a.districtKey);
  const saved = home?.districtKey ? { district: home.districtKey, area: home.area ?? undefined } : null;
  const auto = !parsed.district && saved !== null;
  const filters = auto && saved ? { ...parsed, district: saved.district, area: saved.area } : parsed;

  const [facets, results, featured, today, kitchens] = await Promise.all([
    getFacets(),
    searchDishes(filters),
    landing ? getFeaturedDishes() : Promise.resolve(null),
    landing ? searchDishes({ ...emptyFilters(), avail: "today", district: filters.district, area: filters.area }, { pageSize: 8 }) : Promise.resolve(null),
    landing ? listKitchens({ limit: 4, district: filters.district }) : Promise.resolve(null),
  ]);

  if (!facets || !results) {
    return (
      <Container className="pt-32 pb-24 text-center">
        <p role="status" className="text-lg text-muted-foreground">
          {t("unavailable")}
        </p>
      </Container>
    );
  }

  // Localised label maps (DB reference data carries both languages).
  const name = (f: { nameEn: string; nameBn: string }) => localized(locale, f.nameEn, f.nameBn);
  const cuisineNames = Object.fromEntries(facets.cuisines.map((c) => [c.key, name(c)]));
  const dietNames = Object.fromEntries(facets.dietary.map((d) => [d.key, name(d)]));
  const allergenNames = Object.fromEntries(facets.allergens.map((a) => [a.key, name(a)]));
  const palettes = Object.fromEntries(facets.cuisines.map((c) => [c.key, c.palette ?? []]));
  const prepLabels = Object.fromEntries(PREP_LIMITS.map((p) => [p, formatDuration(p, intl)]));
  const panelFacets: FilterFacets = {
    cuisines: facets.cuisines.map((c) => ({ key: c.key, label: name(c), count: c.count })),
    categories: facets.categories.map((c) => ({ key: c.key, label: c.name, count: c.count })),
    dietary: facets.dietary.map((d) => ({ key: d.key, label: name(d), count: d.count })),
    allergens: facets.allergens.map((a) => ({ key: a.key, label: name(a) })),
    currencies: facets.currencies.map((c) => c.code),
    prepLabels,
    defaultCurrency: DEFAULT_REGION.defaultCurrency,
  };
  const clearHref = clearFiltersHref(filters);
  const panelKey = toQueryString(filters); // remount uncontrolled inputs when the URL changes
  const card = (d: DishSummary, h: 2 | 3 = 3) => (
    <li key={d.slug}>
      <DishCard dish={d} palette={d.cuisineKey ? palettes[d.cuisineKey] : undefined} dietaryNames={dietNames} headingLevel={h} />
    </li>
  );

  return (
    <>
      <PageHero eyebrow={t("discover.eyebrow")} title={t("discover.title")} subtitle={t("discover.subtitle")} photo={SITE_PHOTOS["hero-b"].src}>
          <div className="mt-8 max-w-2xl">
            <SearchForm filters={filters} />
          </div>
          <p className="mt-4 text-sm text-cream-muted">
            {t("discover.stats", { dishes: facets.dishCount, kitchens: facets.kitchenCount })}
          </p>
      </PageHero>

      {divisions ? (
        <Container className="pt-10">
          <LocationBar filters={filters} divisions={districtOptions(divisions, locale)} saved={saved} auto={auto} />
        </Container>
      ) : null}

      {landing ? (
        <Container className="space-y-16 py-14">
          <section aria-labelledby="cuisines-h">
            <h2 id="cuisines-h" className="font-display text-display-sm text-primary">
              {t("discover.cuisinesRow")}
            </h2>
            <ul className="mt-5 flex flex-wrap gap-2">
              {facets.cuisines.map((c) => (
                <li key={c.key}>
                  <Link
                    href={`/discover?cuisine=${c.key}`}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition-colors hover:border-primary/40 hover:bg-muted"
                  >
                    <span aria-hidden className="size-2.5 rounded-full" style={{ background: c.palette?.[0] }} />
                    {name(c)}
                    <span className="text-muted-foreground tabular-nums">{c.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {featured && featured.length ? (
            <section aria-labelledby="featured-h">
              <h2 id="featured-h" className="font-display text-display-sm text-primary">
                {t("discover.featured")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("discover.featuredBody")}</p>
              <RevealGrid className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{featured.map((d) => card(d))}</RevealGrid>
            </section>
          ) : null}

          {today && today.items.length ? (
            <section aria-labelledby="today-h">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="today-h" className="font-display text-display-sm text-primary">
                    {t("discover.availableToday")}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">{t("discover.availableTodayBody")}</p>
                </div>
                {today.total > today.items.length ? (
                  <Link href="/discover?avail=today" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
                    {t("discover.allDishes")} <ArrowRight aria-hidden className="size-4" />
                  </Link>
                ) : null}
              </div>
              <RevealGrid className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{today.items.map((d) => card(d))}</RevealGrid>
            </section>
          ) : null}

          {kitchens && kitchens.items.length ? (
            <section aria-labelledby="kitchens-h">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="kitchens-h" className="font-display text-display-sm text-primary">
                  {t("discover.kitchensRow")}
                </h2>
                <Link href="/chefs" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
                  {t("discover.viewAllKitchens")} <ArrowRight aria-hidden className="size-4" />
                </Link>
              </div>
              <RevealGrid className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {kitchens.items.map((k) => (
                  <li key={k.slug}>
                    <KitchenCard kitchen={k} palette={palettes[k.cuisineTags[0] ?? ""]} cuisineNames={cuisineNames} />
                  </li>
                ))}
              </RevealGrid>
            </section>
          ) : null}

          <p className="rounded-2xl border border-dashed border-primary/25 p-4 text-sm text-foreground/75">{t("discover.popularNote")}</p>
        </Container>
      ) : null}

      <section aria-labelledby="results-h" className="border-t border-border bg-background py-14">
        <Container className="grid gap-10 lg:grid-cols-[16rem_1fr]">
          <aside className="hidden lg:block" aria-label={t("discover.filtersHeading")}>
            <h2 className="mb-4 font-display text-xl text-primary">{t("discover.filtersHeading")}</h2>
            <FilterPanel key={panelKey} facets={panelFacets} filters={filters} clearHref={clearHref} />
          </aside>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="results-h" className="font-display text-display-sm text-primary" aria-live="polite">
                {landing ? t("discover.allDishes") : t("discover.resultsCount", { count: results.total })}
                {filters.q ? <span className="text-muted-foreground"> {t("discover.resultsFor", { q: filters.q })}</span> : null}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <MobileFilters key={panelKey} facets={panelFacets} filters={filters} clearHref={clearHref} activeCount={activeFilterCount(filters)} />
                <SortSelect filters={filters} hidden={<FilterHiddenInputs filters={filters} omit={["sort"]} />} />
              </div>
            </div>

            <div className="mt-4">
              <ActiveFilters
                filters={filters}
                labels={{ cuisine: cuisineNames, diet: dietNames, allergen: allergenNames, prep: filters.prep ? prepLabels[filters.prep] : undefined }}
              />
            </div>

            {results.items.length ? (
              <>
                <RevealGrid className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{results.items.map((d) => card(d))}</RevealGrid>
                <Pagination filters={filters} total={results.total} pageSize={PAGE_SIZE} />
              </>
            ) : (
              <div role="status" className="mt-8 flex flex-col items-center gap-4 rounded-3xl border border-dashed border-border p-10 text-center">
                <SearchX aria-hidden className="size-10 text-muted-foreground" />
                <p className="font-display text-display-sm text-primary">{t("discover.noResultsTitle")}</p>
                <p className="max-w-md text-foreground/75">{t("discover.noResultsBody")}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {activeFilterCount(filters) ? (
                    <Button asChild className="rounded-full">
                      <Link href={clearHref}>{t("discover.clearFilters")}</Link>
                    </Button>
                  ) : null}
                  {filters.q ? (
                    <Button asChild variant="outline" className="rounded-full">
                      <Link href="/discover">{t("discover.clearSearch")}</Link>
                    </Button>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
