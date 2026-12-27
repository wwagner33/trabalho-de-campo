// Informações simples sobre o aparelho e o modo de abertura do aplicativo.

export type Plataforma = "ios" | "android" | "outro";

export function detectarPlataforma(userAgent: string, maxTouchPoints = 0): Plataforma {
  if (/iPad|iPhone|iPod/.test(userAgent)) return "ios";
  // iPadOS se apresenta como Mac; a tela sensível ao toque o denuncia.
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return "ios";
  if (/Android/.test(userAgent)) return "android";
  return "outro";
}

export function plataformaAtual(): Plataforma {
  if (typeof navigator === "undefined") return "outro";
  return detectarPlataforma(navigator.userAgent, navigator.maxTouchPoints ?? 0);
}

export function estaInstalado(): boolean {
  if (typeof window === "undefined") return false;
  const standaloneIos = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standaloneIos || window.matchMedia("(display-mode: standalone)").matches;
}

export function dataHora(ts: number): string {
  return new Date(ts).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
