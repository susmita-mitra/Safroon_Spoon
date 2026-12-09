"use client";

import { useRef } from "react";
import Image from "next/image";
import { MEDIA, gsap, useGSAP } from "@/components/motion/gsap";
import { cn } from "@/lib/utils";

/**
 * Decorative background: columns of food photos that slide in opposite
 * directions while the section scrolls past (GSAP scrub, no pinning). A colour
 * scrim on top keeps the foreground text at AA contrast. Static under reduced motion.
 */
export function ParallaxGallery({ photos, className }: { photos: string[]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const columns = [0, 1, 2, 3].map((c) => photos.filter((_, i) => i % 4 === c));

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        gsap.utils.toArray<HTMLElement>("[data-gallery-col]").forEach((col, i) => {
          gsap.fromTo(
            col,
            { yPercent: i % 2 ? -18 : 6 },
            { yPercent: i % 2 ? 6 : -18, ease: "none", scrollTrigger: { trigger: ref.current, start: "top bottom", end: "bottom top", scrub: 0.8 } },
          );
        });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <div ref={ref} aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div className="absolute -inset-y-24 inset-x-0 grid grid-cols-2 gap-4 px-4 sm:grid-cols-4">
        {columns.map((col, i) => (
          <div key={i} data-gallery-col className={cn("flex flex-col gap-4", i > 1 && "hidden sm:flex")}>
            {[...col, ...col].map((src, k) => (
              <div key={`${src}-${k}`} className="relative aspect-[3/4] overflow-hidden rounded-3xl">
                <Image src={src} alt="" fill sizes="25vw" className="object-cover" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
