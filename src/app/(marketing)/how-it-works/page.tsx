import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/layout/info-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("info.howItWorks");
  return { title: (await getTranslations("pages"))("howItWorks"), description: t("intro") };
}

export default function HowItWorksPage() {
  return <InfoPage page="howItWorks" photo="story-plan" sectionCount={5} ctas={[{ href: "/discover", key: "discover" }, { href: "/become-a-chef", key: "chef", variant: "outline" }]} />;
}
