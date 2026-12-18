import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HERO_DISHES } from "@/content/hero-dishes";
import { getImageResolver } from "@/server/cms/images";
import { HeroStage } from "./hero-stage";

/**
 * §3.3 items 1–6: full-screen cinematic hero — a pinned, scroll-driven showcase of home
 * kitchen dishes (photo now, scrubbed video later) with a 3D ingredient ring, a giant
 * rolling word, the gradient headline, pitch and CTAs. Motion lives in HeroStage.
 */
export async function HeroSection() {
  const t = await getTranslations("home.hero");
  const tb = await getTranslations("brand");
  const img = await getImageResolver();
  // Two balanced lines: split after the comma when there is one, else before the last word.
  const title = t("title");
  const comma = title.indexOf(",");
  const [line1, line2] = comma > 0 ? [title.slice(0, comma + 1), title.slice(comma + 1).trim()] : [title.split(" ").slice(0, -1).join(" "), title.split(" ").pop() ?? ""];
  return (
    <HeroStage
      // Remount on language switch: SplitText rewrites the headline DOM.
      key={title}
      line1={line1}
      line2={line2}
      accent={tb("tagline")}
      labels={{ eyebrow: t("eyebrow"), scroll: t("scrollHint"), listLabel: t("listLabel") }}
      dishes={HERO_DISHES.map((d) => ({
        ...d,
        photo: img(d.photo, `hero-dish-${d.key}`),
        name: t(`dishes.${d.key}.name`),
        word: t(`dishes.${d.key}.word`),
        line: t(`dishes.${d.key}.line`),
      }))}
    >
      <p className="text-base leading-relaxed text-cream-muted max-lg:hidden">{t("subtitle")}</p>
      <div className="flex flex-wrap gap-3 max-lg:justify-center lg:mt-5">
        <Button asChild size="lg" className="h-12 rounded-full bg-saffron px-6 text-base text-night hover:bg-gold-soft">
          <Link href="/discover">
            {t("ctaDiscover")}
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-cream/40 bg-transparent px-6 text-base text-cream hover:bg-cream/10 hover:text-cream">
          <Link href="/become-a-chef">
            <ChefHat data-icon="inline-start" />
            {t("ctaChef")}
          </Link>
        </Button>
      </div>
    </HeroStage>
  );
}
