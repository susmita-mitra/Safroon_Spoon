/**
 * Static illustrated twin of the 3D hero: same ingredients, same palette.
 * Server-rendered, so it's the instant first paint, the reduced-motion / no-WebGL
 * fallback, and the visual while the 3D chunk loads.
 */
export function HeroPoster({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 600" className={className} aria-hidden>
      <defs>
        <radialGradient id="hp-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ebb353" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ebb353" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hp-chili" x1="0" x2="1">
          <stop offset="0" stopColor="#d0583a" />
          <stop offset="1" stopColor="#a63a24" />
        </linearGradient>
        <radialGradient id="hp-tomato" cx="38%" cy="35%" r="70%">
          <stop offset="0" stopColor="#e86a4c" />
          <stop offset="1" stopColor="#a8361f" />
        </radialGradient>
      </defs>
      <circle cx="300" cy="300" r="280" fill="url(#hp-glow)" />
      {/* cinnamon */}
      <g transform="translate(150 150) rotate(-35)">
        <rect x="-70" y="-14" width="140" height="28" rx="14" fill="#9a5a32" />
        <rect x="-70" y="-6" width="140" height="6" rx="3" fill="#7a4127" opacity="0.6" />
      </g>
      {/* chili */}
      <path d="M330 150 C 390 150, 430 190, 470 250" stroke="url(#hp-chili)" strokeWidth="30" strokeLinecap="round" fill="none" />
      <path d="M322 150 l-26 -14" stroke="#4f7a3a" strokeWidth="9" strokeLinecap="round" />
      {/* leaf */}
      <path d="M300 300 q 70 -40 40 -130 q -80 40 -40 130 Z" fill="#3f7a4a" />
      <path d="M300 300 q 25 -55 40 -130" stroke="#2c5a37" strokeWidth="3" fill="none" />
      {/* tomato */}
      <circle cx="190" cy="350" r="66" fill="url(#hp-tomato)" />
      <path d="M190 290 l10 14 l16 -4 l-8 14 l12 10 l-16 2 l-4 16 l-10 -12 l-10 12 l-4 -16 l-16 -2 l12 -10 l-8 -14 l16 4 Z" fill="#4f7a3a" />
      <ellipse cx="170" cy="328" rx="16" ry="9" fill="#fff" opacity="0.35" />
      {/* star anise */}
      <g transform="translate(400 410)" fill="#7a4127">
        {Array.from({ length: 8 }).map((_, i) => (
          <ellipse key={i} cx="0" cy="-30" rx="11" ry="30" transform={`rotate(${i * 45})`} />
        ))}
        <circle r="10" fill="#5e311d" />
      </g>
      {/* cardamom */}
      <rect x="250" y="450" width="60" height="26" rx="13" fill="#a8c08a" transform="rotate(25 280 463)" />
      <rect x="90" y="250" width="48" height="22" rx="11" fill="#a8c08a" transform="rotate(-50 114 261)" />
      {/* lentils */}
      {[
        [120, 470], [150, 500], [360, 520], [470, 330], [500, 380], [430, 120], [260, 110], [90, 400], [520, 470], [330, 250],
      ].map(([x, y]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="9" ry="6" fill="#e39a4a" />
      ))}
    </svg>
  );
}
