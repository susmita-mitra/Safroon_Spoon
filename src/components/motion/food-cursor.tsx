"use client";

import { useEffect, useRef } from "react";
import { gsap } from "./gsap";

// Small food bits that tumble off the cursor (content policy: chicken burger, pizza, greens…).
const FOODS = ["🍔", "🍕", "🥬", "🍗", "🌶️", "🍋", "🧅", "🥕"];
const MAX_ALIVE = 14;

const INTERACTIVE = "a, button, [role='button'], label, select, summary";

/**
 * Circle cursor (dot + lagging ring) plus a decorative food trail for marketing pages.
 * Mouse / trackpad only (fine pointer), off under reduced motion — the native cursor
 * stays there and on text fields. Never catches clicks, hidden from assistive tech.
 * Over links and buttons the ring turns into a filled gradient bubble with an ↗ arrow.
 */
export function FoodCursor() {
  const layer = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = layer.current;
    if (!root) return;
    const ok = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!ok.matches) return;

    // --- Circle cursor ---
    const html = document.documentElement;
    const d = dot.current!, r = ring.current!;
    gsap.set([d, r], { xPercent: -50, yPercent: -50, autoAlpha: 0 });
    const dx = gsap.quickTo(d, "x", { duration: 0.08 }), dy = gsap.quickTo(d, "y", { duration: 0.08 });
    const rx = gsap.quickTo(r, "x", { duration: 0.35, ease: "power3.out" }), ry = gsap.quickTo(r, "y", { duration: 0.35, ease: "power3.out" });
    let shown = false;
    const follow = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!shown) {
        shown = true;
        html.classList.add("kk-cursor-on");
        gsap.set([d, r], { x: e.clientX, y: e.clientY });
        gsap.to([d, r], { autoAlpha: 1, duration: 0.2 });
      }
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
      const hot = e.target instanceof Element && !!e.target.closest(INTERACTIVE);
      r.toggleAttribute("data-hot", hot);
      d.toggleAttribute("data-hot", hot);
    };
    const leave = () => { shown = false; gsap.to([d, r], { autoAlpha: 0, duration: 0.2 }); };
    const press = () => gsap.to(r, { scale: 0.8, duration: 0.15 });
    const release = () => gsap.to(r, { scale: 1, duration: 0.25, ease: "back.out(3)" });
    window.addEventListener("pointermove", follow, { passive: true });
    document.addEventListener("pointerleave", leave);
    window.addEventListener("pointerdown", press);
    window.addEventListener("pointerup", release);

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
      window.removeEventListener("pointermove", follow);
      document.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("pointerup", release);
      html.classList.remove("kk-cursor-on");
      gsap.killTweensOf([d, r]);
      gsap.killTweensOf(root.children);
      root.replaceChildren();
    };
  }, []);

  return (
    <>
      <div ref={layer} aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" />
      <div aria-hidden className="pointer-events-none fixed top-0 left-0 z-[71]">
        {/* GSAP moves the outer ring; the inner layer spins its gradient (one owner per element). */}
        <div ref={ring} className="group/ring invisible absolute top-0 left-0 size-6 transition-[width,height] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[hot]:size-10">
          {/* On a link / button the bubble slides to the lower right so the link text stays readable. */}
          <div className="relative size-full transition-[translate] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-data-[hot]/ring:translate-x-6 group-data-[hot]/ring:translate-y-6">
            <div className="kk-cursor-ring size-full rounded-full" />
            <svg viewBox="0 0 24 24" className="absolute inset-0 m-auto size-5 scale-0 -rotate-45 text-white opacity-0 transition-[scale,rotate,opacity] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-data-[hot]/ring:scale-100 group-data-[hot]/ring:rotate-0 group-data-[hot]/ring:opacity-100" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 17 17 7M8 7h9v9" />
            </svg>
          </div>
        </div>
        <div ref={dot} className="invisible absolute top-0 left-0 size-1.5 rounded-full bg-[linear-gradient(135deg,#9b5cf0,#f0abfc)] data-[hot]:scale-150" />
      </div>
    </>
  );
}
