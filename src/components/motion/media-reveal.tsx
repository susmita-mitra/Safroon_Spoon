"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MEDIA, gsap, useGSAP } from "./gsap";

/**
 * GSAP-owned cinematic entrance for a hero image: a rounded clip-path wipe with a
 * slow scale settle of the inner layer (no scroll parallax: the dish image is sticky).
 * The wrapper is the GSAP target; the image component inside is untouched.
 * Static (no animation) under reduced motion and without JS.
 */
export function MediaReveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      const inner = el?.firstElementChild as HTMLElement | null;
      if (!el || !inner) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        gsap.fromTo(
          el,
          { clipPath: "inset(12% 12% 12% 12% round 2rem)" },
          { clipPath: "inset(0% 0% 0% 0% round 2rem)", duration: 1.4, ease: "expo.out", clearProps: "clipPath" },
        );
        gsap.from(inner, { scale: 1.12, duration: 1.8, ease: "expo.out", clearProps: "transform" });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <div ref={ref} data-gsap="media-reveal" className={cn("overflow-hidden rounded-[2rem]", className)}>
      {children}
    </div>
  );
}
