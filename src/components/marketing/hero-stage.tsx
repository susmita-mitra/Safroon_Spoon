"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MEDIA, ScrollTrigger, SplitText, gsap, useGSAP } from "@/components/motion/gsap";
import { qualityTier, readCapabilitySignals, type QualityTier } from "@/lib/motion/capability";
import { cn } from "@/lib/utils";

// three/R3F live in their own chunk, fetched only on capable devices.
const FoodScene = dynamic(() => import("@/components/three/food-scene"), { ssr: false, loading: () => null });

export interface HeroChapter {
  href: string;
  label: string;
}

/**
 * Homepage hero: a 3D chicken burger, pizza and sushi float around a big centred
 * gradient headline (react-three-fiber owns the canvas; the food follows the pointer),
 * a glass card with the pitch + CTAs, and chapter links. GSAP owns every DOM element.
 *   - load: headline words rise (SplitText, words — Bengali-safe), the rest fades up,
 *     timed against the CSS intro curtain (not hydration);
 *   - scroll: the food spins and drifts apart (ScrollTrigger progress → the canvas) and
 *     the headline lifts away.
 * Without WebGL / with reduced motion: no canvas — the page is complete without it.
 */
export function HeroStage({
  line1,
  line2,
  accent,
  children,
  labels,
  chapters,
}: {
  line1: string;
  line2: string;
  accent: string;
  children: ReactNode; // subtitle + CTAs
  labels: { eyebrow: string; cities: string; scroll: string; chaptersLabel: string };
  chapters: HeroChapter[];
}) {
  const ref = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const [tier, setTier] = useState<QualityTier>("static");
  const [inView, setInView] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client capability probe
    setTier(qualityTier(readCapabilitySignals()));
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      const st = ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom top",
        onUpdate: (self) => { progress.current = self.progress; },
      });
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        // The CSS curtain runs from page load, this code at hydration (later on slow
        // networks). Time the entrance against the curtain; if it is long gone the hero
        // is already on screen, so do not hide it again.
        const curtain = document.querySelector(".kk-intro")?.getAnimations()[0];
        const elapsed = Number(curtain?.currentTime ?? 0) / 1000;
        const late = curtain?.playState === "finished" || elapsed > 2.4;
        const splits = late
          ? []
          : gsap.utils.toArray<HTMLElement>("[data-hero-line]").map((el) => SplitText.create(el, { type: "words", mask: "words", wordsClass: "kk-hero-grad", aria: "none" }));
        if (!late) {
          const tl = gsap.timeline({ delay: Math.max(0, 1.35 - elapsed), defaults: { ease: "expo.out" } });
          splits.forEach((s, i) => tl.from(s.words, { yPercent: 115, rotate: 3, duration: 1.2, stagger: 0.07 }, i * 0.12));
          tl.fromTo("[data-hero-accent]", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 1.2, ease: "power3.inOut" }, 0.7)
            .from("[data-hero-fade]", { opacity: 0, y: 18, duration: 0.9, stagger: 0.08 }, 0.5);
        }
        // Scroll: the headline lifts away. Explicit start values so the intro's hidden
        // "from" state is never recorded as the scroll start.
        const lift = gsap.timeline({ scrollTrigger: { trigger: root, start: "top top", end: "bottom top", scrub: 0.6 } });
        lift.fromTo("[data-hero-title]", { yPercent: 0, opacity: 1 }, { yPercent: -35, opacity: 0.2, ease: "none", immediateRender: false }, 0);
        return () => splits.forEach((s) => s.revert());
      });
      return () => { st.kill(); mm.revert(); };
    },
    { scope: ref },
  );

  const label = "text-[11px] font-bold tracking-[0.22em] text-cream-muted uppercase";
  return (
    <section
      ref={ref}
      aria-labelledby="hero-title"
      data-gsap="hero-stage"
      data-quality={tier}
      className="relative isolate min-h-svh overflow-hidden bg-[radial-gradient(ellipse_at_50%_62%,#2b1850_0%,#160c29_50%,#0b0614_100%)] text-cream"
    >
      {tier !== "static" ? (
        <div aria-hidden className={cn("absolute inset-0 transition-opacity duration-cinematic", ready ? "opacity-100" : "opacity-0")}>
          <FoodScene tier={tier} active={inView} progress={progress} onReady={() => setReady(true)} />
        </div>
      ) : null}
      {/* Shade the bottom so the card always reads over the 3D food. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_60%,rgb(11_6_20/0.75)_100%)]" />


      <div className="relative mx-auto flex min-h-svh max-w-7xl flex-col px-4 pt-24 pb-8 sm:px-6 lg:px-8 lg:pt-28">
        <div data-hero-title className="text-center">
          <p data-hero-fade className={label}>
            {labels.eyebrow}
            <span className="hidden sm:inline">
              <span aria-hidden className="mx-2 text-gold">·</span> {labels.cities}
            </span>
          </p>
          <h1 id="hero-title" className="kk-hero-title relative mt-5 text-[clamp(2.7rem,7.2vw,6.75rem)] leading-[0.98] font-semibold tracking-[-0.035em]">
            <span data-hero-line="1" className="kk-hero-line block pb-[0.06em]">{line1}</span>{" "}
            <span data-hero-line="2" className="kk-hero-line block pb-[0.06em]">{line2}</span>
          </h1>
          <p data-hero-accent lang="bn" className="mx-auto mt-3 w-fit rotate-[-4deg] font-bengali-display text-[clamp(1.4rem,2.6vw,2.4rem)] text-gold-soft">
            {accent}
          </p>
        </div>

        {/* Room for the food on small screens (the canvas sits behind everything). */}
        <div aria-hidden className="h-56 flex-1 sm:h-72" />

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div data-hero-fade className="max-w-md rounded-2xl border border-cream/15 bg-ink/70 p-6 backdrop-blur-md">
            {children}
          </div>

          <nav aria-label={labels.chaptersLabel} data-hero-fade className="hidden lg:block lg:text-right">
            <ul className="flex flex-col gap-2.5">
              {chapters.map((c) => (
                <li key={c.href}>
                  <a href={c.href} className="group inline-flex flex-row-reverse items-center gap-3 text-sm text-cream-muted transition-colors hover:text-cream">
                    <span aria-hidden className="h-px w-8 bg-cream/30 transition-all group-hover:w-12 group-hover:bg-gold-soft" />
                    {c.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-6 flex items-center justify-between gap-4">
          <a data-hero-fade href="#story-title" className={`${label} inline-flex items-center gap-2 hover:text-cream hover:underline`}>
            {labels.scroll} <span aria-hidden>↓</span>
          </a>
        </div>
      </div>
    </section>
  );
}
