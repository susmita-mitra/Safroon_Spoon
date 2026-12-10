import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DISH_PHOTOS } from "@/content/dish-photos";
import { HeroStage } from "./hero-stage";

/**
 * §3.3 items 1–6: full-screen hero — brand, real food photography on a rotating
 * plate over a 3D spice layer, a big editorial headline, CTAs. Motion lives in HeroStage.
 */
export async function HeroSection() {
  const t = await getTranslations("home.hero");
  const tb = await getTranslations("brand");
  const words = t("title").split(" ");
  const last = words.pop() ?? "";
  return (
    <HeroStage
      // Remount on language switch: SplitText rewrites the headline DOM.
      key={t("title")}
      line1={words.join(" ")}
      line2={last}
      accent={tb("tagline")}
      plateSrc={DISH_PHOTOS["lamb-mandi"].src}
      labels={{ topLeft: t("eyebrow"), topRight: t("cities"), bottomLeft: t("chapter"), scroll: t("scrollHint") }}
    >
      <p className="text-lg leading-relaxed text-night">{t("subtitle")}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild size="lg" className="h-12 rounded-full bg-night px-6 text-base text-cream hover:bg-night-2">
          <Link href="/discover">
            {t("ctaDiscover")}
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-night/40 bg-transparent px-6 text-base text-night hover:bg-night/10 hover:text-night">
          <Link href="/become-a-chef">
            <ChefHat data-icon="inline-start" />
            {t("ctaChef")}
          </Link>
        </Button>
      </div>
    </HeroStage>
  );
}
