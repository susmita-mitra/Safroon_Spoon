import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/layout/info-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("info.becomeAChef");
  return { title: (await getTranslations("pages"))("becomeAChef"), description: t("intro") };
}

export default function BecomeAChefPage() {
  return <InfoPage page="becomeAChef" photo="chef-invite" sectionCount={5} ctas={[{ href: "/register", key: "register" }, { href: "/pricing", key: "pricing", variant: "outline" }]} />;
}
