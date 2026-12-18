import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, Eyebrow } from "@/components/layout/container";
import { Reveal } from "@/components/motion/reveal";
import { SplitHeadline } from "@/components/motion/split-headline";
import { SITE_PHOTOS } from "@/content/site-photos";
import { getImageResolver } from "@/server/cms/images";
import { PhotoBanner } from "./photo-banner";

/** §3.3 item 10 — catering promotion. */
export async function CateringSection() {
  const img = await getImageResolver();
  const t = await getTranslations("home.catering");
  const events = t.raw("events") as string[];
  return (
    <section aria-labelledby="catering-title" className="relative overflow-hidden bg-surface-inverse py-24 text-surface-inverse-foreground lg:py-32">
      {/* Event photo with a dark scrim so the light text keeps AA contrast. */}
      <PhotoBanner src={img(SITE_PHOTOS.catering.src)} priority={false} />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-surface-inverse from-35% via-surface-inverse/90 to-surface-inverse/45" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 size-[36rem] rounded-full bg-[radial-gradient(closest-side,rgb(245_178_61/0.22),transparent)]" />
      <Container className="relative">
        <div className="max-w-2xl">
          <Eyebrow className="text-highlight">{t("eyebrow")}</Eyebrow>
          <SplitHeadline id="catering-title" className="mt-4 font-display text-display-xl">
            {t("title")}
          </SplitHeadline>
          <Reveal className="mt-6 space-y-8">
            <p data-reveal className="text-lg text-surface-inverse-foreground/80">
              {t("body")}
            </p>
            <ul data-reveal className="flex flex-wrap gap-2" aria-label={t("eyebrow")}>
              {events.map((e) => (
                <li key={e} className="rounded-full border border-white/20 px-4 py-2 text-sm">
                  {e}
                </li>
              ))}
            </ul>
            <div data-reveal className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 rounded-full bg-highlight px-6 text-base text-highlight-foreground hover:bg-highlight/90">
                <Link href="/catering/request">
                  {t("cta")}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="h-12 rounded-full px-6 text-base text-surface-inverse-foreground hover:bg-white/10 hover:text-surface-inverse-foreground"
              >
                <Link href="/catering">{t("secondary")}</Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
