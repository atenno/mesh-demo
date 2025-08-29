import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
              "connect-src 'self' https://sandbox-integration-api.meshconnect.com https://sandbox-web.meshconnect.com",
              "frame-src https://sandbox-web.meshconnect.com https://web.meshconnect.com",
              "img-src 'self' data: https:",
              "style-src 'self' 'unsafe-inline'",
            ].join("; "),
          },
          { key: "X-Frame-Options", value: "ALLOWALL" },
        ],
      },
    ];
  },
};

export default nextConfig;
