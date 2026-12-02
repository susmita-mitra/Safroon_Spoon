import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RoutePlaceholder } from "@/components/layout/route-placeholder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("cateringRequest") };
}

/** Planned for Phase 3 — see TASKS.md. */
export default function CateringRequestPage() {
  return <RoutePlaceholder pageKey="cateringRequest" phase={3} />;
}
