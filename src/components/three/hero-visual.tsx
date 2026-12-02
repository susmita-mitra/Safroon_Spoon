"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { qualityTier, readCapabilitySignals, type QualityTier } from "@/lib/motion/capability";
import { cn } from "@/lib/utils";
import { HeroPoster } from "./hero-poster";

// three/R3F/drei live in their own chunk, fetched only on capable devices.
const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false, loading: () => null });

/**
 * Poster first, 3D second. The poster is always in the DOM (instant paint, no CLS);
 * the canvas fades in over it when ready. Rendering pauses when the hero is
 * off-screen or the tab is hidden, so no GPU time is wasted while reading below.
 */
export function HeroVisual({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tier, setTier] = useState<QualityTier>("static");
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Capability can only be read in the browser; static is the SSR-safe default.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client capability probe
    setTier(qualityTier(readCapabilitySignals()));
    const el = ref.current;
    const io = el
      ? new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "100px" })
      : null;
    if (el && io) io.observe(el);
    const onVis = () => setPageVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const show3d = tier !== "static";

  return (
    <div ref={ref} className={cn("relative", className)} data-quality={tier}>
      <HeroPoster
        className={cn(
          "absolute inset-0 size-full transition-opacity duration-cinematic",
          show3d && ready ? "opacity-0" : "opacity-100",
        )}
      />
      {show3d ? (
        <div className={cn("absolute inset-0 transition-opacity duration-cinematic", ready ? "opacity-100" : "opacity-0")}>
          <HeroScene tier={tier} active={inView && pageVisible} onReady={() => setReady(true)} />
        </div>
      ) : null}
    </div>
  );
}
