import type { SVGProps } from "react";

/**
 * KhaiKhai monogram: a steaming handi (bowl) — home cooking, warmth, sharing.
 * Pure paths (no text) so it renders identically as favicon, app icon and UI.
 * Brand hexes are sRGB conversions of the OKLCH tokens in globals.css.
 */
export const BRAND_HEX = {
  forest: "#1b412e",
  forestDeep: "#0a2015",
  ivory: "#faf6ee",
  terracotta: "#c45e39",
  terracottaDeep: "#a94c2e",
  saffron: "#ebb353",
} as const;

export type LogoMarkVariant = "color" | "ivory" | "forest";

const PALETTES: Record<LogoMarkVariant, { tile: string; bowl: string; rim: string; steam: string }> = {
  color: { tile: BRAND_HEX.forest, bowl: BRAND_HEX.ivory, rim: BRAND_HEX.terracotta, steam: BRAND_HEX.saffron },
  ivory: { tile: "transparent", bowl: BRAND_HEX.ivory, rim: BRAND_HEX.ivory, steam: BRAND_HEX.ivory },
  forest: { tile: "transparent", bowl: BRAND_HEX.forest, rim: BRAND_HEX.forest, steam: BRAND_HEX.forest },
};

/** Raw SVG inner markup, shared by the React component and generated icon files. */
export function logoMarkPaths(variant: LogoMarkVariant = "color") {
  const p = PALETTES[variant];
  return {
    tile: p.tile,
    elements: [
      { d: "M23 25c-3.2-3.6 3.2-5.6 0-9.6", stroke: p.steam },
      { d: "M32 24c-3.6-4 3.6-6.4 0-11", stroke: p.steam },
      { d: "M41 25c-3.2-3.6 3.2-5.6 0-9.6", stroke: p.steam },
    ],
    rim: p.rim,
    bowl: p.bowl,
  };
}

export function LogoMark({
  variant = "color",
  title,
  ...props
}: SVGProps<SVGSVGElement> & { variant?: LogoMarkVariant; title?: string }) {
  const m = logoMarkPaths(variant);
  return (
    <svg
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      {m.tile !== "transparent" ? <rect width="64" height="64" rx="16" fill={m.tile} /> : null}
      {m.elements.map((e) => (
        <path key={e.d} d={e.d} fill="none" stroke={e.stroke} strokeWidth="3.2" strokeLinecap="round" />
      ))}
      <path d="M12 33h40a20 18 0 0 1-40 0Z" fill={m.bowl} />
      <rect x="9.5" y="30" width="45" height="5" rx="2.5" fill={m.rim} />
      <rect x="25" y="49.5" width="14" height="3.5" rx="1.75" fill={m.bowl} />
    </svg>
  );
}
