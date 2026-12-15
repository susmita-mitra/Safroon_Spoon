import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Bike, Info, MapPin, ShoppingBag } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Container, Eyebrow } from "@/components/layout/container";
import { RevealGrid } from "@/components/motion/reveal-grid";
import { SplitHeadline } from "@/components/motion/split-headline";
import { GoldRule } from "@/components/motion/gold-rule";
import { SpiceField } from "@/components/three/spice-field";
import { PlateArt } from "@/components/marketing/plate-art";
import { PhotoBanner } from "@/components/marketing/photo-banner";
import { kitchenBannerFor } from "@/content/site-photos";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import { SaveButton } from "@/features/customers/components/save-button";
import { DishCard } from "@/features/marketplace/components/dish-card";
import { formatClock, formatDuration, isoWeekdayIn, localized, weekdayName, weeklySchedule } from "@/features/marketplace/format";
import { emptyFilters } from "@/features/marketplace/search-params";
import { getFacets, getKitchen, searchDishes, type DishSummary } from "@/server/catalog/queries";
import { getKitchenReviews } from "@/server/orders/queries";
import { getCateringProfile } from "@/server/catering/queries";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "2026-12-09" → "2026-12-10" (calendar date, no time zone involved). */
const nextDay = (isoDate: string) => new Date(Date.parse(`${isoDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export async function generateMetadata({ params }: PageProps<"/chefs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const k = SLUG.test(slug) ? await getKitchen(slug) : null;
  return k ? { title: k.name, description: k.tagline ?? undefined } : {};
}

/** Public kitchen page: only public columns, only active kitchens, only published dishes. */
export default async function KitchenPage({ params }: PageProps<"/chefs/[slug]">) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  const kitchen = await getKitchen(slug);
  if (kitchen === null) notFound();
  const [t, tc, locale] = await Promise.all([getTranslations("market"), getTranslations("common"), getLocale()]);
  if (!kitchen) {
    return (
      <Container className="pt-32 pb-24 text-center">
        <p role="status" className="text-lg text-muted-foreground">{t("unavailable")}</p>
      </Container>
    );
  }
  const intl = INTL_LOCALE[isLocale(locale) ? locale : "en"];
  const banner = kitchenBannerFor(kitchen.slug, kitchen.isSample);
  const [facets, reviews, catering, tcat] = await Promise.all([
    getFacets(), getKitchenReviews(kitchen.slug, kitchen.id), getCateringProfile(kitchen.id), getTranslations("catering.public"),
  ]);
  const tr = await getTranslations("orders.review");
  const tm = await getTranslations("messages");
  const name = (f: { nameEn: string; nameBn: string }) => localized(locale, f.nameEn, f.nameBn);
  const cuisineNames = Object.fromEntries((facets?.cuisines ?? []).map((c) => [c.key, name(c)]));
  const palettes = Object.fromEntries((facets?.cuisines ?? []).map((c) => [c.key, c.palette ?? []]));
  const mainPalette = (palettes[kitchen.cuisineTags[0] ?? ""] ?? []) as string[];
  const schedule = weeklySchedule(kitchen.hours);
  const todayIso = isoWeekdayIn(kitchen.timeZone);
  const date = (d: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

  return (
    <>
      <section className="grain relative isolate overflow-hidden bg-ink pt-28 pb-14 text-cream lg:pt-36">
        <div aria-hidden className="absolute inset-x-0 bottom-0 z-10 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
        {banner ? (
          <>
            <PhotoBanner src={banner.src} />
            {/* Scrim: the text side stays an almost-solid surface (AA contrast for the heading and body text). */}
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink from-45% via-ink/90 to-ink/45 lg:bg-gradient-to-r lg:from-ink lg:from-30% lg:via-ink/85 lg:to-ink/10" />
            {/* Keeps the transparent site header (nav, language switch) readable over the photo. */}
            <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink via-ink/70 to-transparent" />
          </>
        ) : (
          <>
            <div aria-hidden className="absolute -top-10 -right-24 size-80 opacity-80 lg:right-10 lg:size-96">
              {mainPalette.length === 3 ? (
                <PlateArt seed={kitchen.slug} palette={mainPalette as unknown as readonly [string, string, string]} className="size-full" />
              ) : null}
            </div>
            <SpiceField className="opacity-50" />
          </>
        )}
        <Container className="relative">
          <Eyebrow className="text-gold">{t("chefs.eyebrow")}</Eyebrow>
          <GoldRule className="mt-4" />
          <SplitHeadline as="h1" onScroll={false} className="mt-4 max-w-3xl font-display text-display-lg text-cream">{kitchen.name}</SplitHeadline>
          {kitchen.tagline ? <p className="mt-3 max-w-2xl text-lg text-cream-muted">{kitchen.tagline}</p> : null}
          <ul className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-cream-muted">
            <li className="inline-flex items-center gap-1.5"><MapPin aria-hidden className="size-4" />{kitchen.city ?? kitchen.countryCode}</li>
            {kitchen.offersPickup ? <li className="inline-flex items-center gap-1.5"><ShoppingBag aria-hidden className="size-4" />{t("kitchen.pickup")}</li> : null}
            {kitchen.offersDelivery ? <li className="inline-flex items-center gap-1.5"><Bike aria-hidden className="size-4" />{t("kitchen.delivery")}</li> : null}
            {kitchen.defaultLeadMinutes > 0 ? <li>{t("kitchen.leadTime", { duration: formatDuration(kitchen.defaultLeadMinutes, intl) })}</li> : null}
          </ul>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label={t("kitchen.cuisines")}>
            {kitchen.cuisineTags.map((c) => (
              <li key={c} className="rounded-full border border-gold/50 px-3 py-1 text-sm font-semibold text-gold-soft">{cuisineNames[c] ?? c}</li>
            ))}
          </ul>
          {reviews && reviews.count > 0 && reviews.average !== null ? (
            <p className="mt-4 flex items-center gap-2 font-semibold text-cream">
              <span aria-hidden className="text-gold">★</span>
              {tr("summary", { average: new Intl.NumberFormat(intl, { maximumFractionDigits: 1 }).format(reviews.average), count: reviews.count })}
            </p>
          ) : null}
          <div className="mt-6">
            <SaveButton kind="kitchen" slug={kitchen.slug} name={kitchen.name} />
          </div>
          {kitchen.isSample ? (
            <p className="mt-6 inline-flex items-center gap-2 rounded-xl border border-dashed border-gold/40 px-4 py-2 text-sm text-cream-muted">
              <Info aria-hidden className="size-4 shrink-0" /> {t("kitchen.sampleNotice")}
            </p>
          ) : null}
          {banner ? (
            <p className="mt-6 text-xs text-cream-muted">
              {t.rich("kitchen.photoCredit", {
                name: banner.photographer,
                source: banner.source,
                author: (chunks) => <a href={banner.photographerUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream">{chunks}</a>,
                site: (chunks) => <a href={banner.photoUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream">{chunks}</a>,
              })}
            </p>
          ) : null}
          {kitchen.temporarilyClosed ? (
            <p role="status" className="mt-4 rounded-xl bg-warning px-4 py-3 text-sm font-semibold text-warning-foreground">
              {t("kitchen.temporarilyClosed")}
            </p>
          ) : null}
        </Container>
      </section>

      <Container className="grid gap-12 py-14 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="menu-h" className="min-w-0 space-y-10">
          <h2 id="menu-h" className="font-display text-display-md text-primary">{t("kitchen.menu")}</h2>
          <Suspense fallback={<MenuSkeleton label={tc("loading")} />}>
            <KitchenMenu slug={slug} locale={locale} />
          </Suspense>
        </section>

        <section aria-labelledby="reviews-h" className="min-w-0 space-y-5 lg:col-start-1">
          <h2 id="reviews-h" className="font-display text-display-md text-primary">{tr("title_kitchen")}</h2>
          {!reviews ? null : reviews.reviews.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border p-6 text-foreground/75">{tr("none")}</p>
          ) : (
            <ul className="space-y-4">
              {reviews.reviews.map((r) => (
                <li key={r.id} className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{r.reviewerName}</p>
                    <p>
                      <span aria-hidden className="text-brand">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                      <span className="sr-only">{tr("stars", { count: r.rating })}</span>
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {tr("verified")} · {new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", year: "numeric" }).format(new Date(r.createdAt))}
                  </p>
                  {r.body ? <p className="mt-3 text-foreground/85">{r.body}</p> : null}
                  {r.reply ? <p className="mt-3 border-l-2 border-border pl-3 text-sm text-foreground/80">{tr("kitchenReply", { reply: r.reply })}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {catering?.acceptsCatering ? (
            <section aria-labelledby="catering-h" className="grain relative overflow-hidden rounded-3xl bg-ink p-6 text-cream shadow-lift">
              <p className="text-xs font-bold tracking-[0.28em] text-gold uppercase">{tcat("eyebrow")}</p>
              <h2 id="catering-h" className="mt-2 font-display text-xl text-cream">{tcat("kitchenCardTitle")}</h2>
              <p className="mt-2 text-sm text-cream-muted">
                {tcat("guests", { min: catering.minGuests, max: catering.maxGuests })} · {tcat("lead", { days: catering.leadDays })}
              </p>
              <Button asChild size="lg" className="mt-4 rounded-full bg-gold px-6 text-ink hover:bg-gold-soft">
                <Link href={`/catering/request?kitchen=${kitchen.slug}`}>{tcat("request")}</Link>
              </Button>
            </section>
          ) : null}
          {!kitchen.isSample ? (
            <section aria-labelledby="ask-h" className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
              <h2 id="ask-h" className="font-display text-xl text-primary">{tm("askHeading")}</h2>
              <p className="mt-2 text-sm text-foreground/80">{tm("askBlurb")}</p>
              <Button asChild variant="outline" className="mt-4 rounded-full">
                <Link href={`/app/messages/new?kitchen=${kitchen.slug}`}>{tm("askCta")}</Link>
              </Button>
            </section>
          ) : null}
          {kitchen.description || kitchen.story ? (
            <section aria-labelledby="about-h" className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
              <h2 id="about-h" className="font-display text-xl text-primary">{t("kitchen.about")}</h2>
              {kitchen.description ? <p className="mt-3 text-sm leading-relaxed text-foreground/80">{kitchen.description}</p> : null}
              {kitchen.story ? <p className="mt-3 text-sm leading-relaxed text-foreground/80">{kitchen.story}</p> : null}
            </section>
          ) : null}

          <section aria-labelledby="hours-h" className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
            <h2 id="hours-h" className="font-display text-xl text-primary">{t("kitchen.hours")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("kitchen.hoursNote", { city: kitchen.city ?? kitchen.countryCode, timeZone: kitchen.timeZone })}
            </p>
            <table className="mt-4 w-full text-sm">
              <caption className="sr-only">{t("kitchen.hours")}</caption>
              <tbody>
                {schedule.map((day) => (
                  <tr key={day.weekday} className={day.weekday === todayIso ? "font-bold text-foreground" : "text-foreground/80"}>
                    <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                      {weekdayName(day.weekday, intl)}
                      {day.weekday === todayIso ? <span className="ml-1 text-xs text-brand">· {t("kitchen.today")}</span> : null}
                    </th>
                    <td className="py-1.5 text-right tabular-nums">
                      {day.windows.length
                        ? day.windows.map((w) => `${formatClock(w.opens, intl)}–${formatClock(w.closes, intl)}`).join(", ")
                        : <span className="text-muted-foreground">{t("kitchen.closed")}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {kitchen.closures.length ? (
              <div className="mt-4 border-t border-border pt-4">
                <h3 className="text-sm font-bold">{t("kitchen.closures")}</h3>
                <ul className="mt-2 space-y-1 text-sm text-foreground/80">
                  {kitchen.closures.map((c) => (
                    <li key={`${c.startsOn}-${c.endsOn}`}>
                      {c.startsOn === c.endsOn ? date(c.startsOn) : t("kitchen.closureRange", { from: date(c.startsOn), to: date(c.endsOn) })}
                      <span className="text-muted-foreground"> · {t("kitchen.reopens", { date: date(nextDay(c.endsOn)) })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </aside>
      </Container>
    </>
  );
}

async function KitchenMenu({ slug, locale }: { slug: string; locale: string }) {
  const [t, facets, dishes] = await Promise.all([
    getTranslations("market"),
    getFacets(),
    searchDishes(emptyFilters(), { kitchen: slug, pageSize: 48 }),
  ]);
  const name = (f: { nameEn: string; nameBn: string }) => localized(locale, f.nameEn, f.nameBn);
  const dietNames = Object.fromEntries((facets?.dietary ?? []).map((d) => [d.key, name(d)]));
  const palettes = Object.fromEntries((facets?.cuisines ?? []).map((c) => [c.key, c.palette ?? []]));
  const groups = new Map<string, DishSummary[]>();
  for (const d of dishes?.items ?? []) {
    const key = d.category ?? t("kitchen.uncategorised");
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  if (!groups.size) {
    return <p role="status" className="rounded-3xl border border-dashed border-border p-8 text-foreground/75">{t("kitchen.noDishes")}</p>;
  }
  return (
    <>
      {[...groups.entries()].map(([group, items]) => (
        <section key={group} aria-label={group}>
          <h3 className="mb-4 text-sm font-bold tracking-[0.18em] text-brand uppercase">{group}</h3>
          <RevealGrid className="grid gap-5 sm:grid-cols-2">
            {items.map((d) => (
              <li key={d.slug}>
                <DishCard dish={d} palette={d.cuisineKey ? palettes[d.cuisineKey] : undefined} dietaryNames={dietNames} />
              </li>
            ))}
          </RevealGrid>
        </section>
      ))}
    </>
  );
}

/** Streaming fallback for the menu (announced to screen readers, like GridSkeleton). */
function MenuSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">{label}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-64 rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
