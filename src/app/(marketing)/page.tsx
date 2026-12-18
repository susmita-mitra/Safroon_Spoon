import { getTranslations } from "next-intl/server";
import { HeroSection } from "@/components/marketing/hero-section";
import { IntroCurtain } from "@/components/marketing/intro-curtain";
import { DishMarqueeSection } from "@/components/marketing/dish-marquee-section";
import { StorySection } from "@/components/marketing/story-section";
import { CollectionsSection } from "@/components/marketing/collections-section";
import { DiscoverySection, type Craving } from "@/components/marketing/discovery-section";
import { CateringSection } from "@/components/marketing/catering-section";
import { HowItWorksSection } from "@/components/marketing/how-it-works-section";
import { DeliverySection } from "@/components/marketing/delivery-section";
import { TrustSection } from "@/components/marketing/trust-section";
import { ChefInviteSection } from "@/components/marketing/chef-invite-section";
import { FinalCtaSection } from "@/components/marketing/final-cta-section";
import { CRAVINGS, STORY_CHAPTERS } from "@/content/home";
import { CRAVING_PHOTOS, STORY_PHOTOS } from "@/content/site-photos";
import { getImageResolver } from "@/server/cms/images";

/** Cinematic homepage — the 15 elements of spec §3.3 (footer comes from the layout). */
export default async function HomePage() {
  const t = await getTranslations("home");
  const img = await getImageResolver();
  const chapters = STORY_CHAPTERS.map((k) => ({
    key: k,
    title: t(`story.chapters.${k}.title`),
    body: t(`story.chapters.${k}.body`),
    photo: img(STORY_PHOTOS[k].src),
  }));
  const cravings: Craving[] = CRAVINGS.map((k) => ({
    key: k,
    label: t(`discovery.cravings.${k}.label`),
    body: t(`discovery.cravings.${k}.body`),
    query: t(`discovery.cravings.${k}.query`),
    photo: img(CRAVING_PHOTOS[k].src),
  }));

  return (
    <>
      <IntroCurtain tagline={t("hero.eyebrow")} />
      <HeroSection />
      <DishMarqueeSection />
      <StorySection eyebrow={t("story.eyebrow")} title={t("story.title")} chapters={chapters} />
      <CollectionsSection />
      <DiscoverySection
        eyebrow={t("discovery.eyebrow")}
        title={t("discovery.title")}
        prompt={t("discovery.prompt")}
        cta={t("discovery.cta")}
        cravings={cravings}
      />
      <CateringSection />
      <HowItWorksSection />
      <DeliverySection />
      <TrustSection />
      <ChefInviteSection />
      <FinalCtaSection />
    </>
  );
}
