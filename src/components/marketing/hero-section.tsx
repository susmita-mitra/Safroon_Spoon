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
  // Highlight the last word of the headline in saffron (works in both languages: split on spaces).
  const words = t("title").split(" ");
  const lastWord = words.pop() ?? "";
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-night bg-[linear-gradient(160deg,var(--color-night-2)_0%,var(--color-night)_55%,#08170f_100%)] pt-20 lg:pt-24"
    >
      {/* Saffron light pool behind the photos + a faint chilli glow low on the left. */}
      <div
        aria-hidden
        className="absolute top-[12%] right-[-12%] -z-10 size-[75vmax] rounded-full bg-[radial-gradient(closest-side,rgb(245_178_61/0.35),transparent)] lg:right-[-6%] lg:size-[58vmax]"
      />
      <div
        aria-hidden
        className="absolute bottom-[-20%] left-[-15%] -z-10 size-[50vmax] rounded-full bg-[radial-gradient(closest-side,rgb(224_83_42/0.18),transparent)]"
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
            className="font-bengali-display text-[22vw] leading-none font-bold whitespace-nowrap text-cream/[0.05] select-none"
          >
            খাইখাই · খেতে ভালোবাসি
          </p>
        }
      />
      <Container className="relative flex flex-1 flex-col justify-start pt-8 pb-[46vh] lg:justify-center lg:pt-0 lg:pb-24">
        <div className="max-w-xl lg:max-w-[44%]">
          <Reveal start="top bottom" stagger={0.1}>
            <Eyebrow className="mb-5 text-saffron">
              <span data-reveal className="inline-block">{t("eyebrow")}</span>
            </Eyebrow>
          </Reveal>
          <SplitHeadline
            // Remount when the text changes (e.g. language switch): SplitText rewrites the DOM,
            // so React must not try to patch the old split nodes.
            key={t("title")}
            as="h1"
            id="hero-title"
            onScroll={false}
            delay={0.15}
            className="font-display text-display-2xl text-cream"
          >
            {words.join(" ")} <span className="text-saffron">{lastWord}</span>
          </SplitHeadline>
          <Reveal start="top bottom" stagger={0.12} className="mt-6 space-y-8">
            <p data-reveal lang="bn" className="font-bengali-display text-display-sm text-gradient-warm">
              {tb("nameBn")} — {tb("tagline")}
            </p>
            <p data-reveal className="max-w-lg text-lg leading-relaxed text-cream-muted">
              {t("subtitle")}
            </p>
            <div data-reveal className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 rounded-full bg-saffron px-6 text-base text-night shadow-[0_10px_30px_-10px_rgb(245_178_61/0.7)] hover:bg-saffron/90">
                <Link href="/discover">
                  {t("ctaDiscover")}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-cream/40 bg-white/5 px-6 text-base text-cream backdrop-blur hover:bg-white/10 hover:text-cream">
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
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-xs font-semibold tracking-widest text-cream-muted uppercase lg:flex"
      >
        {t("scrollHint")}
        <ChevronDown aria-hidden className="size-4" />
      </a>
    </section>
  );
}
