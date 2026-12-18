/**
 * Small server-rendered bar chart (one series, one colour, no legend needed).
 * Bars: rounded data-end anchored to the baseline, 2px gap; recessive gridlines;
 * each bar has a native tooltip (<title>) and the figures are repeated in a table
 * underneath, so nothing depends on colour or hover.
 */
export interface BarDatum {
  label: string;
  /** Full label for the tooltip and table (e.g. a long date). */
  full: string;
  value: number;
  display: string;
}

export function BarChart({ title, data, tableLabel, valueLabel, labelEvery = 1 }: { title: string; data: BarDatum[]; tableLabel: string; valueLabel: string; labelEvery?: number }) {
  const W = 640;
  const H = 200;
  const pad = { top: 12, right: 8, bottom: 24, left: 40 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.max(2, slot - 2);
  const ticks = [0, nice / 2, nice];
  const total = data.reduce((s, d) => s + d.value, 0);
  const peak = data.reduce((a, d) => (d.value > a.value ? d : a), data[0] ?? { full: "", value: 0, display: "0", label: "" });
  return (
    <figure className="rounded-3xl bg-card p-5 ring-1 ring-border">
      <figcaption className="mb-3 font-semibold">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${valueLabel} ${total}; ${peak.full} ${peak.display}`} className="h-auto w-full">
        {ticks.map((v) => {
          const y = pad.top + plotH - (v / nice) * plotH;
          return (
            <g key={v}>
              <line x1={pad.left} x2={W - pad.right} y1={y} y2={y} className="stroke-border" strokeWidth={1} />
              <text x={pad.left - 6} y={y + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">{fmt(v)}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / nice) * plotH;
          const x = pad.left + i * slot + (slot - barW) / 2;
          const y = pad.top + plotH - h;
          const r = Math.min(4, barW / 2, h);
          return (
            <g key={d.full}>
              {/* Hit target: the whole column, taller than the bar. */}
              <rect x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} fill="transparent">
                <title>{`${d.full}: ${d.display}`}</title>
              </rect>
              {h > 0 ? (
                <path d={`M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z`} className="pointer-events-none fill-primary" />
              ) : null}
              {i % labelEvery === 0 ? (
                <text x={pad.left + i * slot + slot / 2} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">{d.label}</text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-foreground/80">{tableLabel}</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full">
            <tbody>
              {data.map((d) => (
                <tr key={d.full} className="border-t border-border">
                  <th scope="row" className="py-1 pe-4 text-start font-normal">{d.full}</th>
                  <td className="py-1 text-end tabular-nums">{d.display}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function niceMax(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function fmt(v: number): string {
  return v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(Math.round(v * 10) / 10);
}
