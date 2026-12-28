"use client";

// Escolha da análise ou do gráfico e das variáveis (plano, seções 6.5.1 a 6.5.3). Cada técnica só oferece as
// variáveis que aceita (papel calculado no servidor a partir do nível de mensuração e do tratamento).

import { useId, useState } from "react";
import { Botao } from "@/components/web/ui";
import {
  GRAFICOS,
  METODOS,
  aceitas,
  gruposIniciais,
  separamGrupos,
  type PedidoAnalise,
  type PedidoGrafico,
  type Preparo,
  type TipoGrafico,
  type Variavel,
} from "@/lib/analise";

const CAMPO = "mt-1 block min-h-11 w-full rounded-lg border-2 border-borda bg-white px-3 py-2 text-terra-900";

export type Escolha = { tipo: "analise"; pedido: PedidoAnalise } | { tipo: "grafico"; pedido: PedidoGrafico };

type Regra = { minimo: number; maximo: number; candidatas: Variavel[]; grupos: Variavel[]; grupoOpcional: boolean; dois: boolean | null };

function regra(preparo: Preparo, escolha: string): Regra | undefined {
  const [tipo, chave] = escolha.split(":");
  if (tipo === "analise") {
    const t = preparo.tecnicas.find((x) => x.chave === chave);
    if (!t) return undefined;
    return {
      minimo: t.minimo,
      maximo: t.maximo,
      candidatas: aceitas(preparo.variaveis, t.papeis),
      grupos: t.grupo.length ? separamGrupos(preparo.variaveis, t.grupo) : [],
      grupoOpcional: false,
      dois: t.dois_grupos,
    };
  }
  const g = GRAFICOS[chave as TipoGrafico];
  if (!g) return undefined;
  return {
    minimo: g.minimo,
    maximo: g.maximo,
    candidatas: aceitas(preparo.variaveis, g.papeis, g.so_escala),
    grupos: g.grupo ? separamGrupos(preparo.variaveis, ["nominal", "ordinal", "opcao"]) : [],
    grupoOpcional: true,
    dois: null,
  };
}

const rotuloVariavel = (v: Variavel) => `${v.nome}: ${v.enunciado}`;

