"use client";

import Link from "next/link";
import { useEu } from "@/components/web/Moldura";
import { Erro, ESTILO_BOTAO, Selo, useDados } from "@/components/web/ui";
import { dataBr, PAPEIS, type Papel, type Situacao } from "@/lib/pesquisas";

type Resumo = {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
  situacao: Situacao;
  papel: Papel;
  municipios: number;
  meta_total: number;
};

export default function Pesquisas() {
  const { eu } = useEu();
  const { dados, erro } = useDados<Resumo[]>("/pesquisas");
  const podeCriar = eu.perfil !== "campo";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Minhas pesquisas</h1>
        {podeCriar && (
          <Link href="/pesquisas/nova" className={ESTILO_BOTAO.primario}>
            Nova pesquisa
          </Link>
        )}
      </div>
      <Erro>{erro}</Erro>
      {!dados && !erro && <p role="status">Carregando…</p>}
      {dados?.length === 0 && (
        <p className="rounded-cartao bg-white p-5">
          {podeCriar
            ? "Você ainda não participa de nenhuma pesquisa. Toque em Nova pesquisa para começar."
            : "Você ainda não participa de nenhuma pesquisa. Quando a coordenação incluir você, ela aparece aqui."}
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {dados?.map((p) => (
          <li key={p.id}>
            <Link href={`/pesquisas/${p.id}`} className="block h-full rounded-cartao bg-white p-4 shadow-sm hover:shadow-md">
              <Selo situacao={p.situacao} />
              <h2 className="mt-2 text-lg font-bold">{p.nome}</h2>
              <p>
                {dataBr(p.inicio)} a {dataBr(p.fim)}
              </p>
              <p>
                {p.municipios} município(s) · meta de {p.meta_total} formulários
              </p>
              <p className="text-sm">Seu papel: {PAPEIS[p.papel]}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
