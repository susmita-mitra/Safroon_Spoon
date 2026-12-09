"use client";

import { useRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MEDIA, gsap, useGSAP } from "./gsap";

/**
 * GSAP-owned scroll reveal. Children marked `data-reveal` stagger in; if none are
 * marked, the wrapper itself reveals. Content is fully visible without JS and
 * under reduced motion (we only animate FROM a hidden state when motion is OK).
 */
export function Reveal({
  as: Tag = "div",
  children,
  className,
  y = 32,
  stagger = 0.08,
  start = "top 82%",
}: {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  y?: number;
  stagger?: number;
  start?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        const marked = el.querySelectorAll<HTMLElement>("[data-reveal]");
        const targets = marked.length ? Array.from(marked) : [el];
        // Opacity only (never visibility:hidden): unrevealed content stays in the accessibility tree.
        const tween = gsap.from(targets, {
          opacity: 0,
          y,
          stagger,
          duration: 0.9,
          ease: "expo.out",
          scrollTrigger: { trigger: el, start, once: true },
        });
        // Keyboard focus inside before the reveal: finish it at once (no invisible focused controls).
        const onFocus = () => tween.progress(1);
        el.addEventListener("focusin", onFocus, { once: true });
        return () => el.removeEventListener("focusin", onFocus);
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} data-gsap="reveal" className={cn(className)}>
      {children}
    </Tag>
  );
}