export function NovaAnalise({ preparo, ocupado, aoPedir }: { preparo: Preparo; ocupado: boolean; aoPedir: (e: Escolha) => void }) {
  const [escolha, setEscolha] = useState("");
  const [variaveis, setVariaveis] = useState<string[]>([]);
  const [grupo, setGrupo] = useState("");
  const [grupos, setGrupos] = useState<number[]>([]);
  const [metodo, setMetodo] = useState<keyof typeof METODOS>("pearson");
  const ids = { escolha: useId(), variavel: useId(), grupo: useId(), metodo: useId() };
  const r = regra(preparo, escolha);
  const [tipo, chave] = escolha.split(":");
  const tecnica = preparo.tecnicas.find((t) => t.chave === chave);
  const variavelDoGrupo = r?.grupos.find((v) => v.nome === grupo);

  const trocar = (nova: string) => {
    setEscolha(nova);
    setVariaveis([]);
    setGrupo("");
    setGrupos([]);
  };
  const trocarGrupo = (nome: string) => {
    setGrupo(nome);
    setGrupos(gruposIniciais(r?.grupos.find((v) => v.nome === nome), r?.dois ?? null));
  };
  const marcar = (nome: string, marcado: boolean) =>
    setVariaveis((atual) => (marcado ? [...atual, nome] : atual.filter((n) => n !== nome)));

  const faltaGrupo = r && r.grupos.length > 0 && !r.grupoOpcional && !grupo;
  const gruposErrados = r?.dois === true ? grupos.length !== 2 : r?.dois === false ? grupos.length < 3 : false;
  const pronto =
    r && variaveis.length >= r.minimo && variaveis.length <= Math.max(r.maximo, r.minimo) && !faltaGrupo && !(grupo && gruposErrados);

  const pedir = () => {
    if (!r || !pronto) return;
    if (tipo === "analise") {
      aoPedir({
        tipo: "analise",
        pedido: {
          tecnica: chave,
          variaveis,
          ...(grupo ? { grupo, grupos } : {}),
          ...(tecnica?.metodos.length ? { metodo } : {}),
        },
      });
    } else {
      aoPedir({ tipo: "grafico", pedido: { tipo: chave as TipoGrafico, variaveis, ...(grupo ? { grupo } : {}) } });
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={ids.escolha} className="rotulo font-semibold">
          O que você quer ver?
        </label>
        <select id={ids.escolha} className={CAMPO} value={escolha} onChange={(e) => trocar(e.target.value)}>
          <option value="">Escolha uma análise ou um gráfico</option>
          <optgroup label="Análises">
            {preparo.tecnicas.map((t) => (
              <option key={t.chave} value={`analise:${t.chave}`}>
                {t.nome}
              </option>
            ))}
          </optgroup>
          <optgroup label="Gráficos">
            {preparo.graficos.map((g) => (
              <option key={g} value={`grafico:${g}`}>
                {GRAFICOS[g].nome}
              </option>
            ))}
          </optgroup>
        </select>
        {tecnica && <p className="mt-1 text-sm">{tecnica.descricao}</p>}
      </div>

      {r && r.maximo > 0 && r.candidatas.length === 0 && (
        <p className="rounded-lg bg-creme p-3">Nenhuma pergunta do formulário serve para esta escolha.</p>
      )}

      {r && r.maximo === 1 && r.candidatas.length > 0 && (
        <div>
          <label htmlFor={ids.variavel} className="rotulo font-semibold">
            Variável
          </label>
          <select id={ids.variavel} className={CAMPO} value={variaveis[0] ?? ""} onChange={(e) => setVariaveis(e.target.value ? [e.target.value] : [])}>
            <option value="">Escolha a variável</option>
            {r.candidatas.map((v) => (
              <option key={v.nome} value={v.nome}>
                {rotuloVariavel(v)}
              </option>
            ))}
          </select>
        </div>
      )}

      {r && r.maximo > 1 && r.candidatas.length > 0 && (
        <fieldset>
          <legend className="rotulo font-semibold">
            Variáveis ({r.minimo === r.maximo ? r.minimo : `de ${r.minimo} a ${r.maximo}`})
          </legend>
          <div className="mt-1 grid max-h-72 gap-1 overflow-y-auto rounded-lg border-2 border-borda bg-white p-2 md:grid-cols-2">
            {r.candidatas.map((v) => (
              <label key={v.nome} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={variaveis.includes(v.nome)}
                  disabled={!variaveis.includes(v.nome) && variaveis.length >= r.maximo}
                  onChange={(e) => marcar(v.nome, e.target.checked)}
                />
                {rotuloVariavel(v)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {tecnica && tecnica.metodos.length > 0 && (
        <div>
          <label htmlFor={ids.metodo} className="rotulo font-semibold">
            Coeficiente
          </label>
          <select id={ids.metodo} className={CAMPO} value={metodo} onChange={(e) => setMetodo(e.target.value as keyof typeof METODOS)}>
            {Object.entries(METODOS).map(([v, nome]) => (
              <option key={v} value={v}>
                {nome}
                {v === "pearson" ? " (números)" : " (postos: ordinais ou sem normalidade)"}
              </option>
            ))}
          </select>
        </div>
      )}

      {r && r.grupos.length > 0 && (
        <div>
          <label htmlFor={ids.grupo} className="rotulo font-semibold">
            {r.grupoOpcional ? "Separar por (opcional)" : "Grupos definidos por"}
          </label>
          <select id={ids.grupo} className={CAMPO} value={grupo} onChange={(e) => trocarGrupo(e.target.value)}>
            <option value="">{r.grupoOpcional ? "Sem separar" : "Escolha a variável dos grupos"}</option>
            {r.grupos.map((v) => (
              <option key={v.nome} value={v.nome}>
                {rotuloVariavel(v)}
              </option>
            ))}
          </select>
        </div>
      )}

      {variavelDoGrupo && r?.dois !== null && r?.dois !== undefined && (
        <fieldset>
          <legend className="rotulo font-semibold">{r.dois ? "Os dois grupos a comparar" : "Grupos a comparar (três ou mais)"}</legend>
          <div className="mt-1 flex flex-wrap gap-x-5">
            {variavelDoGrupo.opcoes.map((o) => {
              const valor = Number(o.valor);
              return (
                <label key={valor} className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={grupos.includes(valor)}
                    onChange={(e) => setGrupos((g) => (e.target.checked ? [...g, valor] : g.filter((x) => x !== valor)))}
                  />
                  {o.rotulo}
                </label>
              );
            })}
          </div>
          {gruposErrados && <p className="text-sm">{r.dois ? "Marque exatamente dois grupos." : "Marque ao menos três grupos."}</p>}
        </fieldset>
      )}

      <Botao disabled={!pronto || ocupado} onClick={pedir}>
        {ocupado ? "Calculando…" : tipo === "grafico" ? "Gerar gráfico" : "Calcular"}
      </Botao>
    </div>
  );
}
