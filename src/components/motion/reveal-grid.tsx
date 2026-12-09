"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MEDIA, ScrollTrigger, gsap, useGSAP } from "./gsap";

/**
 * GSAP-owned staggered entrance for a grid/list (`<ul>`). Uses ScrollTrigger.batch,
 * so items animate in groups as they scroll into view rather than all at once.
 * Animates the direct children (the <li>s) only — cards inside keep their own
 * Motion hover (one library per element). Fully visible without JS and under
 * reduced motion: the hidden state is set only when motion is allowed.
 */
export function RevealGrid({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLUListElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        const items = Array.from(el.children) as HTMLElement[];
        if (!items.length) return;
        gsap.set(items, { autoAlpha: 0, y: 48, scale: 0.97 });
        const triggers = ScrollTrigger.batch(items, {
          start: "top 92%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              autoAlpha: 1,
              y: 0,
              scale: 1,
              duration: 0.9,
              ease: "expo.out",
              stagger: 0.07,
              overwrite: true,
              clearProps: "transform,visibility,opacity",
            }),
        });
        return () => triggers.forEach((t) => t.kill());
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <ul ref={ref} data-gsap="reveal-grid" className={cn(className)}>
      {children}
    </ul>
  );
}
