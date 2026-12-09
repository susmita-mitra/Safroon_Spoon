"use client";

import { useRef } from "react";
import Image from "next/image";
import { MEDIA, gsap, useGSAP } from "@/components/motion/gsap";
import { SpiceField } from "@/components/three/spice-field";
import { cn } from "@/lib/utils";

export interface HeroPhoto {
  src: string;
}

/**
 * Hero composition: one large food photograph and three round accents, over the
 * three.js spice layer. GSAP owns every element here (react-three-fiber owns the canvas):
 *   - entrance: a rounded clip-path wipe + slow "settle" zoom on the main photo, the
 *     accents pop in with a stagger;
 *   - idle: the accents float gently (yoyo), each at its own tempo;
 *   - scroll (desktop): accents drift at different speeds for depth (scrubbed, no pinning).
 * Under reduced motion everything is simply shown, static. Decorative: alt="".
 */
export function HeroPhotos({ main, accents, className }: { main: HeroPhoto; accents: [HeroPhoto, HeroPhoto, HeroPhoto]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.fromTo("[data-hero-main]", { clipPath: "inset(18% 22% 18% 22% round 3rem)" }, { clipPath: "inset(0% 0% 0% 0% round 3rem)", duration: 1.6 })
          .fromTo("[data-hero-main-img]", { scale: 1.3 }, { scale: 1.05, duration: 2.6 }, 0)
          .fromTo("[data-hero-accent]", { scale: 0, rotate: -25, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: 1.1, ease: "back.out(1.6)", stagger: 0.14 }, 0.55);
        gsap.utils.toArray<HTMLElement>("[data-hero-float]").forEach((el, i) => {
          gsap.to(el, { y: i % 2 ? -14 : 12, duration: 3.2 + i * 0.7, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 1.6 });
        });
      });
      mm.add(MEDIA.desktop, () => {
        const st = { trigger: ref.current, start: "top top", end: "bottom top", scrub: 0.7 };
        gsap.to("[data-hero-depth='1']", { yPercent: -45, ease: "none", scrollTrigger: st });
        gsap.to("[data-hero-depth='2']", { yPercent: -80, ease: "none", scrollTrigger: st });
        gsap.to("[data-hero-depth='3']", { yPercent: -25, ease: "none", scrollTrigger: st });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  const accent = "absolute overflow-hidden rounded-full shadow-lift ring-[6px] ring-background";
  return (
    <div ref={ref} aria-hidden className={cn("relative size-full", className)}>
      <SpiceField className="opacity-70 [mask-image:none]" />
      <div
        data-hero-main
        className="absolute top-[6%] right-[6%] bottom-[10%] left-[14%] overflow-hidden rounded-[3rem] shadow-lift lg:top-[12%] lg:right-[8%] lg:bottom-[12%] lg:left-[18%]"
      >
        <div data-hero-main-img className="absolute inset-0 will-change-transform">
          <Image src={main.src} alt="" fill priority sizes="(min-width: 1024px) 50vw, 90vw" className="object-cover" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
      </div>
      {/* Round accents: positioned wrappers carry the scroll depth, inner ones float. */}
      <div data-hero-depth="1" className="absolute top-[2%] left-[2%] w-[30%] lg:top-[6%] lg:left-[4%] lg:w-[26%]">
        <div data-hero-accent data-hero-float className={cn(accent, "relative aspect-square w-full")}>
          <Image src={accents[0].src} alt="" fill sizes="20vw" className="object-cover" />
        </div>
      </div>
      <div data-hero-depth="2" className="absolute bottom-[2%] left-[4%] hidden w-[24%] sm:block lg:bottom-[6%] lg:left-[6%] lg:w-[21%]">
        <div data-hero-accent data-hero-float className={cn(accent, "relative aspect-square w-full")}>
          <Image src={accents[1].src} alt="" fill sizes="16vw" className="object-cover" />
        </div>
      </div>
      <div data-hero-depth="3" className="absolute right-[1%] bottom-[0%] w-[28%] lg:right-[2%] lg:bottom-[4%] lg:w-[23%]">
        <div data-hero-accent data-hero-float className={cn(accent, "relative aspect-square w-full")}>
          <Image src={accents[2].src} alt="" fill sizes="18vw" className="object-cover" />
        </div>
      </div>
    </div>
  );
}
