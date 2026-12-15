import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { PageHero } from "@/components/layout/page-hero";
import { SITE_PHOTOS } from "@/content/site-photos";
import { DemoButtons } from "@/features/demo/demo-buttons";
import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("demo");
  return { title: t("title"), description: t("intro") };
}

/** /demo — one-click sign-in as a synthetic demo customer or demo chef (when enabled by the owner). */
export default async function DemoPage() {
  const t = await getTranslations("demo");
  const enabled = isDemoModeEnabled && isSupabaseConfigured && Boolean(serverEnv.DEMO_PASSWORD);
  const p = SITE_PHOTOS["hero-a"];
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} subtitle={t("intro")} photo={p.src} credit={p} />
      <section className="bg-background py-16">
        <Container className="max-w-3xl space-y-6">
          <ul className="list-disc space-y-2 ps-5 text-lg text-foreground/80">
            <li>{t("point1")}</li>
            <li>{t("point2")}</li>
            <li>{t("point3")}</li>
          </ul>
          {enabled ? <DemoButtons /> : <p role="status" className="rounded-2xl bg-secondary p-5 font-medium">{t("notEnabled")}</p>}
        </Container>
      </section>
    </>
  );
}
