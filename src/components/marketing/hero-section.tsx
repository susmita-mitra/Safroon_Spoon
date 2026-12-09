import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, ChefHat, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, Eyebrow } from "@/components/layout/container";
import { Reveal } from "@/components/motion/reveal";
import { SplitHeadline } from "@/components/motion/split-headline";
import { SITE_PHOTOS } from "@/content/site-photos";
import { HeroPhotos } from "./hero-photos";
import { HeroParallax } from "./hero-parallax";

/** §3.3 items 1–6: full-screen hero, brand, real food photography over a 3D spice layer, animated headline, CTAs. */
export async function HeroSection() {
  const t = await getTranslations("home.hero");
  const tb = await getTranslations("brand");
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-background pt-20 lg:pt-24"
    >
      {/* Warm light pool behind the visual */}
      <div
        aria-hidden
        className="absolute top-1/4 right-[-10%] -z-10 size-[70vmax] rounded-full bg-[radial-gradient(closest-side,oklch(0.85_0.115_80/0.38),transparent)] lg:right-[-5%] lg:size-[55vmax]"
      />
      <HeroParallax
        visual={
          <HeroPhotos
            className="size-full"
            main={{ src: SITE_PHOTOS["hero-main"].src }}
            accents={[{ src: SITE_PHOTOS["hero-a"].src }, { src: SITE_PHOTOS["hero-b"].src }, { src: SITE_PHOTOS["hero-c"].src }]}
          />
        }
        watermark={
          <p
            lang="bn"
            className="font-bengali-display text-[22vw] leading-none font-bold whitespace-nowrap text-primary/[0.045] select-none"
          >
            খাইখাই · খেতে ভালোবাসি
          </p>
        }
      />
      <Container className="relative flex flex-1 flex-col justify-start pt-8 pb-[46vh] lg:justify-center lg:pt-0 lg:pb-24">
        <div className="max-w-xl lg:max-w-[44%]">
          <Reveal start="top bottom" stagger={0.1}>
            <Eyebrow className="mb-5">
              <span data-reveal className="inline-block">{t("eyebrow")}</span>
            </Eyebrow>
          </Reveal>
          <SplitHeadline
            as="h1"
            id="hero-title"
            onScroll={false}
            delay={0.15}
            className="font-display text-display-2xl text-primary"
          >
            {t("title")}
          </SplitHeadline>
          <Reveal start="top bottom" stagger={0.12} className="mt-6 space-y-8">
            <p data-reveal lang="bn" className="font-bengali-display text-display-sm text-brand">
              {tb("nameBn")} — {tb("tagline")}
            </p>
            <p data-reveal className="max-w-lg text-lg leading-relaxed text-foreground/80">
              {t("subtitle")}
            </p>
            <div data-reveal className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 rounded-full px-6 text-base">
                <Link href="/discover">
                  {t("ctaDiscover")}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full bg-background/60 px-6 text-base backdrop-blur">
                <Link href="/become-a-chef">
                  <ChefHat data-icon="inline-start" />
                  {t("ctaChef")}
                </Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </Container>
      <a
        href="#story"
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-xs font-semibold tracking-widest text-muted-foreground uppercase lg:flex"
      >
        {t("scrollHint")}
        <ChevronDown aria-hidden className="size-4" />
      </a>
    </section>
  );
}
