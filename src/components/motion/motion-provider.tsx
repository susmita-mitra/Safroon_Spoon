"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Global Motion config: honours the OS reduced-motion setting for every Motion component. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </MotionConfig>
  );
}
