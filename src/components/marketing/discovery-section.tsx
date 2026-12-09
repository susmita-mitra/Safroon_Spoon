"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CloudRain, Leaf, PartyPopper, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, Eyebrow } from "@/components/layout/container";
import { cn } from "@/lib/utils";

const ICONS = { comfort: CloudRain, vegetarian: Leaf, festive: PartyPopper, quick: Timer } as const;

export interface Craving {
  key: keyof typeof ICONS;
  label: string;
  body: string;
  query: string;
  /** Decorative photograph for the craving panel. */
  photo: string;
}

/**
 * §3.3 item 9 — interactive discovery. Motion owns the chips and the swapping
 * panel. Chips are a real radiogroup; the CTA deep-links into /discover with
 * the matching filter so the interaction leads somewhere real.
 */
export function DiscoverySection({
  eyebrow,
  title,
  prompt,
  cta,
  cravings,
}: {
  eyebrow: string;
  title: string;
  prompt: string;
  cta: string;
  cravings: Craving[];
}) {
  const [active, setActive] = useState(cravings[0]?.key);
  const current = cravings.find((c) => c.key === active) ?? cravings[0];
  const Icon = ICONS[current.key];

  return (
    <section aria-labelledby="discovery-title" className="bg-background pb-24 lg:pb-32">
      <Container>
        <div className="relative overflow-hidden rounded-[2rem] bg-turmeric p-6 ring-1 ring-saffron/40 sm:p-10 lg:p-14">
          <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-[radial-gradient(closest-side,rgb(245_178_61/0.55),transparent)]" />
          <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-80 rounded-full bg-[radial-gradient(closest-side,rgb(224_83_42/0.18),transparent)]" />
          <Eyebrow className="relative text-primary">{eyebrow}</Eyebrow>
          <h2 id="discovery-title" className="relative mt-4 max-w-2xl font-display text-display-lg text-primary">
            {title}
          </h2>
          <div className="relative mt-10 grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div role="radiogroup" aria-label={prompt} className="flex flex-wrap gap-3">
              {cravings.map((c) => {
                const selected = c.key === active;
                const ChipIcon = ICONS[c.key];
                return (
                  <motion.button
                    key={c.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setActive(c.key)}
                    whileTap={{ scale: 0.96 }}
                    className={cn(
                      "relative inline-flex items-center gap-2 rounded-full px-5 py-3 text-base font-semibold transition-colors",
                      selected ? "text-primary-foreground" : "bg-background text-foreground ring-1 ring-border hover:ring-primary/40",
                    )}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="craving-pill"
                        className="absolute inset-0 -z-0 rounded-full bg-primary"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    ) : null}
                    <ChipIcon aria-hidden className="relative size-4" />
                    <span className="relative">{c.label}</span>
                  </motion.button>
                );
              })}
            </div>
            <div className="relative min-h-56 overflow-hidden rounded-3xl bg-card shadow-soft" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={current.key}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div aria-hidden className="relative aspect-[16/8] overflow-hidden">
                    <motion.div className="absolute inset-0" initial={{ scale: 1.12 }} animate={{ scale: 1 }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}>
                      <Image src={current.photo} alt="" fill sizes="(min-width: 1024px) 40vw, 90vw" className="object-cover" />
                    </motion.div>
                    <span className="absolute bottom-4 left-4 grid size-12 place-items-center rounded-2xl bg-highlight text-highlight-foreground shadow-soft">
                      <Icon className="size-6" />
                    </span>
                  </div>
                  <div className="p-8 pt-6">
                  <h3 className="font-display text-display-sm text-primary">{current.label}</h3>
                  <p className="mt-3 text-lg text-foreground/75">{current.body}</p>
                  <Button asChild className="mt-6 rounded-full" size="lg">
                    <Link href={`/discover?craving=${current.query}`}>
                      {cta}
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
