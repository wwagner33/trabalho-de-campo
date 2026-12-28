"use client";

// Peças comuns das telas do aplicativo de coleta: textos curtos, botões grandes (D9).
export { Botao } from "../CartaoTeste";

/** Conteúdo de uma tela; o cabeçalho e o aviso sem internet ficam na raiz do aplicativo. */
export function Tela({ titulo, voltar, children }: { titulo: string; voltar?: () => void; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-5">
      {voltar && (
        <button type="button" onClick={voltar} className="min-h-11 text-lg font-bold underline">
          ← Voltar
        </button>
      )}
      <h1 className="text-2xl font-bold">{titulo}</h1>
      {children}
    </main>
  );
}

export function Alerta({ children, tipo = "erro" }: { children: React.ReactNode; tipo?: "erro" | "aviso" | "ok" }) {
  if (!children) return null;
  const cor = {
    erro: "border-terra-600 bg-white text-terra-600",
    aviso: "border-sol bg-sol/25 text-terra-900",
    ok: "border-verde-texto bg-white text-verde-texto",
  }[tipo];
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-cartao border-2 p-3 font-bold ${cor}`}>
      {children}
    </p>
  );
}

export function Bloco({ children, titulo }: { children: React.ReactNode; titulo?: string }) {
  return (
    <section className="space-y-3 rounded-cartao border border-borda/40 bg-white p-4 shadow-sm" aria-label={titulo}>
      {titulo && <h2 className="text-xl font-bold">{titulo}</h2>}
      {children}
    </section>
  );
}

export const CAMPO = "mt-1 block min-h-12 w-full rounded-lg border-2 border-borda bg-white px-3 py-2 text-lg text-terra-900";

export const quando = (t: number | string) =>
  new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" });

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * Tela de teste da Fase 0, para o reteste dos aparelhos. Fica ao alcance já na criação do PIN e no desbloqueio,
 * sem habilitar o aparelho. Link comum (e não o do Next.js): a navegação inteira é servida pelo service worker
 * mesmo sem internet.
 */
export function LinkDoTeste() {
  return (
    <p className="text-sm">
      <a href="/coleta/teste" className="inline-block min-h-11 py-2 underline">
        Teste do aparelho
      </a>
    </p>
  );
}
