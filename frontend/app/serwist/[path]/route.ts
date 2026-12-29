import { spawnSync } from "node:child_process";
import { createSerwistRoute } from "@serwist/turbopack";

// A revisão muda a cada commit e força a atualização das páginas pré-armazenadas.
function revisaoAtual(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout?.trim();
  return sha && /^[0-9a-f]{40}$/.test(sha) ? sha : crypto.randomUUID();
}

const revision = revisaoAtual();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  additionalPrecacheEntries: [
    { url: "/coleta", revision },
    { url: "/coleta/teste", revision },
    { url: "/~offline", revision },
  ],
  // Padrão do Serwist acrescido das fontes (woff2), para a letra Montserrat também funcionar sem internet.
  globPatterns: [".next/static/**/*.{js,css,html,ico,png,svg,webp,json,webmanifest,woff2}", "public/**/*"],
  swSrc: "app/sw.ts",
  useNativeEsbuild: true,
});
