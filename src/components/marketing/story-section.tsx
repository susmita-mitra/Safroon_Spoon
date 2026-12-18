"use client";

import { useRef } from "react";
import { CalendarClock, ChefHat, HandPlatter } from "lucide-react";
import { Container, Eyebrow } from "@/components/layout/container";
import { MEDIA, ScrollTrigger, gsap, useGSAP } from "@/components/motion/gsap";
import Image from "next/image";

const ICONS = [ChefHat, CalendarClock, HandPlatter] as const;

export interface StoryChapter {
  key: string;
  title: string;
  body: string;
  /** Decorative photograph for the chapter (self-hosted, credited on the page). */
  photo: string;
}

/**
 * §3.3 item 7 — pinned scroll storytelling (GSAP ScrollTrigger).
 * Desktop + motion-OK: the section pins for ~2 viewport heights while chapters
 * light up in turn and the illustration crossfades. Everything else: a plain,
 * fully-visible list. Pin length is short and scrub follows the user's own
 * scroll speed, so it never traps or overrides scrolling.
 */
export function StorySection({ eyebrow, title, chapters }: { eyebrow: string; title: string; chapters: StoryChapter[] }) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const node = ref.current;
      const mm = gsap.matchMedia();
      mm.add(MEDIA.desktop, () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-chapter]");
        const visuals = gsap.utils.toArray<HTMLElement>("[data-chapter-visual]");
        const n = items.length;
        // Inactive chapters are dimmed by COLOUR (muted-foreground, AA ≥ 4.5:1), not
        // opacity — dimmed text must stay readable. CSS keys off these attributes.
        node?.setAttribute("data-pinned", "");
        const activate = (i: number) => items.forEach((el, k) => el.toggleAttribute("data-active", k === i));
        activate(0);
        gsap.set(visuals, { autoAlpha: 0, scale: 0.9, rotate: -8 });
        gsap.set(visuals[0], { autoAlpha: 1, scale: 1, rotate: 0 });

        let current = 0;
        const show = (i: number) => {
          if (i === current) return;
          activate(i);
          gsap.to(visuals[current], { autoAlpha: 0, scale: 0.9, rotate: 8, duration: 0.6 });
          gsap.fromTo(visuals[i], { autoAlpha: 0, scale: 0.9, rotate: -8 }, { autoAlpha: 1, scale: 1, rotate: 0, duration: 0.8 });
          current = i;
        };

        ScrollTrigger.create({
          trigger: ref.current,
          start: "top top",
          end: () => `+=${window.innerHeight * (n - 1) * 0.9}`,
          pin: true,
          scrub: true,
          onUpdate: (self) => {
            gsap.set("[data-story-progress]", { scaleY: self.progress });
            show(Math.min(n - 1, Math.floor(self.progress * n * 0.999)));
          },
        });
      });
      return () => {
        mm.revert();
        node?.removeAttribute("data-pinned");
      };
    },
    { scope: ref },
  );

  return (
    <section
      ref={ref}
      id="story"
      aria-labelledby="story-title"
      data-gsap="story"
      className="relative overflow-hidden bg-[linear-gradient(180deg,#f3edff_0%,var(--color-background)_70%)] py-24 lg:flex lg:min-h-svh lg:items-center lg:py-0"
    >
      <Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <Eyebrow>{eyebrow}</Eyebrow>
          <h2 id="story-title" className="mt-4 font-display text-display-lg text-primary">
            {title}
          </h2>
          <div className="relative mt-10 pl-8">
            <div aria-hidden className="absolute top-1 bottom-1 left-0 w-0.5 rounded bg-border">
              <div data-story-progress className="h-full w-full origin-top scale-y-0 rounded bg-brand" />
            </div>
            <ol className="space-y-8">
              {chapters.map((c, i) => {
                const Icon = ICONS[i % ICONS.length];
                return (
                  <li key={c.key} data-chapter className="flex gap-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-background text-brand shadow-soft">
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <div aria-hidden className="relative mb-4 aspect-[16/9] overflow-hidden rounded-2xl shadow-soft lg:hidden">
                        <Image src={c.photo} alt="" fill sizes="90vw" className="object-cover" />
                      </div>
                      <h3 className="font-display text-display-sm text-primary">
                        <span className="sr-only">{i + 1}. </span>
                        {c.title}
                      </h3>
                      <p className="mt-2 max-w-md text-foreground/75">{c.body}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
        <div aria-hidden className="relative mx-auto hidden aspect-[4/5] w-full max-w-md lg:block">
          {chapters.map((c, i) => (
            <div key={c.key} data-chapter-visual className="absolute inset-0 overflow-hidden rounded-[2.5rem] shadow-lift ring-8 ring-background">
              <Image src={c.photo} alt="" fill sizes="(min-width: 1024px) 28rem, 0px" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
              <span className="absolute bottom-5 left-6 font-display text-[6rem] leading-none font-semibold text-white drop-shadow-lg">
                {i + 1}
              </span>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
