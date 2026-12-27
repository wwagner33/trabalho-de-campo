import type { Metadata } from "next";
import { Entrar } from "@/components/web/Entrar";
import { TelaAcesso } from "@/components/web/TelaAcesso";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaEntrar() {
  return (
    <TelaAcesso titulo="Entrar">
      <Entrar />
    </TelaAcesso>
  );
}
