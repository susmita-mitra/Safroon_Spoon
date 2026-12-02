"use client";

import { useRef, type ReactNode } from "react";
import { MEDIA, gsap, useGSAP } from "@/components/motion/gsap";
import { cn } from "@/lib/utils";

/**
 * GSAP-owned scroll parallax for the hero: the visual drifts up and the
 * watermark slides as you leave the hero. Scrubbed (tied to scroll position),
 * never auto-playing, never pinned → no scroll-jacking. Desktop + motion-OK only.
 */
export function HeroParallax({
  visual,
  watermark,
  className,
}: {
  visual: ReactNode;
  watermark: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MEDIA.desktop, () => {
        const trigger = ref.current?.closest("section") ?? ref.current;
        const st = { trigger, start: "top top", end: "bottom top", scrub: 0.6 };
        gsap.to("[data-parallax='visual']", { yPercent: -18, scale: 0.92, ease: "none", scrollTrigger: st });
        gsap.to("[data-parallax='watermark']", { xPercent: -12, ease: "none", scrollTrigger: st });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className={cn("pointer-events-none absolute inset-0", className)} data-gsap="hero-parallax">
      <div data-parallax="watermark" className="absolute -bottom-6 left-0 w-full overflow-hidden" aria-hidden>
        {watermark}
      </div>
      <div
        data-parallax="visual"
        className="pointer-events-auto absolute inset-x-0 bottom-0 h-[40svh] lg:inset-y-0 lg:right-0 lg:left-[40%] lg:h-auto"
      >
        {visual}
      </div>
    </div>
  );
}
