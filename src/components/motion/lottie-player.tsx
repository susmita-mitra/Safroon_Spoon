"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";

// The light engine (no expressions) is ~3x smaller; loaded only when rendered.
const LottieLight = dynamic(() => import("lottie-react").then((m) => m.LottieLight), {
  ssr: false,
  loading: () => null,
});

/**
 * Decorative Lottie illustration. Always pair with visible text that carries the
 * meaning — the animation itself is aria-hidden. Reduced motion → last frame, static.
 */
export function LottiePlayer({
  data,
  className,
  loop = false,
}: {
  data: object;
  className?: string;
  loop?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <LottieLight
      src={data}
      autoplay={!reduce}
      loop={reduce ? false : loop}
      aria-hidden
      className={className}
    />
  );
}
