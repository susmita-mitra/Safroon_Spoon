import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import type { SitePhoto } from "@/content/site-photos";
import { Container } from "@/components/layout/container";
import { PhotoBanner } from "@/components/marketing/photo-banner";
import { GoldRule } from "@/components/motion/gold-rule";
import { SplitHeadline } from "@/components/motion/split-headline";
import { cn } from "@/lib/utils";

/**
 * "Emerald & Gold luxe" page header: near-black emerald with an optional real photo
 * slowly settling behind (GSAP), a scrim that keeps every text pair AA, film grain,
 * a gold eyebrow, a gold rule that draws in, and a word-by-word headline.
 */
export async function PageHero({
  eyebrow,
  title,
  subtitle,
  photo,
  credit,
  children,
  className,
  lang,
}: {
  eyebrow: string;
  title: string;
  subtitle?: ReactNode;
  photo?: string | null;
  /** The photo's licence credit (Unsplash / Pexels), shown small under the hero copy. */
  credit?: SitePhoto | null;
  children?: ReactNode;
  className?: string;
  lang?: string;
}) {
  return (
    <section className={cn("grain relative isolate overflow-hidden bg-ink pt-28 pb-14 text-cream lg:pt-36 lg:pb-20", className)}>
      {photo ? (
        <>
          <PhotoBanner src={photo} className="opacity-45" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-ink from-25% via-ink/85 to-ink/40" />
        </>
      ) : null}
      <div aria-hidden className="pointer-events-none absolute -top-40 -right-20 size-[36rem] rounded-full bg-[radial-gradient(closest-side,rgb(201_164_92/0.18),transparent)]" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
      <Container className="relative">
        <p className="text-xs font-bold tracking-[0.28em] text-gold uppercase sm:text-sm">{eyebrow}</p>
        <GoldRule className="mt-4" />
        <SplitHeadline as="h1" onScroll={false} lang={lang} className="mt-5 max-w-4xl font-display text-display-lg text-cream">
          {title}
        </SplitHeadline>
        {subtitle ? <div className="mt-4 max-w-2xl text-lg text-cream-muted">{subtitle}</div> : null}
        {children}
        {photo && credit ? <PhotoCredit credit={credit} /> : null}
      </Container>
    </section>
  );
}

async function PhotoCredit({ credit }: { credit: SitePhoto }) {
  const t = await getTranslations("common");
  return (
    <p className="mt-8 text-xs text-cream-muted">
      {t.rich("photoCredit", {
        name: credit.photographer,
        source: credit.source,
        author: (chunks) => <a href={credit.photographerUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream">{chunks}</a>,
        site: (chunks) => <a href={credit.photoUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream">{chunks}</a>,
      })}
    </p>
  );
}
