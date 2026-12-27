"use client";

import { formatar } from "@/lib/formulario/condicao";
import { alterarPergunta, type Posicao } from "@/lib/formulario/construtor";
import {
  colunas,
  LIMITES,
  MENSURACAO,
  SENSIVEL,
  sensiveisDoTipo,
  TIPOS,
  type Formulario,
  type Mensuracao,
  type Pergunta,
  type Problema,
  type Sensivel,
} from "@/lib/formulario/esquema";

const CELULA = "min-h-10 w-full rounded border-2 border-borda/60 bg-white px-2 py-1 text-terra-900";

/** Visão planilha do dicionário de variáveis (plano, seção 6.2.2), editável nas colunas mais usadas. */
export function Planilha({
  formulario: f,
  problemas,
  editavel,
  aoMudar,
  aoAbrir,
}: {
  formulario: Formulario;
  problemas: Problema[];
  editavel: boolean;
  aoMudar: (f: Formulario) => void;
  aoAbrir: (pos: Posicao) => void;
}) {
  const linhas: { p: Pergunta; pos: Posicao }[] = [];
  f.secoes.forEach((secao, s) => secao.perguntas.forEach((p, q) => p.tipo !== "nota" && linhas.push({ p, pos: { s, q } })));
  const mudar = (pos: Posicao, m: Partial<Pergunta>) => aoMudar(alterarPergunta(f, pos, m));

  if (!linhas.length) return <p>O formulário ainda não tem perguntas.</p>;
  return (
    <div className="overflow-x-auto rounded-cartao bg-white p-3 shadow-sm">
      <table className="w-full min-w-[960px] text-left text-sm">
        <caption className="mb-2 text-left">
          Uma linha por pergunta. A múltipla escolha gera uma coluna por opção nos dados (0 ou 1).
        </caption>
        <thead>
          <tr className="border-b-2 border-borda align-bottom">
            <th scope="col" className="p-2">Variável</th>
            <th scope="col" className="p-2">Enunciado</th>
            <th scope="col" className="p-2">Tipo</th>
            <th scope="col" className="p-2">Valores e rótulos</th>
            <th scope="col" className="p-2">Mensuração</th>
            <th scope="col" className="p-2">Obrigatória</th>
            <th scope="col" className="p-2">Exibir somente se</th>
            <th scope="col" className="p-2">Dado pessoal</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(({ p, pos }) => {
            const erro = problemas.some((x) => x.gravidade === "erro" && x.secao === pos.s + 1 && x.pergunta === pos.q + 1);
            const mensuracoes = MENSURACAO[p.tipo]?.[1] ?? [];
            const nome = p.variavel || `pergunta ${pos.q + 1} da seção ${pos.s + 1}`;
            const cols = colunas(p);
            return (
              <tr key={`${pos.s}-${pos.q}`} className={`border-b border-borda/40 align-top ${erro ? "bg-creme" : ""}`}>
                <td className="p-2">
                  {editavel ? (
                    <input
                      aria-label={`Variável de ${nome}`}
                      maxLength={LIMITES.tamanhos.variavel}
                      spellCheck={false}
                      className={`${CELULA} w-32 font-mono`}
                      value={p.variavel}
                      onChange={(e) => mudar(pos, { variavel: e.target.value.trim().toLowerCase() })}
                    />
                  ) : (
                    <span className="font-mono">{p.variavel}</span>
                  )}
                  {cols.length > 1 && <span className="mt-1 block font-mono text-xs">{cols.join(", ")}</span>}
                  {erro && <span className="mt-1 block font-semibold text-terra-600">✖ com erro</span>}
                </td>
                <td className="p-2">
                  {editavel ? (
                    <textarea
                      aria-label={`Enunciado de ${nome}`}
                      rows={2}
                      maxLength={LIMITES.tamanhos.enunciado}
                      className={`${CELULA} min-w-56`}
                      value={p.enunciado}
                      onChange={(e) => mudar(pos, { enunciado: e.target.value })}
                    />
                  ) : (
                    p.enunciado
                  )}
                </td>
                <td className="p-2">
                  <button type="button" className="text-left underline" onClick={() => aoAbrir(pos)}>
                    {TIPOS[p.tipo] ?? p.tipo}
                  </button>
                </td>
                <td className="p-2">{p.opcoes.map((o) => `${o.valor} = ${o.rotulo}`).join("; ")}</td>
                <td className="p-2">
                  {editavel && mensuracoes.length > 1 ? (
                    <select
                      aria-label={`Mensuração de ${nome}`}
                      className={`${CELULA} min-w-28`}
                      value={p.mensuracao ?? ""}
                      onChange={(e) => mudar(pos, { mensuracao: e.target.value as Mensuracao })}
                    >
                      {mensuracoes.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : (
                    (p.mensuracao ?? "—")
                  )}
                </td>
                <td className="p-2 text-center">
                  <input
                    type="checkbox"
                    aria-label={`${nome} é obrigatória`}
                    className="h-6 w-6 accent-terra-600"
                    disabled={!editavel}
                    checked={p.obrigatoria}
                    onChange={(e) => mudar(pos, { obrigatoria: e.target.checked })}
                  />
                </td>
                <td className="p-2 font-mono">{p.se ? formatar(p.se) : ""}</td>
                <td className="p-2">
                  {editavel ? (
                    <select
                      aria-label={`Dado pessoal em ${nome}`}
                      className={`${CELULA} min-w-48`}
                      value={p.sensivel ?? ""}
                      onChange={(e) => mudar(pos, { sensivel: (e.target.value || null) as Sensivel | null })}
                    >
                      <option value="">Não</option>
                      {sensiveisDoTipo(p.tipo).map((s) => (
                        <option key={s} value={s}>
                          {SENSIVEL[s]}
                        </option>
                      ))}
                    </select>
                  ) : p.sensivel ? (
                    SENSIVEL[p.sensivel]
                  ) : (
                    "Não"
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
