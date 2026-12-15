import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/layout/info-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("info.about");
  return { title: (await getTranslations("pages"))("about"), description: t("intro") };
}

export default function AboutPage() {
  return <InfoPage page="about" photo="story-cook" sectionCount={4} ctas={[{ href: "/discover", key: "discover" }]} />;
}
