/**
 * Motion design system. Mirrors the CSS custom properties in globals.css.
 *
 * Ownership rule (never violate): one library per element.
 *   - GSAP/ScrollTrigger → cinematic DOM sections tagged `data-gsap`
 *   - Motion for React   → interactive React components (cards, modals, nav, forms)
 *   - React Three Fiber  → its own <canvas> only
 *   - Lenis              → document scroll only (public marketing routes)
 *   - Lottie             → self-contained illustration players
 */

export const duration = {
  instant: 0.1,
  fast: 0.18,
  base: 0.28,
  slow: 0.48,
  cinematic: 0.9,
} as const;

/** Cubic-bezier tuples for Motion; GSAP equivalents in `gsapEase`. */
export const ease = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
  spring: [0.34, 1.56, 0.64, 1],
} as const;

export const gsapEase = {
  out: "expo.out",
  inOut: "power3.inOut",
  spring: "back.out(1.6)",
} as const;

export const stagger = {
  tight: 0.04,
  base: 0.08,
  loose: 0.14,
} as const;

/** Shared Motion presets. Pair with `useReducedMotion()` → use `reduced` variants. */
export const presets = {
  fadeUp: {
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: duration.slow, ease: ease.out },
  },
  fadeIn: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: duration.base, ease: ease.out },
  },
  scaleIn: {
    initial: { opacity: 0, scale: 0.96 },
    animate: { opacity: 1, scale: 1 },
    transition: { duration: duration.base, ease: ease.out },
  },
  reduced: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: duration.instant },
  },
} as const;

/** Breakpoint under which heavy effects (3D, parallax, pinning) degrade. */
export const MOBILE_MOTION_BREAKPOINT = 768;
