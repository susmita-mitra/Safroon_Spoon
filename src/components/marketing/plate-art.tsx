/**
 * Generative top-down "plate" illustration. Deterministic per seed so a cuisine
 * always gets the same composition. Decorative (aria-hidden): meaning is in text.
 */
/** Round so server (Node) and browser Math produce byte-identical SVG (no hydration drift). */
const r2 = (n: number) => Math.round(n * 100) / 100;

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function PlateArt({
  seed,
  palette,
  className,
}: {
  seed: string;
  palette: readonly [string, string, string];
  className?: string;
}) {
  const r = rng(seed);
  const [main, accent, garnish] = palette;
  const blobs = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + r() * 0.6;
    const d = 18 + r() * 22;
    return { x: r2(100 + Math.cos(a) * d), y: r2(100 + Math.sin(a) * d), rx: r2(22 + r() * 16), ry: r2(18 + r() * 14), rot: r2(r() * 180) };
  });
  const dots = Array.from({ length: 14 }, () => ({ x: r2(55 + r() * 90), y: r2(55 + r() * 90), s: r2(2 + r() * 3.5) }));
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <circle cx="100" cy="100" r="96" fill="#fefcf7" />
      <circle cx="100" cy="100" r="96" fill="none" stroke="#e8dfcd" strokeWidth="2" />
      <circle cx="100" cy="100" r="78" fill="none" stroke="#efe7d6" strokeWidth="1.5" />
      {blobs.map((b, i) => (
        <ellipse
          key={i}
          cx={b.x}
          cy={b.y}
          rx={b.rx}
          ry={b.ry}
          transform={`rotate(${b.rot} ${b.x} ${b.y})`}
          fill={i % 2 === 0 ? main : accent}
          opacity={0.92}
        />
      ))}
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.s} fill={garnish} opacity={0.9} />
      ))}
    </svg>
  );
}
