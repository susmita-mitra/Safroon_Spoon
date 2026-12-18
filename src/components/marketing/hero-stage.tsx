"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MEDIA, SplitText, gsap, useGSAP } from "@/components/motion/gsap";
import { qualityTier, readCapabilitySignals, type QualityTier } from "@/lib/motion/capability";
import { cn } from "@/lib/utils";

// three/R3F live in their own chunk, fetched only on capable devices.
const IngredientScene = dynamic(() => import("@/components/three/ingredient-scene"), { ssr: false, loading: () => null });

export interface HeroStageDish {
  key: string;
  name: string;
  word: string;
  line: string;
  photo: string;
  focus: string;
  accent: string;
  video?: string;
}

/**
 * The dish media slot. Today: the photo in a round frame. Later: when a dish has a
 * scroll-scrubbed `video`, render it here instead (same box) — nothing else changes.
 */
function DishMedia({ dish, priority }: { dish: HeroStageDish; priority: boolean }) {
  return (
    <Image
      src={dish.photo}
      alt=""
      fill
      priority={priority}
      sizes="(min-width: 1024px) 34vw, 70vw"
      className="object-cover"
      style={{ objectPosition: dish.focus }}
    />
  );
}

/**
 * Homepage hero — a pinned, scroll-driven dish showcase (dark, cinematic):
 *   - scroll (motion OK): the hero pins while it steps through the dishes; each change
 *     zooms/rotates the next photo in, rolls a giant outline word behind it, swaps the
 *     name + counter, shifts the accent glow, and bursts the 3D ingredient ring;
 *   - load: headline words rise (SplitText), the rest fades up — timed to the curtain.
 * Reduced motion / no JS: no pin, the first dish shows, everything is readable.
 */
