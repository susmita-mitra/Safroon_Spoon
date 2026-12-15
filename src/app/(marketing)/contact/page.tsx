import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/layout/info-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("info.contact");
  return { title: (await getTranslations("pages"))("contact"), description: t("intro") };
}

export default function ContactPage() {
  return <InfoPage page="contact" photo="hero-b" sectionCount={3} ctas={[{ href: "/app/orders", key: "orders" }, { href: "/app/ai-assistant", key: "assistant", variant: "outline" }]} />;
}
