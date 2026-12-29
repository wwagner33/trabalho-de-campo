"use client";

import { useParams } from "next/navigation";
import { EditorFormulario, type EstadoFormulario } from "@/components/formulario/EditorFormulario";
import { Erro, useDados } from "@/components/web/ui";

export default function PaginaFormulario() {
  const { id } = useParams<{ id: string }>();
  const { dados, erro, recarregar } = useDados<EstadoFormulario>(`/pesquisas/${id}/formulario`);
  if (!dados) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  return <EditorFormulario estado={dados} aoRecarregar={recarregar} />;
}
