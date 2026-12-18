"use client";

import { useEffect, useRef } from "react";
import { gsap } from "./gsap";

// Small food bits that tumble off the cursor (content policy: chicken burger, pizza, greens…).
const FOODS = ["🍔", "🍕", "🥬", "🍗", "🌶️", "🍋", "🧅", "🥕"];
const MAX_ALIVE = 14;

/**
 * Decorative cursor trail for marketing pages. Mouse / trackpad only (fine pointer),
 * off under reduced motion, never catches clicks, hidden from assistive tech.
 */
export function FoodCursor() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = layer.current;
    if (!root) return;
    const ok = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!ok.matches) return;

    let lastX = 0, lastY = 0, lastT = 0, i = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const now = performance.now();
      if (Math.hypot(e.clientX - lastX, e.clientY - lastY) < 44 || now - lastT < 80) return;
      if (root.childElementCount >= MAX_ALIVE) return;
      lastX = e.clientX; lastY = e.clientY; lastT = now;

      const bit = document.createElement("span");
      bit.textContent = FOODS[i++ % FOODS.length];
      bit.className = "absolute top-0 left-0 select-none leading-none";
      bit.style.fontSize = `${gsap.utils.random(22, 34, 1)}px`;
      root.appendChild(bit);
      gsap.set(bit, { x: e.clientX - 10, y: e.clientY - 10, scale: 0, rotate: gsap.utils.random(-60, 60) });
      gsap.timeline({ onComplete: () => bit.remove() })
        .to(bit, { scale: 1, duration: 0.25, ease: "back.out(2)" })
        .to(bit, {
          x: `+=${gsap.utils.random(-50, 50)}`,
          y: `+=${gsap.utils.random(30, 80)}`,
          rotate: `+=${gsap.utils.random(-220, 220)}`,
          autoAlpha: 0,
          scale: 0.5,
          duration: 1.1,
          ease: "power2.in",
        });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      gsap.killTweensOf(root.children);
      root.replaceChildren();
    };
  }, []);

  return <div ref={layer} aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" />;
}
