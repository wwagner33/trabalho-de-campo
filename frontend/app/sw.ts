/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Respostas da API nunca são guardadas pelo service worker: podem conter dados das pesquisas.
// O que a coleta precisa sem internet é guardado pelo próprio aplicativo, no IndexedDB (plano, seção 6.3.2).
// Esta regra vem antes das regras padrão porque a primeira regra que combina é a que vale.
const apiSemCache: RuntimeCaching = {
  matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/api/"),
  handler: new NetworkOnly(),
};

// Nem as respostas do serviço de contas (Supabase Auth): trazem dados da pessoa e da sessão.
const contasSemCache: RuntimeCaching = {
  matcher: ({ sameOrigin, url }) => !sameOrigin && url.pathname.startsWith("/auth/v1/"),
  handler: new NetworkOnly(),
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [apiSemCache, contasSemCache, ...defaultCache],
  fallbacks: {
    entries: [{ url: "/~offline", matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();
