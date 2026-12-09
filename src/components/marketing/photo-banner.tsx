"use client";

import { useRef } from "react";
import Image from "next/image";
import { MEDIA, gsap, useGSAP } from "@/components/motion/gsap";
import { cn } from "@/lib/utils";

/**
 * Full-bleed decorative photo for a page header (GSAP owns the wrapper):
 * a slow "settle" zoom on load and a scrubbed parallax while the header scrolls
 * away. Static under reduced motion. Decorative (alt=""): the heading carries meaning.
 */
export function PhotoBanner({ src, className, priority = true }: { src: string; className?: string; priority?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        gsap.fromTo(el, { scale: 1.14 }, { scale: 1.04, duration: 2.4, ease: "power3.out" });
        gsap.to(el, {
          yPercent: 12,
          ease: "none",
          scrollTrigger: { trigger: el.parentElement, start: "top top", end: "bottom top", scrub: 0.5 },
        });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div ref={ref} data-gsap="photo-banner" className="absolute inset-0 will-change-transform">
        <Image src={src} alt="" fill priority={priority} sizes="100vw" className="object-cover" />
      </div>
    </div>
  );
}
