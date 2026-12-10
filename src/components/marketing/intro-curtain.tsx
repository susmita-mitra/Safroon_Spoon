/**
 * Homepage intro (server-rendered, CSS-animated): the Bengali wordmark rises out of a
 * mask, then the curtain lifts after ~1.3 s. Decorative (aria-hidden), never catches
 * clicks (pointer-events: none), hidden entirely under reduced motion.
 */
export function IntroCurtain({ tagline }: { tagline: string }) {
  return (
    <div aria-hidden className="kk-intro pointer-events-none fixed inset-0 z-[60] grid place-items-center bg-night text-cream">
      <div className="text-center">
        <div className="overflow-hidden pb-2">
          <p lang="bn" className="kk-intro-word font-bengali-display text-[clamp(4rem,14vw,11rem)] leading-none font-bold">খাইখাই</p>
        </div>
        <div className="kk-intro-line mx-auto mt-4 h-px w-40 bg-saffron" />
        <p className="mt-4 text-xs font-semibold tracking-[0.35em] text-cream-muted uppercase">{tagline}</p>
      </div>
    </div>
  );
}
