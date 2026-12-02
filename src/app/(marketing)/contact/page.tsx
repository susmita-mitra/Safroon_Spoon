import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RoutePlaceholder } from "@/components/layout/route-placeholder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("contact") };
}

/** Planned for Phase 2 — see TASKS.md. */
export default function ContactPage() {
  return <RoutePlaceholder pageKey="contact" phase={2} />;
}
