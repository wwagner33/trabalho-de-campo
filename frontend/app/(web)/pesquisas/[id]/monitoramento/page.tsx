"use client";

// Painel de monitoramento (plano, seção 6.4). Atualiza a cada 30 segundos com a aba visível; a equipe de campo vê
// só o próprio progresso. O filtro de município vale para tudo abaixo dele, e o mapa tem a tabela como alternativa.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { Evolucao } from "@/components/web/monitoramento/Evolucao";
import { Cartao, ESTILO_BOTAO, Erro, Rolagem } from "@/components/web/ui";
import { api } from "@/lib/api";
import {
  CLASSES,
  COR,
  formularios,
  hora,
  numero,
  percentual,
  quando,
  type Painel,
  type Pontos,
  type Progresso,
} from "@/lib/monitoramento";
import { INTERVALO_MS, useAtualizacaoPeriodica } from "@/lib/useAtualizacao";

const Mapa = dynamic(() => import("@/components/web/monitoramento/Mapa"), {
  ssr: false,
  loading: () => <p className="h-[26rem]">Carregando o mapa…</p>,
});

function Medidor({ p, fina = false }: { p: Progresso; fina?: boolean }) {
  return (
    <div
      className={`${fina ? "h-2" : "h-3"} w-full overflow-hidden rounded-full`}
      style={{ background: COR.trilha }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={p.meta}
      aria-valuenow={Math.min(p.recebidos, p.meta)}
      aria-label={`${numero(p.recebidos)} de ${numero(p.meta)}`}
    >
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, p.percentual)}%`, background: COR.coluna }} />
    </div>
  );
}

function Legenda() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Legenda do mapa">
      <li className="flex items-center gap-2">
        <span className="inline-block h-4 w-5 rounded-sm border border-dashed" style={{ borderColor: COR.contorno }} />
        Nenhum envio
      </li>
      {CLASSES.map((c) => (
        <li key={c.rotulo} className="flex items-center gap-2">
          <span className="inline-block h-4 w-5 rounded-sm" style={{ background: c.cor }} />
          {c.rotulo} da meta
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span className="inline-block h-3 w-3 rounded-full ring-2 ring-white" style={{ background: COR.ponto }} />
        Um formulário
      </li>
      <li className="flex items-center gap-2">
        <span className="mapa-grupo h-6 w-6 text-xs">5</span>
        Formulários próximos (toque para aproximar)
      </li>
      <li className="flex items-center gap-2">
        <span className="mapa-grupo h-6 w-6 text-xs">
          5<span className="mapa-sinal mapa-grupo-sinal">!</span>
        </span>
        Entre eles, algum com sinal de qualidade
      </li>
      <li className="flex items-center gap-2">
        <span className="mapa-sinal h-5 w-5 text-xs">!</span>
        Formulário com sinal de qualidade
      </li>
    </ul>
  );
}

export default function PaginaMonitoramento() {
  const { id } = useParams<{ id: string }>();
  const [municipio, setMunicipio] = useState<number | null>(null);
  const carregar = useCallback(async () => {
    const filtro = municipio ? `?municipio=${municipio}` : "";
    const [painel, pontos] = await Promise.all([
      api<Painel>(`/pesquisas/${id}/monitoramento${filtro}`),
      api<Pontos>(`/pesquisas/${id}/monitoramento/pontos${filtro}`),
    ]);
    return { painel, pontos };
  }, [id, municipio]);
  const { dados, erro, atualizando, atualizarAgora } = useAtualizacaoPeriodica(carregar);
  const linkDoEnvio = useCallback((envio: string) => `/pesquisas/${id}/envios/${envio}`, [id]);

  if (!dados) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  const { painel, pontos } = dados;
  const todos = painel.pesquisa.todos;
  const escolhido = painel.municipios.find((m) => m.codigo === painel.municipio);
  // Enquanto chegam os números de outro município, o quadro anterior fica visível, mais claro.
  const trocando = (painel.municipio ?? null) !== municipio;

  return (
    <>
      <Link href={`/pesquisas/${id}`} className="font-semibold underline">
        ← Voltar à pesquisa
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Monitoramento</h1>
        <p>{painel.pesquisa.nome}</p>
        <p className="text-sm" role="status">
          {atualizando ? "Atualizando…" : `Atualizado às ${hora(painel.atualizado_em)}.`} Atualiza sozinho a cada{" "}
          {INTERVALO_MS / 1000} segundos.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="rotulo block font-semibold">Município</span>
          <select
            className="mt-1 min-h-11 rounded-lg border-2 border-borda bg-white px-3"
            value={municipio ?? ""}
            onChange={(e) => setMunicipio(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Todos os municípios</option>
            {painel.municipios.map((m) => (
              <option key={m.codigo} value={m.codigo}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={ESTILO_BOTAO.secundario} disabled={atualizando} onClick={() => void atualizarAgora()}>
          Atualizar agora
        </button>
      </div>
      <Erro>{erro}</Erro>

      <div className={`space-y-6 transition-opacity ${trocando ? "opacity-60" : ""}`}>
        <Cartao titulo={todos ? (escolhido ? `Progresso em ${escolhido.nome}` : "Progresso geral") : "Seu progresso"}>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-5xl font-semibold" data-testid="recebidos">
              {numero(painel.geral.recebidos)}
            </span>
            <span className="text-lg">
              de {formularios(painel.geral.meta)} da meta{escolhido ? ` de ${escolhido.nome}` : ""} ·{" "}
              <strong data-testid="percentual">{percentual(painel.geral.percentual)}</strong>
            </span>
          </p>
          <div className="mt-3">
            <Medidor p={painel.geral} />
          </div>
          {!todos && <p className="mt-2 text-sm">Só os formulários enviados por você.</p>}
        </Cartao>

        <Cartao titulo="Mapa">
          <Mapa
            municipios={painel.municipios}
            pontos={pontos.features}
            selecionado={municipio}
            aoSelecionar={setMunicipio}
            linkDoEnvio={linkDoEnvio}
          />
          <Legenda />
          <p className="mt-2 text-sm">
            Toque num município para ver só os números dele. Formulários sem localização não aparecem no mapa.
          </p>
        </Cartao>

        <Cartao titulo="Por município">
          <Rolagem rotulo="Tabela por município">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-borda/40">
                  <th scope="col" className="py-2 pr-3">Município</th>
                  <th scope="col" className="py-2 pr-3 text-right">Recebidos</th>
                  <th scope="col" className="py-2 pr-3 text-right">Meta</th>
                  <th scope="col" className="w-1/3 py-2 pr-3">Percentual da meta</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {painel.municipios.map((m) => (
                  <tr
                    key={m.codigo}
                    className={`border-b border-borda/20 ${m.codigo === municipio ? "bg-sol/25" : ""}`}
                    aria-current={m.codigo === municipio ? "true" : undefined}
                  >
                    <th scope="row" className="py-2 pr-3 font-normal">
                      <button
                        type="button"
                        className="min-h-11 text-left font-semibold underline"
                        onClick={() => setMunicipio(m.codigo === municipio ? null : m.codigo)}
                      >
                        {m.nome}
                      </button>
                    </th>
                    <td className="py-2 pr-3 text-right">{numero(m.recebidos)}</td>
                    <td className="py-2 pr-3 text-right">{numero(m.meta)}</td>
                    <td className="py-2 pr-3">
                      <span className="flex items-center gap-2">
                        <span className="w-14 text-right">{percentual(m.percentual)}</span>
                        <Medidor p={m} fina />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Rolagem>
        </Cartao>

        <Cartao titulo="Evolução diária">
          <p className="mb-2 text-sm">Formulários por dia de coleta.</p>
          <Evolucao dias={painel.evolucao} />
        </Cartao>

        <Cartao titulo="Sinais de qualidade">
          <ul className="space-y-2">
            {painel.sinais.map((s) => (
              <li key={s.chave} className="flex flex-wrap justify-between gap-2 border-b border-borda/20 pb-2">
                <span>
                  {s.formularios > 0 && (
                    <span aria-hidden="true" className="mr-1 font-bold text-ambar-texto">
                      ⚠
                    </span>
                  )}
                  {s.rotulo}
                </span>
                <span className="tabular-nums font-semibold">{s.formularios > 0 ? formularios(s.formularios) : "Nenhum"}</span>
              </li>
            ))}
          </ul>
          <Link href={`/pesquisas/${id}/envios`} className="mt-3 inline-block font-semibold underline">
            Ver os formulários recebidos
          </Link>
        </Cartao>

        <Cartao titulo={todos ? "Por pessoa da equipe" : "Seus envios"}>
          <Rolagem rotulo={todos ? "Tabela por pessoa da equipe" : "Tabela dos seus envios"}>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-borda/40">
                  <th scope="col" className="py-2 pr-3">Pessoa</th>
                  <th scope="col" className="py-2 pr-3 text-right">Enviados</th>
                  <th scope="col" className="py-2 pr-3">Última sincronização</th>
                  <th scope="col" className="py-2 pr-3">Esperando envio no aparelho</th>
                </tr>
              </thead>
              <tbody>
                {painel.coletores.map((c) => (
                  <tr key={c.id} className="border-b border-borda/20">
                    <th scope="row" className="py-2 pr-3 font-semibold">{c.nome}</th>
                    <td className="py-2 pr-3 text-right tabular-nums">{numero(c.enviados)}</td>
                    <td className="py-2 pr-3">{c.ultima_sincronizacao ? quando(c.ultima_sincronizacao) : "Nunca"}</td>
                    <td className="py-2 pr-3">
                      {c.pendentes_em
                        ? `${formularios(c.pendentes)} (informado em ${quando(c.pendentes_em)})`
                        : "Sem informação"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Rolagem>
        </Cartao>
      </div>
    </>
  );
}
