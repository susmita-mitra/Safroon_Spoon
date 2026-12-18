import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** iOS home-screen icon: Spoonie's face on a full-bleed purple tile (iOS applies its own corner mask). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "linear-gradient(135deg, #3a1f6b, #1c1033)" }}>
        <svg width="180" height="180" viewBox="0 0 64 64">
          <g transform="translate(32 33) scale(1.08) translate(-32 -33)">
          <rect x="29.5" y="47" width="5" height="12" rx="2.5" fill="#c4a8ff" />
          <circle cx="32" cy="37" r="14.5" fill="#f5b23d" />
          <circle cx="32" cy="41" r="11" fill="#e99a2a" opacity="0.45" />
          <ellipse cx="26.4" cy="31" rx="2.4" ry="4" fill="#ffffff" opacity="0.35" transform="rotate(-22 26.4 31)" />
          <ellipse cx="27" cy="37" rx="2.2" ry="2.9" fill="#1c1033" />
          <ellipse cx="37" cy="37" rx="2.2" ry="2.9" fill="#1c1033" />
          <circle cx="27.8" cy="35.9" r="0.8" fill="#ffffff" />
          <circle cx="37.8" cy="35.9" r="0.8" fill="#ffffff" />
          <ellipse cx="23" cy="42.3" rx="2.6" ry="1.5" fill="#f0643c" opacity="0.5" />
          <ellipse cx="41" cy="42.3" rx="2.6" ry="1.5" fill="#f0643c" opacity="0.5" />
          <path d="M27.5 42.2q4.5 4.6 9 0" fill="none" stroke="#1c1033" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="25" cy="16.5" r="6.5" fill="#faf7ff" />
          <circle cx="32" cy="12.5" r="7.5" fill="#faf7ff" />
          <circle cx="39" cy="16.5" r="6.5" fill="#faf7ff" />
          <rect x="22.5" y="16" width="19" height="9" rx="2.5" fill="#faf7ff" />
          <rect x="22.5" y="22.5" width="19" height="3" rx="1.5" fill="#e4d8ff" />
          <path d="M52 8l1.5 3.8 3.8 1.5-3.8 1.5L52 18.6l-1.5-3.8-3.8-1.5 3.8-1.5z" fill="#ffd98a" />
          </g>
        </svg>
      </div>
    ),
    size,
  );
}
