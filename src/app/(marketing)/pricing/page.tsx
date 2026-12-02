import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RoutePlaceholder } from "@/components/layout/route-placeholder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("pricing") };
}

/** Planned for Phase 2 — see TASKS.md. */
export default function PricingPage() {
  return <RoutePlaceholder pageKey="pricing" phase={2} />;
}
