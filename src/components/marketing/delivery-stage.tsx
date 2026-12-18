"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { MEDIA, ScrollTrigger, gsap, useGSAP } from "@/components/motion/gsap";
import { qualityTier, readCapabilitySignals, type QualityTier } from "@/lib/motion/capability";
import { cn } from "@/lib/utils";

const DeliveryScene = dynamic(() => import("@/components/three/delivery-scene"), { ssr: false, loading: () => null });

export interface DeliveryStep {
  key: string;
  title: string;
  body: string;
}

/**
 * Delivery storytelling band: a 3D scooter rides from the kitchen to the house as you
 * scroll, and the status timeline lights up step by step in step with it. The timeline
 * is plain, fully readable DOM; the canvas only illustrates it (labelled as such).
 * Reduced motion / no WebGL: no canvas, all steps shown as done.
 */
export function DeliveryStage({ eyebrow, title, note, steps }: { eyebrow: string; title: string; note: string; steps: DeliveryStep[] }) {
  const ref = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const [tier, setTier] = useState<QualityTier>("static");
  const [inView, setInView] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client capability probe
    setTier(qualityTier(readCapabilitySignals()));
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-step]");
        const bar = root.querySelector<HTMLElement>("[data-step-bar]");
        root.setAttribute("data-tracking", "");
        const st = ScrollTrigger.create({
          trigger: root,
          start: "top 65%",
          end: "bottom 60%",
          onUpdate: (self) => {
            progress.current = self.progress;
            const reached = Math.min(items.length - 1, Math.floor(self.progress * items.length * 0.999));
            items.forEach((el, i) => el.toggleAttribute("data-done", i <= reached));
            if (bar) gsap.set(bar, { scaleY: self.progress });
          },
        });
        return () => {
          st.kill();
          root.removeAttribute("data-tracking");
          items.forEach((el) => el.removeAttribute("data-done"));
        };
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <section ref={ref} aria-labelledby="delivery-title" className="group/delivery relative overflow-hidden bg-[linear-gradient(180deg,var(--color-background)_0%,#efe7ff_100%)] py-24 lg:py-32">
      <div className="mx-auto grid max-w-7xl items-start gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,26rem)_1fr] lg:px-8">
        <div>
          <p className="text-xs font-semibold tracking-[0.3em] text-muted-foreground uppercase">{eyebrow}</p>
          <h2 id="delivery-title" className="mt-4 font-display text-display-lg text-primary">{title}</h2>

          <ol className="relative mt-10 space-y-7 pl-10">
            {/* rail + progress fill */}
            <span aria-hidden className="absolute top-2 bottom-2 left-[0.6875rem] w-0.5 rounded-full bg-border" />
            <span aria-hidden data-step-bar className="absolute top-2 bottom-2 left-[0.6875rem] hidden w-0.5 origin-top scale-y-0 rounded-full bg-[linear-gradient(180deg,#9b5cf0,#e879f9)] group-data-[tracking]/delivery:block" />
            {steps.map((s, i) => (
              <li key={s.key} data-step className="group/step relative">
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-0.5 -left-10 grid size-6 place-items-center rounded-full border-2 text-[11px] font-bold transition-colors duration-300",
                    // Default (no motion / no JS): every step reads as done.
                    "border-primary bg-primary text-primary-foreground",
                    "group-data-[tracking]/delivery:border-border group-data-[tracking]/delivery:bg-background group-data-[tracking]/delivery:text-muted-foreground",
                    "group-data-[tracking]/delivery:group-data-[done]/step:border-primary group-data-[tracking]/delivery:group-data-[done]/step:bg-primary group-data-[tracking]/delivery:group-data-[done]/step:text-primary-foreground",
                  )}
                >
                  {i + 1}
                </span>
                <h3 className="text-lg font-semibold text-foreground">{s.title}</h3>
                <p className="mt-1 text-base text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-sm text-muted-foreground">{note}</p>
        </div>

        <div aria-hidden className="relative order-first aspect-[4/3] w-full lg:sticky lg:top-28 lg:order-none">
          {tier !== "static" ? (
            <div className={cn("absolute inset-0 transition-opacity duration-cinematic", ready ? "opacity-100" : "opacity-0")}>
              <DeliveryScene tier={tier} active={inView} progress={progress} onReady={() => setReady(true)} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
