import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

// Somente em desenvolvimento e nos testes automatizados: encaminha /api ao FastAPI local.
// Na Vercel, o encaminhamento de /api é feito pelo vercel.json (Vercel Services).
const apiLocal = process.env.API_LOCAL_URL;
const desenvolvimento = process.env.NODE_ENV === "development";

// Origem do Supabase, a única de fora com que o navegador conversa (contas e envio de mídia).
// Na Vercel, SUPABASE_URL já existe no build; sem ela, vale o Supabase local ou qualquer projeto em supabase.co.
const supabase = (process.env.SUPABASE_URL ?? (apiLocal ? "http://127.0.0.1:54321" : "https://*.supabase.co")).replace(/\/+$/, "");

/**
 * Política de segurança de conteúdo (CSP nível 3; W3C, 2026). Ver ADR 0011 e D59.
 * - Scripts só da própria origem. `'unsafe-inline'` é inevitável sem nonce: o Next.js grava no HTML os dados da
 *   página em scripts embutidos, inclusive com SRI (testado; `externalBrowserRuntime` ainda não os retira). O
 *   nonce exigiria gerar cada página a cada pedido; elas deixariam de ser estáticas e guardadas pelo service
 *   worker para abrir sem internet. O risco fica contido por não haver HTML montado a partir de dados (React
 *   escapa o texto; não há `innerHTML` nem `dangerouslySetInnerHTML`) e por `connect-src`, que impede o envio
 *   de dados a outras origens.
 * - Estilos aceitam `'unsafe-inline'`: o React grava `style="..."` no HTML (barras e cores do painel) e o Leaflet
 *   posiciona o mapa por estilo. Um estilo injetado não executa código.
 * - Imagens: a própria origem, `data:` (gráficos SVG e código QR), `blob:` (fotos ainda no aparelho) e o
 *   OpenStreetMap. Áudio e vídeo: `blob:` (mídia ainda no aparelho).
 * - `object-src 'none'` e `base-uri 'none'`: o mínimo do ASVS 5.0, requisito 3.4.3 (OWASP, 2025).
 */
const politica = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${desenvolvimento ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "media-src 'self' blob:",
  "font-src 'self'",
  `connect-src 'self' ${supabase}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(apiLocal ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const cabecalhosSeguranca = [
  { key: "Content-Security-Policy", value: politica },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()" },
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
