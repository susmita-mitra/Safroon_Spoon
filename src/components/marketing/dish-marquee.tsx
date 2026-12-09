"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { MEDIA, ScrollTrigger, gsap, useGSAP } from "@/components/motion/gsap";
import { cn } from "@/lib/utils";

export interface MarqueeDish {
  slug: string;
  name: string;
  photo: string;
  lang?: string;
}

/**
 * Two rows of real dishes drifting in opposite directions (GSAP owns the tracks).
 * Speed follows the reader's scroll velocity; hovering or focusing a dish pauses
 * its row. Each set is rendered twice for a seamless loop — the copy is hidden
 * from assistive tech and the tab order. Reduced motion: a plain scrollable row.
 */
export function DishMarquee({ rows, label }: { rows: [MarqueeDish[], MarqueeDish[]]; label: string }) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MEDIA.motionOk, () => {
        const tracks = gsap.utils.toArray<HTMLElement>("[data-marquee-track]");
        const loops = tracks.map((track, i) => {
          const dir = i % 2 === 0 ? -1 : 1;
          gsap.set(track, { xPercent: dir === -1 ? 0 : -50 });
          return gsap.to(track, { xPercent: dir === -1 ? -50 : 0, duration: 46 + i * 8, ease: "none", repeat: -1 });
        });
        // Scroll velocity nudges the speed, then eases back to cruising pace.
        const st = ScrollTrigger.create({
          trigger: ref.current,
          start: "top bottom",
          end: "bottom top",
          onUpdate: (self) => {
            const boost = gsap.utils.clamp(1, 4, 1 + Math.abs(self.getVelocity()) / 600);
            loops.forEach((l) => gsap.to(l, { timeScale: boost, duration: 0.2, overwrite: true, onComplete: () => void gsap.to(l, { timeScale: 1, duration: 1.2 }) }));
          },
          onToggle: (self) => loops.forEach((l) => (self.isActive ? l.resume() : l.pause())),
        });
        const pause = (i: number, on: boolean) => gsap.to(loops[i], { timeScale: on ? 0 : 1, duration: 0.5, overwrite: true });
        const handlers = tracks.map((track, i) => {
          const enter = () => pause(i, true);
          const leave = () => pause(i, false);
          track.addEventListener("pointerenter", enter);
          track.addEventListener("pointerleave", leave);
          track.addEventListener("focusin", enter);
          track.addEventListener("focusout", leave);
          return () => {
            track.removeEventListener("pointerenter", enter);
            track.removeEventListener("pointerleave", leave);
            track.removeEventListener("focusin", enter);
            track.removeEventListener("focusout", leave);
          };
        });
        return () => {
          st.kill();
          handlers.forEach((h) => h());
        };
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  const chip = (d: MarqueeDish, hidden: boolean) => (
    <li key={`${d.slug}-${hidden ? "b" : "a"}`} aria-hidden={hidden || undefined} className={cn("shrink-0", hidden && "motion-reduce:hidden")}>
      <Link
        href={`/food/${d.slug}`}
        tabIndex={hidden ? -1 : undefined}
        className="group flex items-center gap-3 rounded-full bg-card py-2 pr-6 pl-2 shadow-soft ring-1 ring-border transition-shadow hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="relative size-14 overflow-hidden rounded-full">
          <Image src={d.photo} alt="" fill sizes="56px" className="object-cover transition-transform duration-500 group-hover:scale-110" />
        </span>
        <span lang={d.lang} className="font-display text-lg whitespace-nowrap text-primary">{d.name}</span>
      </Link>
    </li>
  );

  return (
    <section ref={ref} aria-label={label} className="relative overflow-hidden bg-turmeric bg-[linear-gradient(180deg,var(--color-turmeric)_0%,#fbecc9_100%)] py-10 lg:py-14">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-turmeric to-transparent lg:w-40" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-turmeric to-transparent lg:w-40" />
      <div className="space-y-4">
        {rows.map((row, i) => (
          <div key={i} className="overflow-x-auto motion-safe:overflow-visible [scrollbar-width:none]">
            <ul data-marquee-track className={cn("flex w-max gap-4 px-4")}>
              {row.map((d) => chip(d, false))}
              {row.map((d) => chip(d, true))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
