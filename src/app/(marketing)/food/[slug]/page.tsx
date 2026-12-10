import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, CalendarClock, ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Container } from "@/components/layout/container";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { AvailabilityBadge } from "@/features/marketplace/components/availability-badge";
import { SaveButton } from "@/features/customers/components/save-button";
import { OrderPanel } from "@/features/orders/components/order-panel";
import { DishCard } from "@/features/marketplace/components/dish-card";
import { MediaReveal } from "@/components/motion/media-reveal";
import { RevealGrid } from "@/components/motion/reveal-grid";
import { SplitHeadline } from "@/components/motion/split-headline";
import { DishVisual } from "@/features/marketplace/components/dish-visual";
import { samplePhotoFor } from "@/content/dish-photos";
import { menuPhotoUrl } from "@/lib/storage";
import {
  formatClock,
  formatDuration,
  formatPrice,
  formatSlot,
  localized,
  weekdayName,
} from "@/features/marketplace/format";
import { emptyFilters } from "@/features/marketplace/search-params";
import { getDish, getFacets, searchDishes } from "@/server/catalog/queries";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function generateMetadata({
  params,
}: PageProps<"/food/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const d = SLUG.test(slug) ? await getDish(slug) : null;
  return d
    ? {
        title: `${d.name} · ${d.kitchen.name}`,
        description: d.description ?? undefined,
      }
    : {};
}

