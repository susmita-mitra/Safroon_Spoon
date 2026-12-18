import { ImageResponse } from "next/og";
import { BRAND_HEX } from "@/components/brand/logo-mark";

export const alt = "Saffron Spoon — A Taste of Home, Everywhere.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social card. Latin text only: the OG renderer's bundled font has no Bengali glyphs. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: BRAND_HEX.ivory,
          position: "relative",
          padding: 80,
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -160,
            top: -40,
            width: 700,
            height: 700,
            borderRadius: 9999,
            background: BRAND_HEX.forest,
            display: "flex",
          }}
        />
        <svg
          width="300"
          height="300"
          viewBox="0 0 64 64"
          style={{ position: "absolute", right: 90, top: 165 }}
        >
          <g fill="none" stroke={BRAND_HEX.saffron} strokeWidth="3.2" strokeLinecap="round">
            <path d="M23 25c-3.2-3.6 3.2-5.6 0-9.6" />
            <path d="M32 24c-3.6-4 3.6-6.4 0-11" />
            <path d="M41 25c-3.2-3.6 3.2-5.6 0-9.6" />
          </g>
          <path d="M12 33h40a20 18 0 0 1-40 0Z" fill={BRAND_HEX.ivory} />
          <rect x="9.5" y="30" width="45" height="5" rx="2.5" fill={BRAND_HEX.terracotta} />
          <rect x="25" y="49.5" width="14" height="3.5" rx="1.75" fill={BRAND_HEX.ivory} />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", maxWidth: 640 }}>
          <div style={{ fontSize: 30, color: BRAND_HEX.terracottaDeep, letterSpacing: 6, fontWeight: 700 }}>
            SAFFRON SPOON
          </div>
          <div style={{ fontSize: 86, color: BRAND_HEX.forest, lineHeight: 1.02, marginTop: 24, fontWeight: 700 }}>
            A taste of home, everywhere.
          </div>
          <div style={{ fontSize: 30, color: BRAND_HEX.forest, marginTop: 28, opacity: 0.8 }}>
            Home chefs · Caterers · Authentic food near you
          </div>
        </div>
      </div>
    ),
    size,
  );
}
