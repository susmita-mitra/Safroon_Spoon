"use client";

import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import type { PointerEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Motion-owned premium hover for cards: a gentle 3D tilt toward the pointer, a lift,
 * and a soft spotlight that follows the cursor. Touch and reduced-motion users get a
 * plain card (no tilt, no glow). The glow layer is decorative and ignores pointer events.
 */
export function InteractiveCard({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(py, [0, 1], [6, -6]), { stiffness: 220, damping: 22 });
  const rotateY = useSpring(useTransform(px, [0, 1], [-7, 7]), { stiffness: 220, damping: 22 });
  const glowX = useTransform(px, (v) => `${v * 100}%`);
  const glowY = useTransform(py, (v) => `${v * 100}%`);
  const glow = useMotionTemplate`radial-gradient(420px circle at ${glowX} ${glowY}, rgb(245 178 61 / 0.22), transparent 60%)`;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };

  // Same element on server and client (no hydration mismatch); effects simply switch off.
  const on = !reduce;
  return (
    <motion.div
      onPointerMove={on ? onMove : undefined}
      onPointerLeave={on ? reset : undefined}
      whileHover={on ? { y: -8 } : undefined}
      whileTap={on ? { scale: 0.985 } : undefined}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      className={cn("group/card relative h-full", className)}
    >
      {children}
      <motion.div
        aria-hidden
        style={{ background: glow }}
        className="pointer-events-none absolute inset-0 z-20 rounded-3xl opacity-0 transition-opacity duration-300 motion-safe:group-hover/card:opacity-100"
      />
    </motion.div>
  );
}
