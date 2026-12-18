import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroStage } from "./hero-stage";

const CHAPTERS = ["story", "collections", "discovery", "catering", "how", "trust", "chef"] as const;

/**
 * §3.3 items 1–6: full-screen cinematic hero — a 3D chicken burger, pizza and sushi
 * floating around a big gradient headline, the pitch and CTAs in a glass card, chapter links.
 * Motion lives in HeroStage.
 */
export async function HeroSection() {
  const t = await getTranslations("home.hero");
  const tc = await getTranslations("home.city");
  const tb = await getTranslations("brand");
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
      labels={{ eyebrow: t("eyebrow"), cities: t("cities"), scroll: t("scrollHint"), chaptersLabel: tc("chaptersLabel") }}
      chapters={CHAPTERS.map((k) => ({ href: `#${k}-title`, label: tc(`chapters.${k}`) }))}
    >
      <p className="text-base leading-relaxed text-cream-muted">{t("subtitle")}</p>
      <div className="mt-5 flex flex-wrap gap-3">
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