export function HeroStage({
  line1,
  line2,
  accent,
  children,
  labels,
  dishes,
}: {
  line1: string;
  line2: string;
  accent: string;
  children: ReactNode; // subtitle + CTAs
  labels: { eyebrow: string; scroll: string; listLabel: string };
  dishes: HeroStageDish[];
}) {
  const ref = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const [tier, setTier] = useState<QualityTier>("static");
  const [inView, setInView] = useState(true);
  const [ready, setReady] = useState(false);
  const n = dishes.length;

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
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        // --- Entrance, timed against the CSS curtain (not hydration). ---
        const curtain = document.querySelector(".kk-intro")?.getAnimations()[0];
        const elapsed = Number(curtain?.currentTime ?? 0) / 1000;
        const late = curtain?.playState === "finished" || elapsed > 2.9;
        const splits = late
          ? []
          : gsap.utils.toArray<HTMLElement>("[data-hero-line]").map((el) => SplitText.create(el, { type: "words", mask: "words", wordsClass: "kk-hero-grad", aria: "none" }));
        if (!late) {
          const intro = gsap.timeline({ delay: Math.max(0, 1.85 - elapsed), defaults: { ease: "expo.out" } });
          splits.forEach((s, i) => intro.from(s.words, { yPercent: 115, rotate: 3, duration: 1.2, stagger: 0.07 }, i * 0.12));
          intro
            .fromTo("[data-dish-frame]", { scale: 0.6, rotate: -40, opacity: 0 }, { scale: 1, rotate: 0, opacity: 1, duration: 1.4 }, 0.1)
            .fromTo("[data-dish-word='0']", { xPercent: 20, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: 1.4 }, 0.2)
            .fromTo("[data-hero-accent]", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 1.2, ease: "power3.inOut" }, 0.7)
            .from("[data-hero-fade]", { opacity: 0, y: 18, duration: 0.9, stagger: 0.08 }, 0.5);
        }

        // --- Pinned dish sequence. ---
        const photos = gsap.utils.toArray<HTMLElement>("[data-dish-photo]");
        const words = gsap.utils.toArray<HTMLElement>("[data-dish-word]");
        const infos = gsap.utils.toArray<HTMLElement>("[data-dish-info]");
        const dots = gsap.utils.toArray<HTMLElement>("[data-dish-dot]");
        const seq = gsap.timeline({
          defaults: { ease: "power2.inOut", duration: 1 },
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: () => `+=${window.innerHeight * (n - 1) * 0.85}`,
            pin: true,
            scrub: 0.7,
            onUpdate: (self) => {
              progress.current = self.progress * (n - 1);
              const active = Math.round(self.progress * (n - 1));
              dots.forEach((d, i) => d.toggleAttribute("data-active", i === active));
            },
          },
        });
        for (let i = 1; i < n; i++) {
          const at = i - 1;
          seq
            .fromTo(photos[i - 1], { scale: 1, rotate: 0, autoAlpha: 1 }, { scale: 1.25, rotate: 40, autoAlpha: 0, immediateRender: false }, at)
            .fromTo(photos[i], { scale: 0.55, rotate: -70, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, immediateRender: false }, at)
            .fromTo(words[i - 1], { xPercent: 0, autoAlpha: 1 }, { xPercent: -35, autoAlpha: 0, immediateRender: false }, at)
            .fromTo(words[i], { xPercent: 35, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, immediateRender: false }, at)
            .fromTo(infos[i - 1], { yPercent: 0, autoAlpha: 1 }, { yPercent: -60, autoAlpha: 0, duration: 0.5, immediateRender: false }, at)
            .fromTo(infos[i], { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.5, immediateRender: false }, at + 0.5)
            .to(root, { "--dish-accent": dishes[i].accent }, at);
        }
        // A little hold on the last dish before the page moves on.
        seq.to({}, { duration: 0.35 });
        return () => {
          splits.forEach((s) => s.revert());
          dots.forEach((d, i) => d.toggleAttribute("data-active", i === 0));
        };
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [n] },
  );

  const label = "text-[11px] font-bold tracking-[0.22em] text-cream-muted uppercase";
  return (
    <section
      ref={ref}
      aria-labelledby="hero-title"
      data-gsap="hero-stage"
      data-quality={tier}
      style={{ "--dish-accent": dishes[0]?.accent } as CSSProperties}
      className="relative isolate h-svh min-h-[38rem] overflow-hidden bg-[#0b0614] text-cream"
    >
      {/* Accent glow behind the dish — follows the current dish colour. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_55%,color-mix(in_oklab,var(--dish-accent)_32%,transparent)_0%,transparent_55%)]" />

      {/* Giant rolling word (decorative). */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[55%]">
        {dishes.map((d, i) => (
          <p
            key={d.key}
            data-dish-word={i}
            className={cn(
              "absolute inset-x-0 -translate-y-1/2 text-center text-[clamp(5rem,21vw,22rem)] leading-none font-extrabold tracking-[-0.04em] whitespace-nowrap uppercase",
              "text-transparent [-webkit-text-stroke:1.5px_color-mix(in_oklab,var(--word-accent)_50%,transparent)]",
              i > 0 && "invisible opacity-0",
            )}
            style={{ "--word-accent": d.accent } as CSSProperties}
          >
            {d.word}
          </p>
        ))}
      </div>

      <div className="relative mx-auto grid h-full max-w-7xl grid-rows-[auto_1fr_auto] px-4 pt-20 pb-6 sm:px-6 lg:grid-cols-[1fr_minmax(0,34vw)_1fr] lg:grid-rows-1 lg:items-center lg:gap-8 lg:px-8 lg:pt-20 lg:pb-10">
        {/* Left: headline + pitch */}
        <div className="relative z-10 text-center lg:text-left">
          <p data-hero-fade className={label}>{labels.eyebrow}</p>
          <h1 id="hero-title" className="kk-hero-title mt-3 text-[clamp(2.1rem,4.4vw,4.4rem)] leading-[1] font-semibold tracking-[-0.035em]">
            <span data-hero-line="1" className="kk-hero-line block pb-[0.06em]">{line1}</span>{" "}
            <span data-hero-line="2" className="kk-hero-line block pb-[0.06em]">{line2}</span>
          </h1>
          <p data-hero-accent lang="bn" className="mt-2 w-fit rotate-[-4deg] font-bengali-display text-[clamp(1.2rem,2vw,1.9rem)] text-gold-soft max-lg:mx-auto">
            {accent}
          </p>
          <div data-hero-fade className="mt-6 hidden lg:block">{children}</div>
        </div>

        {/* Centre: the dish + 3D ingredient ring */}
        <div className="relative mx-auto aspect-square w-[min(66vw,40svh)] self-center lg:w-full lg:max-w-[30rem]">
          {tier !== "static" ? (
            <div aria-hidden className={cn("pointer-events-none absolute -inset-[60%] transition-opacity duration-cinematic", ready ? "opacity-100" : "opacity-0")}>
              <IngredientScene tier={tier} active={inView} progress={progress} onReady={() => setReady(true)} />
            </div>
          ) : null}
          <div data-dish-frame className="absolute inset-0 overflow-hidden rounded-full shadow-[0_40px_120px_-30px_var(--dish-accent)] ring-[10px] ring-white/10">
            {dishes.map((d, i) => (
              <div key={d.key} data-dish-photo={i} className={cn("absolute inset-0", i > 0 && "invisible opacity-0")}>
                <DishMedia dish={d} priority={i === 0} />
              </div>
            ))}
          </div>
        </div>

        {/* Right: counter + dish name (decorative; the list below is for screen readers) */}
        <div className="relative z-10 text-center lg:text-right">
          <div aria-hidden className="relative h-[5.5rem] lg:h-[9rem]">
            {dishes.map((d, i) => (
              <div key={d.key} data-dish-info={i} className={cn("absolute inset-0", i > 0 && "invisible opacity-0")}>
                <p className="font-mono text-sm tracking-[0.2em] text-cream-muted">
                  <span className="text-[var(--word-accent)]" style={{ "--word-accent": d.accent } as CSSProperties}>{String(i + 1).padStart(2, "0")}</span> / {String(n).padStart(2, "0")}
                </p>
                <p className="mt-2 text-[clamp(1.3rem,2.4vw,2.4rem)] leading-tight font-semibold">{d.name}</p>
                <p className="mt-1 text-sm text-cream-muted lg:text-base">{d.line}</p>
              </div>
            ))}
          </div>
          <ul className="sr-only" aria-label={labels.listLabel}>
            {dishes.map((d) => <li key={d.key}>{d.name} — {d.line}</li>)}
          </ul>
          <div aria-hidden className="mt-3 flex justify-center gap-2 lg:justify-end">
            {dishes.map((d, i) => (
              <span key={d.key} data-dish-dot data-active={i === 0 ? "" : undefined} className="h-1.5 w-1.5 rounded-full bg-cream/30 transition-all duration-300 data-[active]:w-6 data-[active]:bg-cream" />
            ))}
          </div>
          {/* CTAs on small screens (the pitch card is desktop-only) */}
          <div data-hero-fade className="mt-4 lg:hidden">{children}</div>
        </div>
      </div>

      <a data-hero-fade href="#story-title" className={`${label} absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-2 hover:text-cream hover:underline lg:inline-flex`}>
        {labels.scroll} <span aria-hidden>↓</span>
      </a>
    </section>
  );
}
