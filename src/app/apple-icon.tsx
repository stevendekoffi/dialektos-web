import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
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
          background: "#FFFFFF",
          borderRadius: 38,
        }}
      >
        <svg viewBox="0 0 42 36" width="136" height="116">
          <path
            fill="#002E9E"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M2 3H16.5C24.784 3 31.5 9.716 31.5 18C31.5 26.284 24.784 33 16.5 33H2V3ZM8.5 8.8H16.2C21.281 8.8 25.4 12.919 25.4 18C25.4 23.081 21.281 27.2 16.2 27.2H13.1L8.9 30.8L9.9 27.2H8.5V8.8Z"
          />
          <circle cx="36" cy="9" r="3.8" fill="#E11D24" />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
