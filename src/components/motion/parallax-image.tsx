"use client";

import { useRef } from "react";
import Image from "next/image";
import { MEDIA, gsap, useGSAP } from "./gsap";
import { cn } from "@/lib/utils";

/**
 * An image that drifts inside its frame while the page scrolls (GSAP scrub).
 * The frame clips it; the image is scaled up so no edge shows. Decorative (alt="").
 */
export function ParallaxImage({ src, sizes, className, amount = 10 }: { src: string; sizes: string; className?: string; amount?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        gsap.fromTo(
          el.firstElementChild,
          { yPercent: -amount },
          { yPercent: amount, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: 0.6 } },
        );
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return (
    <div ref={ref} aria-hidden className={cn("relative overflow-hidden", className)}>
      <div className="absolute -inset-[14%]">
        <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
      </div>
    </div>
  );
}
