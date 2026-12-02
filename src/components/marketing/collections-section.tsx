import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Container, Eyebrow } from "@/components/layout/container";
import { Reveal } from "@/components/motion/reveal";
import { COLLECTIONS, SAMPLE_CHEFS } from "@/content/home";
import { readableTextOn } from "@/lib/color";
import { InteractiveCard } from "./interactive-card";
import { PlateArt } from "./plate-art";

/** §3.3 item 8 — cultural collections + (clearly labelled) sample chef profiles. */
export async function CollectionsSection() {
  const t = await getTranslations("home.collections");
  const tc = await getTranslations("common");
  const locale = await getLocale();
  const bn = locale === "bn";

  return (
    <section aria-labelledby="collections-title" className="bg-background py-24 lg:py-32">
      <Container>
        <Reveal className="max-w-2xl">
          <div data-reveal>
            <Eyebrow>{t("eyebrow")}</Eyebrow>
          </div>
          <h2 data-reveal id="collections-title" className="mt-4 font-display text-display-lg text-primary">
            {t("title")}
          </h2>
          <p data-reveal className="mt-4 text-lg text-foreground/75">
            {t("body")}
          </p>
        </Reveal>
      </Container>

      {/* Native horizontal scroll with snap: keyboard, touch and trackpad friendly. */}
      <div className="mt-12">
        <ul
          className="flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth px-4 pb-6 sm:px-6 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]"
        >
          {COLLECTIONS.map((c) => (
            <li key={c.key} className="w-60 shrink-0 snap-start sm:w-64">
              <InteractiveCard>
                <Link
                  href={`/discover?cuisine=${c.query}`}
                  className="group block h-full rounded-3xl bg-card p-5 shadow-soft ring-1 ring-border transition-shadow hover:shadow-lift"
                >
                  <PlateArt
                    seed={c.key}
                    palette={c.palette}
                    className="mx-auto aspect-square w-full transition-transform duration-slow ease-brand-out group-hover:rotate-12"
                  />
                  <h3 className="mt-4 font-display text-2xl text-primary">{t(`items.${c.key}.name`)}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t(`items.${c.key}.note`)}</p>
                </Link>
              </InteractiveCard>
            </li>
          ))}
        </ul>
      </div>

      <Container className="mt-20">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <h3 className="font-display text-display-md text-primary">{t("chefsTitle")}</h3>
          <p className="max-w-md text-sm text-muted-foreground">{t("chefsNote")}</p>
        </div>
        <Reveal as="ul" className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_CHEFS.map((chef) => {
            const palette = COLLECTIONS.find((c) => c.key === chef.cuisine)?.palette ?? COLLECTIONS[0].palette;
            return (
              <li key={chef.id} data-reveal>
                <InteractiveCard>
                  <article className="flex h-full flex-col rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
                    <div className="flex items-center justify-between">
                      <span
                        aria-hidden
                        className="grid size-12 place-items-center rounded-full font-display text-lg font-semibold"
                        style={{ background: palette[0], color: readableTextOn(palette[0]) }}
                      >
                        {chef.initials}
                      </span>
                      <Badge variant="outline" className="border-dashed">
                        {tc("sample")}
                      </Badge>
                    </div>
                    <h4 className="mt-5 font-display text-xl text-primary" lang={bn ? "bn" : undefined}>
                      {bn ? chef.nameBn : chef.name}
                    </h4>
                    <p className="mt-1 text-sm text-foreground/75" lang={bn ? "bn" : undefined}>
                      {bn ? chef.specialtyBn : chef.specialty}
                    </p>
                    <p className="mt-auto flex items-center gap-1.5 pt-5 text-sm text-muted-foreground">
                      <MapPin aria-hidden className="size-4" />
                      {chef.city} · {t(`items.${chef.cuisine}.name`)}
                    </p>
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
