import type { Metadata } from "next";
import Form from "next/form";
import { getLocale, getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Container, Eyebrow } from "@/components/layout/container";
import { RevealGrid } from "@/components/motion/reveal-grid";
import { SplitHeadline } from "@/components/motion/split-headline";
import { SpiceField } from "@/components/three/spice-field";
import { KitchenCard } from "@/features/marketplace/components/kitchen-card";
import { localized } from "@/features/marketplace/format";
import { getFacets, listKitchens } from "@/server/catalog/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("market.chefs");
  return { title: t("title"), description: t("subtitle") };
}

const params = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  cuisine: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(40).optional().catch(undefined),
});

export default async function ChefsPage({ searchParams }: PageProps<"/chefs">) {
  const raw = await searchParams;
  const { q, cuisine } = params.parse({
    q: typeof raw.q === "string" ? raw.q : undefined,
    cuisine: typeof raw.cuisine === "string" ? raw.cuisine : undefined,
  });
  const [t, locale, facets, kitchens] = await Promise.all([
    getTranslations("market"),
    getLocale(),
    getFacets(),
    listKitchens({ q: q || undefined, cuisine, limit: 48 }),
  ]);

  if (!facets || !kitchens) {
    return (
      <Container className="pt-32 pb-24 text-center">
        <p role="status" className="text-lg text-muted-foreground">{t("unavailable")}</p>
      </Container>
    );
  }
  const cuisineNames = Object.fromEntries(facets.cuisines.map((c) => [c.key, localized(locale, c.nameEn, c.nameBn)]));
  const palettes = Object.fromEntries(facets.cuisines.map((c) => [c.key, c.palette ?? []]));

  return (
    <>
      <section className="relative overflow-hidden bg-secondary pt-28 pb-12 lg:pt-36">
        <SpiceField className="opacity-60" />
        <Container className="relative">
          <Eyebrow>{t("chefs.eyebrow")}</Eyebrow>
          <SplitHeadline as="h1" onScroll={false} className="mt-3 font-display text-display-lg text-primary">{t("chefs.title")}</SplitHeadline>
          <p className="mt-3 max-w-2xl text-lg text-foreground/75">{t("chefs.subtitle")}</p>
          <Form action="/chefs" role="search" className="mt-8 flex max-w-3xl flex-wrap gap-2">
            <label htmlFor="chefs-q" className="sr-only">{t("chefs.searchLabel")}</label>
            <div className="relative min-w-60 flex-1">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
              <input
                id="chefs-q"
                name="q"
                type="search"
                defaultValue={q ?? ""}
                maxLength={100}
                placeholder={t("chefs.searchPlaceholder")}
                className="h-12 w-full rounded-full border border-input bg-card pr-4 pl-12 text-base shadow-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              />
            </div>
            <label htmlFor="chefs-cuisine" className="sr-only">{t("filters.cuisine")}</label>
            <select
              id="chefs-cuisine"
              name="cuisine"
              defaultValue={cuisine ?? ""}
              className="h-12 rounded-full border border-input bg-card px-4 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <option value="">{t("chefs.allCuisines")}</option>
              {facets.cuisines.map((c) => (
                <option key={c.key} value={c.key}>{cuisineNames[c.key]}</option>
              ))}
            </select>
            <Button type="submit" size="lg" className="h-12 rounded-full px-6 text-base">
              {t("discover.searchButton")}
            </Button>
          </Form>
        </Container>
      </section>

      <Container className="py-14">
        <h2 className="font-display text-display-sm text-primary" aria-live="polite">
          {t("chefs.count", { count: kitchens.total })}
        </h2>
        {kitchens.items.length ? (
          <RevealGrid className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {kitchens.items.map((k) => (
              <li key={k.slug}>
                <KitchenCard kitchen={k} palette={palettes[k.cuisineTags[0] ?? ""]} cuisineNames={cuisineNames} />
              </li>
            ))}
          </RevealGrid>
        ) : (
          <p role="status" className="mt-8 rounded-3xl border border-dashed border-border p-10 text-center text-foreground/75">
            {t("chefs.none")}
          </p>
        )}
      </Container>
    </>
  );
}
