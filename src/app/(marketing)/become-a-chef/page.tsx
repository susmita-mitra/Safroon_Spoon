import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RoutePlaceholder } from "@/components/layout/route-placeholder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("becomeAChef") };
}

/** Planned for Phase 2 — see TASKS.md. */
export default function BecomeAChefPage() {
  return <RoutePlaceholder pageKey="becomeAChef" phase={2} />;
}
