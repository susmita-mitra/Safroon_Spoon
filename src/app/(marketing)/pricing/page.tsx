import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/layout/info-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("info.pricing");
  return { title: (await getTranslations("pages"))("pricing"), description: t("intro") };
}

export default function PricingPage() {
  return <InfoPage page="pricing" photo="story-share" sectionCount={4} ctas={[{ href: "/become-a-chef", key: "chef" }]} />;
}
