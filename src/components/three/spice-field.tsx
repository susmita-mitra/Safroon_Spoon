"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { qualityTier, readCapabilitySignals, type QualityTier } from "@/lib/motion/capability";
import { cn } from "@/lib/utils";

// three/R3F live in their own chunk, fetched only on capable devices.
const SpiceFieldScene = dynamic(() => import("./spice-field-scene"), { ssr: false, loading: () => null });

/**
 * Decorative 3D spice layer for marketplace headers. Renders NOTHING on the server,
 * under reduced motion, without WebGL, or with Save-Data (no poster needed: the
 * header is complete without it). Pauses when off-screen or the tab is hidden.
 */
export function SpiceField({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tier, setTier] = useState<QualityTier>("static");
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client capability probe
    setTier(qualityTier(readCapabilitySignals()));
    const el = ref.current;
    const io = el ? new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "50px" }) : null;
    if (el && io) io.observe(el);
    const onVis = () => setPageVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      // Keep the text side calm: spices fade in towards the right edge only.
      className={cn("pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_right,transparent_0%,transparent_40%,black_75%)]", className)}
      data-quality={tier}
    >
      {tier !== "static" ? (
        <div className={cn("absolute inset-0 transition-opacity duration-cinematic", ready ? "opacity-100" : "opacity-0")}>
          <SpiceFieldScene tier={tier} active={inView && pageVisible} onReady={() => setReady(true)} />
        </div>
      ) : null}
    </div>
  );
}
