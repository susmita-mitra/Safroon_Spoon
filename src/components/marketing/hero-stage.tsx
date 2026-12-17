"use client";

import { useRef, type ReactNode } from "react";
import Image from "next/image";
import { MEDIA, SplitText, gsap, useGSAP } from "@/components/motion/gsap";
import { SpiceField } from "@/components/three/spice-field";

/**
 * Homepage hero "stage" (GSAP owns every DOM element here; react-three-fiber owns
 * the spice canvas). Sequence on load (after the CSS intro curtain lifts):
 *   1. headline words rise through line masks (SplitText, words — Bengali-safe),
 *   2. the plate spins in and then turns slowly forever, orbit rings draw and their
 *      dots travel, corner labels and the Bengali accent fade/wipe in;
 *   - pointer: layers drift with the cursor at different depths (desktop);
 *   - scroll (desktop): the hero pins briefly while an emerald circle grows out of
 *     the plate and the headline lines part — scrubbed, never auto-playing.
 * Reduced motion: everything is simply shown, static.
 */
export function HeroStage({
  line1,
  line2,
  accent,
  plateSrc,
  children,
  labels,
}: {
  line1: string;
  line2: string;
  accent: string;
  plateSrc: string;
  children: ReactNode; // subtitle + CTAs
  labels: { topLeft: string; topRight: string; bottomLeft: string; scroll: string };
}) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        // The CSS curtain runs from page load, but this code runs at hydration (later on
        // slow networks / dev). Time the entrance against the curtain, not hydration;
        // if the curtain is long gone the hero is already on screen, so do not hide it again.
        const curtain = document.querySelector(".kk-intro")?.getAnimations()[0];
        const elapsed = Number(curtain?.currentTime ?? 0) / 1000;
        const late = elapsed > 2.4;
        const start = Math.max(0, 1.35 - elapsed);
        const splits = late ? [] : gsap.utils.toArray<HTMLElement>("[data-hero-line]").map((el) => SplitText.create(el, { type: "words", mask: "words", aria: "none" }) /* the <h1> carries the text; no aria-label on spans */);
        if (!late) {
          const tl = gsap.timeline({ delay: start, defaults: { ease: "expo.out" } });
          splits.forEach((s, i) => tl.from(s.words, { yPercent: 115, rotate: 4, duration: 1.2, stagger: 0.07 }, i * 0.12));
          tl.from("[data-hero-plate]", { scale: 0.4, rotate: -140, autoAlpha: 0, duration: 1.6, ease: "expo.out" }, 0.15)
            .from("[data-hero-orbit] circle", { strokeDashoffset: 2400, duration: 2, ease: "power3.out", stagger: 0.15 }, 0.2)
            .from("[data-hero-dot]", { scale: 0, autoAlpha: 0, duration: 0.6, stagger: 0.1 }, 0.9)
            .fromTo("[data-hero-accent]", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 1.2, ease: "power3.inOut" }, 0.8)
            .from("[data-hero-fade]", { autoAlpha: 0, y: 16, duration: 0.9, stagger: 0.08 }, 0.6);
        }
        // Endless, calm motion.
        gsap.to("[data-hero-spin]", { rotate: 360, duration: 90, ease: "none", repeat: -1 });
        gsap.to("[data-hero-orbit-dots]", { rotate: 360, duration: 26, ease: "none", repeat: -1, transformOrigin: "50% 50%" });
        gsap.to("[data-hero-orbit-dots-2]", { rotate: -360, duration: 40, ease: "none", repeat: -1, transformOrigin: "50% 50%" });
        return () => splits.forEach((s) => s.revert());
      });
      // Same breakpoint as the absolute (lg) layout; below it the hero is a normal block.
      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        // Pointer depth.
        const layers = gsap.utils.toArray<HTMLElement>("[data-depth]").map((el) => ({
          depth: Number(el.dataset.depth),
          x: gsap.quickTo(el, "x", { duration: 0.9, ease: "power3.out" }),
          y: gsap.quickTo(el, "y", { duration: 0.9, ease: "power3.out" }),
        }));
        const onMove = (e: PointerEvent) => {
          const r = root.getBoundingClientRect();
          const nx = (e.clientX - r.left) / r.width - 0.5;
          const ny = (e.clientY - r.top) / r.height - 0.5;
          layers.forEach((l) => { l.x(nx * l.depth); l.y(ny * l.depth); });
        };
        root.addEventListener("pointermove", onMove);
        // Scroll: emerald circle grows from the plate, headline lines part.
        const tl = gsap.timeline({ scrollTrigger: { trigger: root, start: "top top", end: "+=70%", scrub: 0.8, pin: true } });
        tl.fromTo("[data-hero-reveal]", { clipPath: "circle(0% at 50% 52%)" }, { clipPath: "circle(75% at 50% 52%)", ease: "none" }, 0)
          .to("[data-hero-line='1']", { xPercent: -25, autoAlpha: 0.15, ease: "none" }, 0)
          .to("[data-hero-line='2']", { xPercent: 25, autoAlpha: 0.15, ease: "none" }, 0)
          .to("[data-hero-plate]", { scale: 1.12, ease: "none" }, 0)
          .to("[data-hero-fade]", { autoAlpha: 0, ease: "none" }, 0);
        return () => root.removeEventListener("pointermove", onMove);
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  const label = "text-[11px] font-bold tracking-[0.22em] text-night uppercase";
  return (
    <section
      ref={ref}
      aria-labelledby="hero-title"
      data-gsap="hero-stage"
      className="relative isolate overflow-hidden bg-[linear-gradient(135deg,#f6d27e_0%,#efbf5c_45%,#e5a640_100%)] pt-16 lg:h-svh lg:min-h-[44rem] lg:pt-20"
    >
      {/* Editorial grid lines */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
        {[25, 50, 75].map((x) => <div key={x} className="absolute inset-y-0 w-px bg-night/10" style={{ left: `${x}%` }} />)}
      </div>

      {/* Emerald circle revealed on scroll (below the plate, above the headline) */}
      <div aria-hidden data-hero-reveal className="pointer-events-none absolute inset-0 z-[15] bg-night [clip-path:circle(0%_at_50%_52%)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col px-4 pt-8 sm:px-6 lg:h-full lg:px-8 lg:pt-6">
        <div className="flex items-start justify-between gap-4">
          <p data-hero-fade className={`${label} flex items-center gap-2`}><span aria-hidden className="size-1.5 rounded-full bg-night" />{labels.topLeft}</p>
          <p data-hero-fade className={`${label} hidden text-right sm:block`}>{labels.topRight}</p>
        </div>

        <h1 id="hero-title" className="relative z-[25] mt-8 font-display leading-[0.86] tracking-tight text-night lg:mt-[6vh]">
          <span data-depth="-10" className="block">
            <span data-hero-line="1" className="block text-[clamp(3.2rem,9.5vw,9.5rem)]">{line1}</span>
          </span>{" "}
          <span data-depth="-16" className="block">
            <span data-hero-line="2" className="block text-[clamp(3.2rem,9.5vw,9.5rem)] lg:mt-[30vh] lg:text-right">{line2}</span>
          </span>
        </h1>

        {/* Plate + orbits (centre on desktop, in flow on mobile) */}
        <div className="pointer-events-none relative z-20 mx-auto my-8 aspect-square w-[min(80vw,26rem)] lg:absolute lg:top-1/2 lg:left-1/2 lg:my-0 lg:w-[min(26vw,25rem)] lg:-translate-x-1/2 lg:-translate-y-[40%]">
          <div data-depth="26" className="absolute inset-0">
            <svg data-hero-orbit aria-hidden viewBox="0 0 400 400" className="absolute -inset-[22%] size-[144%] overflow-visible">
              <circle cx="200" cy="200" r="196" fill="none" stroke="rgb(13 36 25 / 0.22)" strokeWidth="1" strokeDasharray="2400" />
              <circle cx="200" cy="200" r="168" fill="none" stroke="rgb(13 36 25 / 0.14)" strokeWidth="1" strokeDasharray="4 6" />
              <g data-hero-orbit-dots><circle data-hero-dot cx="200" cy="4" r="4.5" fill="#0d2419" /><circle data-hero-dot cx="396" cy="200" r="3" fill="#0d2419" /></g>
              <g data-hero-orbit-dots-2><circle data-hero-dot cx="200" cy="368" r="3.5" fill="#e0532a" /></g>
            </svg>
          </div>
          <div data-depth="14" className="absolute inset-0">
            <div data-hero-plate className="absolute inset-0 rounded-full shadow-[0_40px_80px_-20px_rgb(13_36_25/0.55)]">
              <div data-hero-spin className="relative size-full overflow-hidden rounded-full ring-[10px] ring-[#fff7e6]/70">
                <Image src={plateSrc} alt="" fill priority sizes="(min-width: 1024px) 38vw, 80vw" className="scale-[1.14] object-cover" />
              </div>
            </div>
          </div>
          <p data-depth="30" data-hero-accent lang="bn" className="absolute -top-6 -right-6 rotate-[-8deg] font-bengali-display text-[clamp(1.6rem,3.2vw,3rem)] whitespace-nowrap text-night drop-shadow-sm lg:top-[30%] lg:-right-[62%]">
            {accent}
          </p>
        </div>

        {/* 3D spices float across the stage */}
        <SpiceField className="z-30 opacity-90" />

        <div className="relative z-40 mt-2 flex flex-col gap-6 pb-10 lg:absolute lg:inset-x-8 lg:bottom-20 lg:mt-0 lg:flex-row lg:items-end lg:justify-between lg:pb-0">
          <div data-hero-fade className="max-w-sm lg:max-w-[min(30vw,22rem)]">{children}</div>
        </div>

        <div className="relative z-40 hidden items-center justify-between pb-6 lg:absolute lg:inset-x-8 lg:bottom-0 lg:flex">
          <p data-hero-fade className={label}>{labels.bottomLeft}</p>
          <a data-hero-fade href="#story" className={`${label} inline-flex items-center gap-2 hover:underline`}>{labels.scroll} <span aria-hidden>↓</span></a>
          <span className="w-24" aria-hidden />
        </div>
      </div>
    </section>
  );
}
