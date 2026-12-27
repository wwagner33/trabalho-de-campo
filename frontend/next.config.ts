import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

// Somente em desenvolvimento e nos testes automatizados: encaminha /api ao FastAPI local.
// Na Vercel, o encaminhamento de /api é feito pelo vercel.json (Vercel Services).
const apiLocal = process.env.API_LOCAL_URL;

const cabecalhosSeguranca = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/(.*)", headers: cabecalhosSeguranca },
      {
        source: "/serwist/:path*",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  async rewrites() {
    return apiLocal ? [{ source: "/api/:path*", destination: `${apiLocal}/api/:path*` }] : [];
  },
};

export default withSerwist(nextConfig);
