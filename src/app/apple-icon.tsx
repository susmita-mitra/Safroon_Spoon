import { ImageResponse } from "next/og";
import { BRAND_HEX } from "@/components/brand/logo-mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** iOS home-screen icon: full-bleed forest tile (iOS applies its own corner mask). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: BRAND_HEX.forest }}>
        <svg width="180" height="180" viewBox="0 0 64 64">
          <g fill="none" stroke={BRAND_HEX.saffron} strokeWidth="3.2" strokeLinecap="round">
            <path d="M23 25c-3.2-3.6 3.2-5.6 0-9.6" />
            <path d="M32 24c-3.6-4 3.6-6.4 0-11" />
            <path d="M41 25c-3.2-3.6 3.2-5.6 0-9.6" />
          </g>
          <path d="M12 33h40a20 18 0 0 1-40 0Z" fill={BRAND_HEX.ivory} />
          <rect x="9.5" y="30" width="45" height="5" rx="2.5" fill={BRAND_HEX.terracotta} />
          <rect x="25" y="49.5" width="14" height="3.5" rx="1.75" fill={BRAND_HEX.ivory} />
        </svg>
      </div>
    ),
    size,
  );
}
