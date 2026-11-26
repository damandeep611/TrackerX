import { ImageResponse } from "next/og";

// iOS home-screen icon: the same mark as app/icon.svg, dark variant (iOS rounds the corners itself).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#111114",
        }}
      >
        <svg width="150" height="150" viewBox="0 0 64 64">
          <g fill="none" strokeLinecap="round">
            <circle cx="32" cy="32" r="19" strokeWidth="6" stroke="rgba(255,255,255,0.14)" />
            <circle
              cx="32"
              cy="32"
              r="19"
              strokeWidth="6"
              stroke="#3B82F6"
              strokeDasharray="83.6 119.4"
              transform="rotate(-90 32 32)"
            />
            <path d="M32 32V20.5M32 32l7.5 4.5" strokeWidth="4.5" strokeLinejoin="round" stroke="#FAFAFA" />
          </g>
          <circle cx="32" cy="32" r="3.25" fill="#FAFAFA" />
        </svg>
      </div>
    ),
    size
  );
}
