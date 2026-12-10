import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, CalendarCheck, ClipboardList, Info, MessagesSquare, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { PageHero } from "@/components/layout/page-hero";
import { RevealGrid } from "@/components/motion/reveal-grid";
import { SITE_PHOTOS } from "@/content/site-photos";
import { formatPrice, localized } from "@/features/marketplace/format";
import { intlLocale } from "@/features/catering/components/catering-views";
import { listCateringKitchens } from "@/server/catering/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catering.public");
  return { title: t("metaTitle"), description: t("subtitle") };
}

/** /catering — kitchens that take event catering, their packages, and how a quote works. */
export default async function CateringPage() {
  const [t, tc, locale, intl] = await Promise.all([getTranslations("catering.public"), getTranslations("catering"), getLocale(), intlLocale()]);
  const kitchens = await listCateringKitchens();
  const photo = SITE_PHOTOS.catering;
  const steps = [
    { icon: ClipboardList, title: t("step1Title"), body: t("step1Body") },
    { icon: MessagesSquare, title: t("step2Title"), body: t("step2Body") },
    { icon: CalendarCheck, title: t("step3Title"), body: t("step3Body") },
  ];
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} subtitle={t("subtitle")} photo={photo.src} credit={photo}>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="rounded-full bg-gold px-6 text-ink hover:bg-gold-soft">
            <Link href="#kitchens">{t("browse")}<ArrowRight aria-hidden className="size-4" /></Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full border-gold/60 bg-transparent px-6 text-cream hover:bg-white/10 hover:text-cream">
            <Link href="/app/catering-requests">{t("myRequests")}</Link>
          </Button>
        </div>
      </PageHero>

      <Container className="space-y-16 py-14">
        <section aria-labelledby="how-h">
          <h2 id="how-h" className="font-display text-display-sm text-primary">{t("howTitle")}</h2>
          <RevealGrid className="mt-6 grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="relative overflow-hidden rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
                <span aria-hidden className="absolute -top-4 -right-2 font-display text-8xl text-gold/20">{i + 1}</span>
                <s.icon aria-hidden className="size-7 text-brand" />
                <h3 className="mt-4 font-display text-xl text-primary">{s.title}</h3>
                <p className="mt-2 text-sm text-foreground/80">{s.body}</p>
              </li>
            ))}
          </RevealGrid>
          <p className="mt-5 inline-flex items-start gap-2 rounded-2xl border border-dashed border-gold/60 px-4 py-3 text-sm text-foreground/80">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />{t("simulatedNote")}
          </p>
        </section>

        <section id="kitchens" aria-labelledby="kitchens-h" className="scroll-mt-28">
          <h2 id="kitchens-h" className="font-display text-display-sm text-primary">{t("kitchensTitle")}</h2>
          {kitchens === undefined ? (
            <p role="status" className="mt-6 text-foreground/75">{t("unavailable")}</p>
          ) : kitchens.length ? (
            <RevealGrid className="mt-6 grid gap-6 lg:grid-cols-2">
              {kitchens.map((k) => (
                <li key={k.id} className="flex flex-col rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border transition-[box-shadow,--tw-ring-color] hover:shadow-lift hover:ring-gold/70">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-2xl text-primary"><Link href={`/chefs/${k.slug}`} className="hover:underline">{k.name}</Link></h3>
                      {k.tagline ? <p className="mt-1 text-sm text-foreground/75">{k.tagline}</p> : null}
                    </div>
                    <p className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-semibold">
                      <Users aria-hidden className="size-3.5" />{t("guests", { min: k.profile.minGuests, max: k.profile.maxGuests })}
                    </p>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {[k.city, t("lead", { days: k.profile.leadDays })].filter(Boolean).join(" · ")}
                  </p>
                  {k.profile.eventTypes.length ? (
                    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t("events")}>
                      {k.profile.eventTypes.map((e) => <li key={e} className="rounded-full border border-gold/50 px-2.5 py-0.5 text-xs">{tc(`eventTypes.${e}`)}</li>)}
                    </ul>
                  ) : null}
                  {k.packages.length ? (
                    <ul className="mt-5 space-y-3">
                      {k.packages.map((p) => (
                        <li key={p.id} className="rounded-2xl bg-muted/60 p-4">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="font-semibold text-foreground">{localized(locale, p.name, p.nameBn)}</p>
                            <p className="text-sm font-bold text-brand">{t("perPerson", { price: formatPrice(p.pricePerPersonMinor, p.currency, intl) })}</p>
                          </div>
                          {p.items.length ? <p className="mt-1 text-sm text-foreground/75">{p.items.join(" · ")}</p> : null}
                          <Link href={`/catering/request?kitchen=${k.slug}&package=${p.id}`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline">
                            {t("requestPackage")}<span className="sr-only"> — {localized(locale, p.name, p.nameBn)}</span><ArrowRight aria-hidden className="size-3.5" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-5 text-sm text-muted-foreground">{t("noPackages")}</p>
                  )}
                  <div className="mt-auto pt-6">
                    <Button asChild size="lg" className="rounded-full px-6">
                      <Link href={`/catering/request?kitchen=${k.slug}`}>{t("request")}<span className="sr-only"> — {k.name}</span></Link>
                    </Button>
                  </div>
                </li>
              ))}
            </RevealGrid>
          ) : (
            <div className="mt-6 rounded-3xl border border-dashed border-border p-10 text-center">
              <p className="font-display text-xl text-primary">{t("noneTitle")}</p>
              <p className="mx-auto mt-2 max-w-md text-foreground/75">{t("noneBody")}</p>
              <Button asChild size="lg" variant="outline" className="mt-6 rounded-full px-6"><Link href="/chefs">{t("seeKitchens")}</Link></Button>
            </div>
          )}
        </section>
      </Container>
    </>
  );
}
