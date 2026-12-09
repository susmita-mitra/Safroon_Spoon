"use client";

import { useRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MEDIA, SplitText, gsap, useGSAP } from "./gsap";

/**
 * Staggered headline reveal (GSAP SplitText).
 * Splits by WORDS, never characters: character splitting breaks Bengali
 * conjuncts (যুক্তাক্ষর) and vowel signs, and harms screen readers.
 * SplitText adds aria-label/aria-hidden handling so the text reads as one string.
 */
export function SplitHeadline({
  as: Tag = "h2",
  children,
  className,
  delay = 0,
  onScroll = true,
  id,
  lang,
}: {
  id?: string;
  lang?: string;
  as?: ElementType;
  children: ReactNode;
  className?: string;
  delay?: number;
  /** false = play on mount (hero); true = play when scrolled into view */
  onScroll?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        // autoSplit re-splits after web fonts load / resize; returning the tween
        // from onSplit lets SplitText carry progress across re-splits.
        const split = SplitText.create(el, {
          type: "lines,words",
          mask: "lines",
          aria: "auto",
          autoSplit: true,
          onSplit: (self) =>
            gsap.from(self.words, {
              yPercent: 110,
              opacity: 0,
              duration: 1.1,
              ease: "expo.out",
              stagger: 0.06,
              delay,
              scrollTrigger: onScroll ? { trigger: el, start: "top 85%", once: true } : undefined,
            }),
        });
        return () => split.revert();
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [typeof children === "string" ? children : null], revertOnUpdate: true },
  );

  return (
    // key = the text: SplitText rewrites the DOM, so when the text changes (e.g. language
    // switch) React must mount a fresh element instead of patching detached split nodes.
    <Tag key={typeof children === "string" ? children : undefined} ref={ref} id={id} lang={lang} data-gsap="split-headline" className={cn(className)}>
      {children}
    </Tag>
  );
}
