"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Motion-owned hover/tap lift for cards. MotionConfig handles reduced motion. */
export function InteractiveCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      whileHover={{ y: -6 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className={cn("h-full", className)}
    >
      {children}
    </motion.div>
  );
}
