import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Container, Eyebrow } from "@/components/layout/container";
import { Reveal } from "@/components/motion/reveal";
import { RevealGrid } from "@/components/motion/reveal-grid";
import { ParallaxImage } from "@/components/motion/parallax-image";
import { SplitHeadline } from "@/components/motion/split-headline";
import { COLLECTIONS, SAMPLE_CHEFS } from "@/content/home";
import { localized } from "@/features/marketplace/format";
import { listCuisines } from "@/server/catalog/queries";
import { InteractiveCard } from "./interactive-card";
import Image from "next/image";
import { getImageResolver } from "@/server/cms/images";
import { CUISINE_PHOTOS, KITCHEN_BANNERS, SAMPLE_CHEF_KITCHEN } from "@/content/site-photos";

/** §3.3 item 8 — cultural collections (DB-driven with static fallback) + labelled sample chef profiles. */
export async function CollectionsSection() {
  const img = await getImageResolver();
  const [t, tc, locale, dbCuisines] = await Promise.all([
    getTranslations("home.collections"),
    getTranslations("common"),
    getLocale(),
    listCuisines(),
  ]);
  const bn = locale === "bn";
  const collections = dbCuisines?.length
    ? dbCuisines.map((c) => ({
        key: c.key,
        query: c.key,
        palette: c.palette ?? COLLECTIONS[0].palette,
        name: localized(locale, c.nameEn, c.nameBn),
        note: localized(locale, c.descriptionEn ?? "", c.descriptionBn),
      }))
    : COLLECTIONS.map((c) => ({
        key: c.key,
        query: c.query,
        palette: c.palette,
        name: t(`items.${c.key}.name`),
        note: t(`items.${c.key}.note`),
      }));

  return (
    <section aria-labelledby="collections-title" className="bg-background py-24 lg:py-32">
      <Container>
        <Reveal className="max-w-2xl">
          <div data-reveal>
            <Eyebrow>{t("eyebrow")}</Eyebrow>
          </div>
          <SplitHeadline id="collections-title" className="mt-4 font-display text-display-lg text-primary">
            {t("title")}
          </SplitHeadline>
          <p data-reveal className="mt-4 text-lg text-foreground/75">
            {t("body")}
          </p>
        </Reveal>
      </Container>

      {/* Native horizontal scroll with snap: keyboard, touch and trackpad friendly. */}
      <div className="mt-12">
        <RevealGrid className="flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth px-4 pb-6 sm:px-6 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]">
          {collections.map((c) => (
            <li key={c.key} className="w-60 shrink-0 snap-start sm:w-64">
              <InteractiveCard>
                <Link
                  href={`/discover?cuisine=${c.query}`}
                  className="group block h-full rounded-3xl bg-card p-5 shadow-soft ring-1 ring-border transition-shadow hover:shadow-lift"
                >
                  <div aria-hidden className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-secondary">
                    {CUISINE_PHOTOS[c.key] ? (
                      <div className="absolute inset-0 transition-transform duration-700 ease-out motion-safe:group-hover:scale-110">
                        <ParallaxImage src={img(CUISINE_PHOTOS[c.key].src)} sizes="16rem" className="size-full" amount={8} />
                      </div>
                    ) : null}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />
                  </div>
                  <h3 className="mt-4 font-display text-2xl text-primary">{c.name}</h3>
                  {c.note ? <p className="mt-1 text-sm text-muted-foreground">{c.note}</p> : null}
                </Link>
              </InteractiveCard>
            </li>
          ))}
        </RevealGrid>
      </div>

      <Container className="mt-20">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <h3 className="font-display text-display-md text-primary">{t("chefsTitle")}</h3>
          <p className="max-w-md text-sm text-muted-foreground">{t("chefsNote")}</p>
        </div>
        <Reveal as="ul" className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_CHEFS.map((chef) => {
            const slug = SAMPLE_CHEF_KITCHEN[chef.id];
            const banner = slug ? KITCHEN_BANNERS[slug] : undefined;
            return (
              <li key={chef.id} data-reveal>
                <InteractiveCard>
                  <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl bg-card shadow-soft ring-1 ring-border transition-shadow hover:shadow-lift">
                    <div aria-hidden className="relative aspect-[16/10] overflow-hidden bg-secondary">
                      {banner ? (
                        <Image src={banner.src} alt="" fill sizes="(min-width: 1024px) 20rem, 90vw" className="object-cover transition-transform duration-700 ease-out motion-safe:group-hover:scale-105" />
                      ) : null}
                    </div>
                    <Badge variant="outline" className="absolute top-3 left-3 border-dashed bg-card/90 backdrop-blur">
                      {tc("sample")}
                    </Badge>
                    <div className="flex flex-1 flex-col p-6 pt-5">
                    <h4 className="font-display text-xl text-primary" lang={bn ? "bn" : undefined}>
                      {slug ? (
                        <Link href={`/chefs/${slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                          {bn ? chef.nameBn : chef.name}
                        </Link>
                      ) : bn ? chef.nameBn : chef.name}
                    </h4>
                    <p className="mt-1 text-sm text-foreground/75" lang={bn ? "bn" : undefined}>
                      {bn ? chef.specialtyBn : chef.specialty}
                    </p>
                    <p className="mt-auto flex items-center gap-1.5 pt-5 text-sm text-muted-foreground">
                      <MapPin aria-hidden className="size-4" />
                      {chef.city} · {t(`items.${chef.cuisine}.name`)}
                    </p>
                    </div>
                  </article>
                </InteractiveCard>
              </li>
            );
          })}
        </Reveal>
      </Container>
    </section>
  );
}
