import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { SplitHeadline } from "@/components/motion/split-headline";
import { Reveal } from "@/components/motion/reveal";
import { DISH_PHOTOS } from "@/content/dish-photos";
import { ParallaxGallery } from "./parallax-gallery";

/** §3.3 item 14 — final conversion. */
export async function FinalCtaSection() {
  const t = await getTranslations("home.final");
  return (
    <section aria-labelledby="final-title" className="relative overflow-hidden bg-highlight py-24 text-highlight-foreground lg:py-36">
      <ParallaxGallery photos={Object.values(DISH_PHOTOS).map((p) => p.src).slice(0, 16)} />
      {/* Near-opaque scrim: the photos read as texture, the text keeps AA contrast. */}
      <div aria-hidden className="absolute inset-0 bg-highlight/90" />
      <p
        aria-hidden
        lang="bn"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-bengali-display text-[18vw] leading-none font-bold whitespace-nowrap text-highlight-foreground/[0.07] select-none"
      >
        {t("bnLine")}
      </p>
      <Container className="relative text-center">
        <SplitHeadline id="final-title" className="font-display text-display-2xl">
          {t("title")}
        </SplitHeadline>
        <Reveal className="mt-6">
          <p data-reveal className="mx-auto max-w-xl text-lg">
            {t("body")}
          </p>
          <div data-reveal className="mt-10 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="h-12 rounded-full px-7 text-base">
              <Link href="/discover">{t("ctaDiscover")}</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 rounded-full border-highlight-foreground/30 bg-transparent px-7 text-base text-highlight-foreground hover:bg-highlight-foreground/10"
            >
              <Link href="/become-a-chef">{t("ctaChef")}</Link>
            </Button>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
