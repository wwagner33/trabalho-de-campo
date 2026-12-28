"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Campo, Cartao, Erro, useDados } from "@/components/web/ui";
import { semAcento } from "@/lib/pesquisas";

interface Linha {
  id: string;
  finalizada_em: string;
  recebida_em: string;
  revisao_atual: number;
  origem: "sincronizacao" | "copia";
  localidade: string;
  municipio_codigo: number;
  municipio: string;
  municipio_detectado: number | null;
  municipio_detectado_nome: string | null;
  sem_localizacao: boolean;
  coletor: string;
  midias: number;
  midias_recebidas: number;
}

const quando = (t: string) => new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" });

export default function PaginaEnvios() {
  const { id } = useParams<{ id: string }>();
  const { dados, erro } = useDados<{ pesquisa: { nome: string; papel: string }; envios: Linha[] }>(`/pesquisas/${id}/envios`);
  const [busca, setBusca] = useState("");
  if (!dados) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  const termo = semAcento(busca);
  const lista = dados.envios.filter((e) => !termo || semAcento(`${e.municipio} ${e.localidade} ${e.coletor}`).includes(termo));

  return (
    <>
      <Link href={`/pesquisas/${id}`} className="font-semibold underline">
        ← {dados.pesquisa.nome}
      </Link>
      <h1 className="text-2xl font-bold">Formulários recebidos</h1>
      <Cartao>
        <p className="mb-3">
          {dados.envios.length === 1 ? "1 formulário" : `${dados.envios.length} formulários`}
          {dados.pesquisa.papel === "campo" ? " coletados por você." : "."}
        </p>
        <Campo rotulo="Procurar por município, localidade ou pessoa" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b-2 border-borda">
                <th scope="col" className="py-2 pr-3">Finalizado em</th>
                <th scope="col" className="py-2 pr-3">Local</th>
                <th scope="col" className="py-2 pr-3">Coletado por</th>
                <th scope="col" className="py-2 pr-3">Situação</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((e) => {
                const foraDoMunicipio = e.municipio_detectado !== null && e.municipio_detectado !== e.municipio_codigo;
                return (
                  <tr key={e.id} className="border-b border-borda/40 align-top">
                    <td className="py-2 pr-3">
                      <Link href={`/pesquisas/${id}/envios/${e.id}`} className="font-semibold underline">
                        {quando(e.finalizada_em)}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      {e.municipio}
                      {e.localidade && ` · ${e.localidade}`}
                      {foraDoMunicipio && <span className="block text-sm font-semibold text-ambar-texto">⚠ GPS em {e.municipio_detectado_nome}</span>}
                      {e.sem_localizacao && <span className="block text-sm">Sem localização</span>}
                    </td>
                    <td className="py-2 pr-3">{e.coletor}</td>
                    <td className="py-2 pr-3 text-sm">
                      {e.revisao_atual > 1 ? `Retificado (${e.revisao_atual - 1}×)` : "Original"}
                      {e.origem === "copia" && <span className="block">Recuperado de cópia</span>}
                      {e.midias > 0 && (
                        <span className="block">
                          Arquivos: {e.midias_recebidas} de {e.midias}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!lista.length && <p className="py-3">Nenhum formulário{busca ? " encontrado" : " recebido ainda"}.</p>}
        </div>
      </Cartao>
    </>
  );
}
