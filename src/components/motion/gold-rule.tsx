"use client";

import { useRef } from "react";
import { MEDIA, gsap, useGSAP } from "./gsap";
import { cn } from "@/lib/utils";

/** A thin gold line that draws itself in (GSAP). Static under reduced motion. Decorative. */
export function GoldRule({ className, delay = 0.2 }: { className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        gsap.from(ref.current, { scaleX: 0, duration: 1.4, ease: "expo.out", delay, transformOrigin: "left center" });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return <div ref={ref} aria-hidden data-gsap="gold-rule" className={cn("h-px w-24 bg-gradient-to-r from-gold via-gold-soft to-transparent", className)} />;
}
