import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion/reveal";
import { SITE_PHOTOS } from "@/content/site-photos";
import { Container } from "./container";
import { PageHero } from "./page-hero";

/**
 * Simple text page for the public info routes (how it works, become a chef, pricing, about,
 * contact). Content lives in messages under `info.<page>`: eyebrow, title, intro, sections[]
 * of {heading, body}, and optional call-to-action links.
 */
export async function InfoPage({
  page,
  photo,
  sectionCount,
  ctas = [],
}: {
  page: "howItWorks" | "becomeAChef" | "pricing" | "about" | "contact";
  photo: keyof typeof SITE_PHOTOS;
  sectionCount: number;
  ctas?: { href: string; key: string; variant?: "default" | "outline" }[];
}) {
  const t = await getTranslations(`info.${page}`);
  const p = SITE_PHOTOS[photo];
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} subtitle={t("intro")} photo={p.src} credit={p} />
      <section className="bg-background py-16">
        <Container className="max-w-5xl">
          <ol className="grid gap-5 md:grid-cols-2">
            {Array.from({ length: sectionCount }, (_, i) => (
              <Reveal as="li" key={i} className={sectionCount % 2 && i === sectionCount - 1 ? "md:col-span-2" : undefined}>
                <article className="h-full rounded-3xl bg-card p-7 shadow-soft ring-1 ring-border transition-shadow duration-300 hover:shadow-lift">
                  <span aria-hidden className="font-display text-4xl text-brand">{String(i + 1).padStart(2, "0")}</span>
                  <h2 className="mt-3 font-display text-2xl text-primary">{t(`s${i + 1}.heading`)}</h2>
                  <p className="mt-3 text-lg leading-relaxed whitespace-pre-line text-foreground/80">{t(`s${i + 1}.body`)}</p>
                </article>
              </Reveal>
            ))}
          </ol>
          {ctas.length ? (
            <div className="mt-12 flex flex-wrap gap-3">
              {ctas.map((c) => (
                <Button key={c.href} asChild size="lg" variant={c.variant ?? "default"} className="rounded-full px-6">
                  <Link href={c.href}>{t(`cta.${c.key}`)}</Link>
                </Button>
              ))}
            </div>
          ) : null}
        </Container>
      </section>
    </>
  );
}
