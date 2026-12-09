import { getTranslations } from "next-intl/server";
import { BadgeCheck, ClipboardCheck, MessageSquareQuote, Tags, Wheat } from "lucide-react";
import { Container, Eyebrow } from "@/components/layout/container";
import { Reveal } from "@/components/motion/reveal";
import { SplitHeadline } from "@/components/motion/split-headline";
import { TRUST_PILLARS } from "@/content/home";

const ICONS = { reviews: BadgeCheck, allergens: Wheat, compliance: ClipboardCheck, labels: Tags } as const;

/**
 * §3.3 item 12 — trust & verified reviews. There are no completed orders yet, so
 * the review area is an honest empty state rather than invented testimonials.
 */
export async function TrustSection() {
  const t = await getTranslations("home.trust");
  return (
    <section aria-labelledby="trust-title" className="relative overflow-hidden bg-night bg-[linear-gradient(170deg,var(--color-night-2),var(--color-night))] py-24 lg:py-32">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/3 size-[40rem] rounded-full bg-[radial-gradient(closest-side,rgb(245_178_61/0.16),transparent)]" />
      <Container className="relative">
        <Reveal className="max-w-2xl">
          <div data-reveal>
            <Eyebrow className="text-saffron">{t("eyebrow")}</Eyebrow>
          </div>
          <SplitHeadline id="trust-title" className="mt-4 font-display text-display-lg text-cream">
            {t("title")}
          </SplitHeadline>
        </Reveal>
        <Reveal as="ul" className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((k) => {
            const Icon = ICONS[k];
            return (
              <li key={k} data-reveal className="rounded-3xl bg-card p-7 shadow-soft ring-1 ring-border">
                <Icon aria-hidden className="size-7 text-brand" />
                <h3 className="mt-5 font-display text-xl text-primary">{t(`pillars.${k}.title`)}</h3>
                <p className="mt-2 text-foreground/75">{t(`pillars.${k}.body`)}</p>
              </li>
            );
          })}
        </Reveal>
        <div className="mt-12 flex flex-col items-start gap-4 rounded-3xl border border-dashed border-cream/30 p-8 sm:flex-row sm:items-center">
          <MessageSquareQuote aria-hidden className="size-10 shrink-0 text-saffron" />
          <div>
            <h3 className="font-display text-xl text-cream">{t("reviewsTitle")}</h3>
            <p className="mt-1 max-w-2xl text-cream-muted">{t("reviewsEmpty")}</p>
          </div>
        </div>
      </Container>
    </section>
  );
}