export default async function DishPage({ params }: PageProps<"/food/[slug]">) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  const dish = await getDish(slug);
  if (dish === null) notFound();
  const [t, tc, locale] = await Promise.all([
    getTranslations("market"),
    getTranslations("common"),
    getLocale(),
  ]);
  if (!dish) {
    return (
      <Container className="pt-32 pb-24 text-center">
        <p role="status" className="text-lg text-muted-foreground">
          {t("unavailable")}
        </p>
      </Container>
    );
  }
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const facets = await getFacets();
  const name = localized(locale, dish.name, dish.nameBn);
  const description = localized(
    locale,
    dish.description ?? "",
    dish.descriptionBn,
  );
  const palette = facets?.cuisines.find(
    (c) => c.key === dish.cuisine?.key,
  )?.palette;
  const photo = samplePhotoFor(dish.slug, dish.kitchen.isSample);
  const ownPhoto = !photo && dish.photoPath ? menuPhotoUrl(dish.photoPath) : null;
  const tag = (f: { nameEn: string; nameBn: string }) =>
    localized(locale, f.nameEn, f.nameBn);
  const leadMinutes = dish.preorder
    ? dish.preorder.leadMinutes
    : dish.kitchen.defaultLeadMinutes;
  const list = new Intl.ListFormat(intl, {
    style: "long",
    type: "conjunction",
  });
  const city = dish.kitchen.city ?? dish.kitchen.timeZone;

  return (
    <>
      <div className="grain relative bg-ink pt-24 lg:pt-28">
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
        <Container>
          <nav aria-label={t("dish.breadcrumb")} className="py-4 text-sm">
            <ol className="relative flex flex-wrap items-center gap-1 text-cream-muted">
              <li>
                <Link
                  href="/discover"
                  className="hover:text-cream hover:underline"
                >
                  {t("discover.eyebrow")}
                </Link>
              </li>
              <li aria-hidden>
                <ChevronRight className="size-3.5" />
              </li>
              <li>
                <Link
                  href={`/chefs/${dish.kitchen.slug}`}
                  className="hover:text-cream hover:underline"
                >
                  {dish.kitchen.name}
                </Link>
              </li>
              <li aria-hidden>
                <ChevronRight className="size-3.5" />
              </li>
              <li aria-current="page" className="font-medium text-gold-soft">
                {name}
              </li>
            </ol>
          </nav>
        </Container>
      </div>

      <Container className="grid gap-10 py-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <figure className="lg:sticky lg:top-28 lg:self-start">
          <MediaReveal>
            <DishVisual
              slug={dish.slug}
              palette={palette}
              photo={photo ?? (ownPhoto ? { src: ownPhoto } : null)}
              priority
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="aspect-square rounded-[2rem] shadow-[0_30px_70px_-25px_rgb(11_20_16/0.55)] ring-1 ring-gold/50"
            />
          </MediaReveal>
          <figcaption className="mt-2 text-center text-xs text-muted-foreground">
            {photo
              ? t.rich(
                  photo.match === "exact"
                    ? "dish.photoCredit"
                    : "dish.photoCreditRepresentative",
                  {
                    name: photo.photographer,
                    source: photo.source,
                    author: (chunks) => (
                      <a
                        href={photo.photographerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 hover:text-foreground"
                      >
                        {chunks}
                      </a>
                    ),
                    site: (chunks) => (
                      <a
                        href={photo.photoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 hover:text-foreground"
                      >
                        {chunks}
                      </a>
                    ),
                  },
                )
              : ownPhoto
                ? t("dish.kitchenPhoto")
                : t("dish.illustration")}
          </figcaption>
        </figure>

        <div className="space-y-8">
          <header className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {dish.kitchen.isSample ? (
                <Badge variant="outline" className="border-dashed">
                  {t("card.sample")}
                </Badge>
              ) : null}
              {dish.cuisine ? (
                <Badge variant="secondary">{tag(dish.cuisine)}</Badge>
              ) : null}
              {dish.category ? (
                <Badge variant="secondary">{dish.category}</Badge>
              ) : null}
            </div>
            <SplitHeadline
              as="h1"
              onScroll={false}
              lang={locale === "bn" && dish.nameBn ? "bn" : undefined}
              className="font-display text-display-lg text-primary"
            >
              {name}
            </SplitHeadline>
            {locale !== "bn" && dish.nameBn ? (
              <p lang="bn" className="font-bengali-display text-xl text-brand">
                {dish.nameBn}
              </p>
            ) : null}
            <p className="text-foreground/80">
              {t.rich("dish.fromKitchen", {
                kitchen: dish.kitchen.name,
                link: (chunks) => (
                  <Link
                    href={`/chefs/${dish.kitchen.slug}`}
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {chunks}
                  </Link>
                ),
              })}
              {dish.kitchen.city ? ` · ${dish.kitchen.city}` : ""}
            </p>
            {description ? (
              <p className="max-w-prose text-lg leading-relaxed text-foreground/85">
                {description}
              </p>
            ) : null}
            <SaveButton kind="dish" slug={dish.slug} name={name} />
          </header>

          <section aria-labelledby="variants-h">
            <h2
              id="variants-h"
              className="text-sm font-bold tracking-[0.18em] text-brand uppercase"
            >
              {t("dish.variants")}
            </h2>
            <ul className="mt-3 divide-y divide-border rounded-2xl bg-card ring-1 ring-border">
              {dish.variants.map((v) => (
                <li
                  key={v.name}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <span className="font-medium">
                    {localized(locale, v.name, v.nameBn)}
                  </span>
                  <span className="text-lg font-bold tabular-nums">
                    {formatPrice(v.priceMinor, v.currency, intl)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {dish.portionSize ? (
              <Fact label={t("dish.portion")} value={dish.portionSize} />
            ) : null}
            <Fact
              label={t("dish.serves")}
              value={new Intl.NumberFormat(intl).format(dish.serves)}
            />
            <Fact
              label={t("dish.minQty")}
              value={t("dish.minQtyValue", { count: dish.minQuantity })}
              emphasise={dish.minQuantity > 1}
            />
            <Fact
              label={t("dish.prep")}
              value={formatDuration(dish.prepMinutes, intl)}
            />
            <Fact
              label={t("dish.fulfilment")}
              value={list.format([
                ...(dish.offersPickup ? [t("kitchen.pickup")] : []),
                ...(dish.offersDelivery ? [t("kitchen.delivery")] : []),
              ])}
            />
          </dl>

          <section
            aria-labelledby="ordering-h"
            className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border"
          >
            <h2
              id="ordering-h"
              className="flex items-center gap-2 font-display text-xl text-primary"
            >
              <CalendarClock aria-hidden className="size-5" />{" "}
              {t("dish.ordering")}
            </h2>
            <div className="mt-4">
              <AvailabilityBadge
                availability={dish.availability}
                timeZone={dish.kitchen.timeZone}
                city={city}
                showSlot={false}
              />
            </div>
            {dish.availability.earliest ? (
              <p className="mt-3 text-foreground">
                <span className="text-muted-foreground">
                  {t("dish.earliestSlot")}:{" "}
                </span>
                <strong>
                  {formatSlot(
                    dish.availability.earliest,
                    dish.kitchen.timeZone,
                    intl,
                  )}
                </strong>{" "}
                <span className="text-sm text-muted-foreground">
                  ({t("availability.localTime", { city })})
                </span>
              </p>
            ) : null}
            {dish.availability.status === "sold_out" ? (
              <p className="mt-3 text-foreground/80">{t("dish.soldOutBody")}</p>
            ) : null}
            {dish.availability.status === "closed" ? (
              <p className="mt-3 text-foreground/80">{t("dish.closedBody")}</p>
            ) : null}
            <ul className="mt-4 space-y-1.5 text-sm text-foreground/80">
              {dish.preorder?.cutoffTime ? (
                <li>
                  {t("dish.cutoff", {
                    time: formatClock(dish.preorder.cutoffTime, intl),
                    days: dish.preorder.cutoffDaysBefore,
                  })}
                </li>
              ) : null}
              {leadMinutes > 0 ? (
                <li>
                  {t("dish.leadNotice", {
                    duration: formatDuration(leadMinutes, intl),
                  })}
                </li>
              ) : null}
              {dish.preorder?.allowedWeekdays?.length ? (
                <li>
                  {t("dish.weekdays", {
                    days: list.format(
                      dish.preorder.allowedWeekdays.map((d) =>
                        weekdayName(d, intl),
                      ),
                    ),
                  })}
                </li>
              ) : null}
            </ul>
            <div className="mt-6">
              <OrderPanel dish={dish} />
            </div>
          </section>

          <div className="grid gap-6 sm:grid-cols-2">
            <section aria-labelledby="ingredients-h">
              <h2
                id="ingredients-h"
                className="text-sm font-bold tracking-[0.18em] text-brand uppercase"
              >
                {t("dish.ingredients")}
              </h2>
              {dish.ingredients.length ? (
                <p className="mt-2 text-foreground/85">
                  {list.format(
                    dish.ingredients.map((i) =>
                      localized(locale, i.name, i.nameBn),
                    ),
                  )}
                </p>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  {t("dish.noIngredients")}
                </p>
              )}
            </section>
            <section aria-labelledby="dietary-h">
              <h2
                id="dietary-h"
                className="text-sm font-bold tracking-[0.18em] text-brand uppercase"
              >
                {t("dish.dietary")}
              </h2>
              {dish.dietary.length ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {dish.dietary.map((d) => (
                    <li
                      key={d.key}
                      className="rounded-full bg-secondary px-2.5 py-0.5 text-sm font-medium text-secondary-foreground"
                    >
                      {tag(d)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">—</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                {t("filters.dietaryNote")}
              </p>
            </section>
          </div>

          <section
            aria-labelledby="allergens-h"
            className="rounded-2xl border border-border p-5"
          >
            <h2
              id="allergens-h"
              className="text-sm font-bold tracking-[0.18em] text-brand uppercase"
            >
              {t("dish.allergens")}
            </h2>
            {dish.allergens.length ? (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {dish.allergens.map((a) => (
                  <li
                    key={a.key}
                    className="rounded-full bg-warning px-2.5 py-0.5 text-sm font-semibold text-warning-foreground"
                  >
                    {tag(a)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-foreground/80">
                {t("dish.noAllergens")}
              </p>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
              <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />{" "}
              {t("dish.allergenWarning")}
            </p>
          </section>
        </div>
      </Container>

      <Suspense fallback={<MoreSkeleton label={tc("loading")} />}>
        <MoreFromKitchen
          kitchenSlug={dish.kitchen.slug}
          kitchenName={dish.kitchen.name}
          currentSlug={dish.slug}
          locale={locale}
        />
      </Suspense>
    </>
  );
}

async function MoreFromKitchen({
  kitchenSlug,
  kitchenName,
  currentSlug,
  locale,
}: {
  kitchenSlug: string;
  kitchenName: string;
  currentSlug: string;
  locale: string;
}) {
  const [t, facets, more] = await Promise.all([
    getTranslations("market"),
    getFacets(),
    searchDishes(emptyFilters(), { kitchen: kitchenSlug, pageSize: 5 }),
  ]);
  const others = (more?.items ?? [])
    .filter((d) => d.slug !== currentSlug)
    .slice(0, 4);
  if (!others.length) return null;
  const palettes = Object.fromEntries(
    (facets?.cuisines ?? []).map((c) => [c.key, c.palette ?? []]),
  );
  const dietNames = Object.fromEntries(
    (facets?.dietary ?? []).map((d) => [
      d.key,
      localized(locale, d.nameEn, d.nameBn),
    ]),
  );
  return (
    <section
      aria-labelledby="more-h"
      className="border-t border-border bg-background py-14"
    >
      <Container>
        <h2 id="more-h" className="font-display text-display-sm text-primary">
          {t("dish.moreFromKitchen", { kitchen: kitchenName })}
        </h2>
        <RevealGrid className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((d) => (
            <li key={d.slug}>
              <DishCard
                dish={d}
                palette={d.cuisineKey ? palettes[d.cuisineKey] : undefined}
                dietaryNames={dietNames}
              />
            </li>
          ))}
        </RevealGrid>
      </Container>
    </section>
  );
}

/** Streaming fallback for "more from this kitchen" (announced to screen readers, like GridSkeleton). */
function MoreSkeleton({ label }: { label: string }) {
  return (
    <section
      className="border-t border-border bg-background py-14"
      aria-busy="true"
    >
      <p role="status" className="sr-only">
        {label}
      </p>
      <Container>
        <Skeleton className="h-8 w-64" />
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-64 rounded-3xl" />
          ))}
        </div>
      </Container>
    </section>
  );
}

function Fact({
  label,
  value,
  emphasise = false,
}: {
  label: string;
  value: string;
  emphasise?: boolean;
}) {
  return (
    <div
      className={
        emphasise
          ? "rounded-2xl bg-muted p-4 ring-2 ring-brand"
          : "rounded-2xl bg-muted p-4"
      }
    >
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold text-foreground">{value}</dd>
    </div>
  );
}
