import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Construction } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, Eyebrow } from "./container";

/**
 * Honest placeholder for routes scheduled in later phases: keeps every nav link
 * working (no 404s) without pretending the feature exists.
 */
export async function RoutePlaceholder({ pageKey, phase }: { pageKey: string; phase: number }) {
  const t = await getTranslations();
  const page = t(`pages.${pageKey}` as never);
  return (
    <section className="flex min-h-[80svh] items-center bg-background pt-24 pb-16">
      <Container className="max-w-2xl text-center">
        <Construction aria-hidden className="mx-auto size-12 text-brand" />
        <Eyebrow className="mt-6">{t("placeholder.eyebrow")}</Eyebrow>
        <h1 className="mt-3 font-display text-display-lg text-primary">{t("placeholder.title", { page })}</h1>
        <p className="mt-4 text-lg text-foreground/75">{t("placeholder.body")}</p>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">{t("placeholder.phase", { phase })}</p>
        <Button asChild size="lg" variant="outline" className="mt-8 rounded-full px-6">
          <Link href="/">{t("common.backHome")}</Link>
        </Button>
      </Container>
    </section>
  );
}
