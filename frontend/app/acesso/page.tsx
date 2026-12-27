import type { Metadata } from "next";
import { DefinirSenha } from "@/components/web/DefinirSenha";
import { TelaAcesso } from "@/components/web/TelaAcesso";

// "no-referrer": o endereço desta página carrega o código do convite.
export const metadata: Metadata = { title: "Criar senha", referrer: "no-referrer", robots: { index: false } };

export default function PaginaAcesso() {
  return (
    <TelaAcesso titulo="Criar senha">
      <DefinirSenha />
    </TelaAcesso>
  );
}
