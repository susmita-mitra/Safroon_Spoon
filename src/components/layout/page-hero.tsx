import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";
import { getImageResolver } from "@/server/cms/images";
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
  children,
  className,
  lang,
}: {
  eyebrow: string;
  title: string;
  subtitle?: ReactNode;
  photo?: string | null;
  children?: ReactNode;
  className?: string;
  lang?: string;
}) {
  return (
    <section className={cn("grain relative isolate overflow-hidden bg-ink pt-28 pb-14 text-cream lg:pt-36 lg:pb-20", className)}>
      {photo ? (
        <>
          <PhotoBanner src={(await getImageResolver())(photo)} className="opacity-45" />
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
      </Container>
    </section>
  );
}
