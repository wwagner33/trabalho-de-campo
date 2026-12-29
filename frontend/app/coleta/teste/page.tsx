import type { Metadata } from "next";
import AppColeta from "@/components/coleta/AppColeta";

export const metadata: Metadata = { title: "Teste do aparelho" };

// Aplicativo de prova da Fase 0 (testes do aparelho). Estático: abre sem internet depois da primeira visita.
export const dynamic = "force-static";

export default function PaginaTesteDoAparelho() {
  return <AppColeta />;
}
