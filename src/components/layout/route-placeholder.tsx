import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Construction } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "./container";
import { PageHero } from "./page-hero";
import { SITE_PHOTOS } from "@/content/site-photos";

/**
 * Honest placeholder for routes scheduled in later phases: keeps every nav link
 * working (no 404s) without pretending the feature exists — in the luxe page style.
 */
export async function RoutePlaceholder({ pageKey, phase }: { pageKey: string; phase: number }) {
  const t = await getTranslations();
  const page = t(`pages.${pageKey}` as never);
  return (
    <>
      <PageHero eyebrow={t("placeholder.eyebrow")} title={t("placeholder.title", { page })} subtitle={t("placeholder.body")} photo={SITE_PHOTOS["story-share"].src} credit={SITE_PHOTOS["story-share"]} />
      <section className="bg-background py-16">
        <Container className="max-w-2xl text-center">
          <Construction aria-hidden className="mx-auto size-10 text-brand" />
          <p className="mt-4 text-sm font-semibold text-muted-foreground">{t("placeholder.phase", { phase })}</p>
          <Button asChild size="lg" variant="outline" className="mt-8 rounded-full px-6">
            <Link href="/">{t("common.backHome")}</Link>
          </Button>
        </Container>
      </section>
    </>
  );
}
