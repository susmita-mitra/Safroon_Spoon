/**
 * Homepage intro (server-rendered, CSS-animated): "Spoonie", the Saffron Spoon mascot (an
 * original drawing: a saffron spoon in a chef's hat), drops in, waves and winks; the wordmark
 * rises beneath it, then the curtain lifts at ~1.75 s. Decorative (aria-hidden), never catches
 * clicks (pointer-events: none), hidden entirely under reduced motion. Timing is mirrored in
 * hero-stage.tsx (the hero's entrance waits for the curtain).
 */
export function IntroCurtain({ tagline }: { tagline: string }) {
  return (
    <div aria-hidden className="kk-intro pointer-events-none fixed inset-0 z-[60] grid place-items-center bg-night text-cream">
      <div className="flex flex-col items-center text-center">
        <Spoonie className="kk-mascot mb-2 h-[clamp(9rem,30vh,15rem)] w-auto" />
        <div className="overflow-hidden pb-2">
          <p className="kk-intro-word font-display text-[clamp(2.75rem,7.5vw,5.75rem)] leading-none font-semibold tracking-tight">Saffron Spoon</p>
        </div>
        <div className="kk-intro-line mx-auto mt-4 h-px w-40 bg-saffron" />
        <p className="kk-intro-tag mt-4 text-xs font-semibold tracking-[0.35em] text-cream-muted uppercase">{tagline}</p>
      </div>
    </div>
  );
}

/** Spoonie: saffron bowl with a face, chef's toque, lavender handle, one waving arm. */
export function Spoonie({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 200" className={className} focusable="false">
      <defs>
        <linearGradient id="spoonie-bowl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd98a" />
          <stop offset="0.55" stopColor="#f5b23d" />
          <stop offset="1" stopColor="#e0861a" />
        </linearGradient>
        <linearGradient id="spoonie-handle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c4a8ff" />
          <stop offset="1" stopColor="#9b5cf0" />
        </linearGradient>
      </defs>

      {/* Sparkles */}
      <path className="kk-mascot-spark" d="M18 44 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" fill="#f0abfc" />
      <path className="kk-mascot-spark kk-mascot-spark-2" d="M122 30 l2.4 6 6 2.4 -6 2.4 -2.4 6 -2.4 -6 -6 -2.4 6 -2.4z" fill="#ffd98a" />
      <path className="kk-mascot-spark kk-mascot-spark-3" d="M128 118 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#c4a8ff" />

      <g className="kk-mascot-body">
        {/* Handle */}
        <rect x="63" y="104" width="14" height="78" rx="7" fill="url(#spoonie-handle)" />
        <circle cx="70" cy="184" r="10" fill="#9b5cf0" />
        {/* Resting arm (left) */}
        <path d="M38 86 q-12 10 -8 22" fill="none" stroke="#c4a8ff" strokeWidth="5" strokeLinecap="round" />
        <circle cx="30" cy="109" r="5" fill="#c4a8ff" />
        {/* Waving arm (right) */}
        <g className="kk-mascot-wave">
          <path d="M102 84 q12 -6 14 -20" fill="none" stroke="#c4a8ff" strokeWidth="5" strokeLinecap="round" />
          <circle cx="116" cy="62" r="5.5" fill="#c4a8ff" />
        </g>
        {/* Bowl */}
        <ellipse cx="70" cy="72" rx="34" ry="38" fill="url(#spoonie-bowl)" />
        <ellipse cx="56" cy="54" rx="7" ry="12" fill="#fff" opacity="0.35" transform="rotate(-22 56 54)" />
        {/* Face */}
        <ellipse cx="58" cy="72" rx="4.5" ry="6" fill="#1c1033" />
        <circle cx="59.6" cy="69.6" r="1.6" fill="#fff" />
        <g className="kk-mascot-wink">
          <ellipse cx="82" cy="72" rx="4.5" ry="6" fill="#1c1033" />
          <circle cx="83.6" cy="69.6" r="1.6" fill="#fff" />
        </g>
        <ellipse cx="50" cy="84" rx="6" ry="3.5" fill="#f0643c" opacity="0.45" />
        <ellipse cx="90" cy="84" rx="6" ry="3.5" fill="#f0643c" opacity="0.45" />
        <path d="M61 85 q9 9 18 0" fill="none" stroke="#1c1033" strokeWidth="3" strokeLinecap="round" />
        {/* Chef's toque */}
        <g className="kk-mascot-hat">
          <circle cx="56" cy="24" r="11" fill="#faf7ff" />
          <circle cx="70" cy="17" r="13" fill="#faf7ff" />
          <circle cx="84" cy="24" r="11" fill="#faf7ff" />
          <rect x="52" y="24" width="36" height="14" rx="4" fill="#faf7ff" />
          <rect x="52" y="34" width="36" height="5" rx="2.5" fill="#e4d8ff" />
        </g>
      </g>
    </svg>
  );
}
