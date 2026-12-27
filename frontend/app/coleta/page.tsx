import type { Metadata } from "next";
import AppColeta from "@/components/coleta/AppColeta";

export const metadata: Metadata = { title: "Coleta em campo" };

// Página estática: o service worker a guarda no aparelho e ela abre sem internet.
export const dynamic = "force-static";

export default function PaginaColeta() {
  return <AppColeta />;
}
