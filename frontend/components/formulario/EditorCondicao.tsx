"use client";

import { useId, useState } from "react";
import { Botao } from "@/components/web/ui";
import { analisar, ErroCondicao, formatar, type No } from "@/lib/formulario/condicao";
import {
  deSimples,
  NOMES_OPERADORES,
  operadoresPara,
  paraSimples,
  temOpcoes,
  type CondicaoSimples,
  type LinhaCondicao,
} from "@/lib/formulario/construtor";
import type { Pergunta } from "@/lib/formulario/esquema";

const CAMPO = "block min-h-11 w-full rounded-lg border-2 border-borda bg-white px-2 py-1 text-terra-900";

/**
 * "Exibir somente se": linhas simples (pergunta, comparação, valor) ligadas por E ou OU, ou texto na linguagem das
 * condições (compartilhado/README.md) para casos com parênteses.
 */
export function EditorCondicao({
  se,
  anteriores,
  aoMudar,
}: {
  se: No | null;
  anteriores: Pergunta[];
  aoMudar: (se: No | null) => void;
}) {
  const id = useId();
  const inicial = paraSimples(se);
  const [modo, setModo] = useState<"simples" | "texto">(inicial ? "simples" : "texto");
  const [simples, setSimples] = useState<CondicaoSimples>(inicial ?? { conectivo: "e", linhas: [] });
  const [texto, setTexto] = useState(se ? formatar(se) : "");
  const [erroTexto, setErroTexto] = useState("");
  const mapa = new Map(anteriores.map((p) => [p.variavel, p]));

  const mudarSimples = (nova: CondicaoSimples) => {
    setSimples(nova);
    const no = deSimples(nova, mapa);
    aoMudar(no);
    setTexto(no ? formatar(no) : "");
  };
  const mudarLinha = (i: number, mudanca: Partial<LinhaCondicao>) => {
    const linhas = simples.linhas.map((l, j) => (j === i ? { ...l, ...mudanca } : l));
    mudarSimples({ ...simples, linhas });
  };

  if (!anteriores.length)
    return <p className="text-sm">Esta é a primeira pergunta: não há respostas anteriores para criar uma condição.</p>;

  return (
    <fieldset className="space-y-3 rounded-lg border-2 border-borda/50 p-3">
      <legend className="rotulo px-1 font-semibold">Exibir somente se</legend>
      {modo === "simples" ? (
        <>
          {simples.linhas.length === 0 && <p className="text-sm">Sem condição: a pergunta sempre aparece.</p>}
          {simples.linhas.length > 1 && (
            <div>
              <label htmlFor={`${id}-conectivo`} className="rotulo text-sm font-semibold">
                Ligar as condições
              </label>
              <select
                id={`${id}-conectivo`}
                className={CAMPO}
                value={simples.conectivo}
                onChange={(e) => mudarSimples({ ...simples, conectivo: e.target.value as "e" | "ou" })}
              >
                <option value="e">Todas precisam valer (E)</option>
                <option value="ou">Basta uma valer (OU)</option>
              </select>
            </div>
          )}
          {simples.linhas.map((l, i) => {
            const ref = mapa.get(l.var);
            const ops = operadoresPara(ref);
            return (
              <div key={i} className="grid gap-2 rounded-lg bg-creme p-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                <div>
                  <label htmlFor={`${id}-${i}-var`} className="text-sm font-semibold">
                    Pergunta
                  </label>
                  <select
                    id={`${id}-${i}-var`}
                    className={CAMPO}
                    value={l.var}
                    onChange={(e) => {
                      const nova = mapa.get(e.target.value);
                      const op = operadoresPara(nova)[0];
                      const valor = temOpcoes(nova) ? String(nova!.opcoes[0]?.valor ?? "") : "";
                      mudarLinha(i, { var: e.target.value, op, valor });
                    }}
                  >
                    <option value="">Escolha…</option>
                    {anteriores.map((p) => (
                      <option key={p.variavel} value={p.variavel}>
                        {p.variavel}. {p.enunciado.slice(0, 40)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`${id}-${i}-op`} className="text-sm font-semibold">
                    Quando a resposta
                  </label>
                  <select
                    id={`${id}-${i}-op`}
                    className={CAMPO}
                    value={l.op}
                    onChange={(e) => mudarLinha(i, { op: e.target.value as LinhaCondicao["op"] })}
                  >
                    {ops.map((op) => (
                      <option key={op} value={op}>
                        {NOMES_OPERADORES[op]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  {l.op !== "respondida" && (
                    <>
                      <label htmlFor={`${id}-${i}-valor`} className="text-sm font-semibold">
                        Valor
                      </label>
                      {temOpcoes(ref) ? (
                        <select
                          id={`${id}-${i}-valor`}
                          className={CAMPO}
                          value={l.valor}
                          onChange={(e) => mudarLinha(i, { valor: e.target.value })}
                        >
                          {!ref!.opcoes.some((o) => String(o.valor) === l.valor) && (
                            <option value={l.valor}>{l.valor ? `${l.valor} (nenhuma opção tem este código)` : "Escolha…"}</option>
                          )}
                          {ref!.opcoes.map((o) => (
                            <option key={o.valor} value={String(o.valor)}>
                              {o.rotulo || "(sem rótulo)"} ({o.valor})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={`${id}-${i}-valor`}
                          className={CAMPO}
                          value={l.valor}
                          onChange={(e) => mudarLinha(i, { valor: e.target.value })}
                        />
                      )}
                    </>
                  )}
                </div>
                <Botao
                  tipo="secundario"
                  aria-label={`Remover condição ${i + 1}`}
                  onClick={() => mudarSimples({ ...simples, linhas: simples.linhas.filter((_, j) => j !== i) })}
                >
                  ✕
                </Botao>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <Botao
              tipo="secundario"
              onClick={() => setSimples({ ...simples, linhas: [...simples.linhas, { var: "", op: "=", valor: "" }] })}
            >
              + Condição
            </Botao>
            <Botao tipo="secundario" onClick={() => setModo("texto")}>
              Escrever como texto
            </Botao>
          </div>
        </>
      ) : (
        <>
          <label htmlFor={`${id}-texto`} className="text-sm font-semibold">
            Condição em texto (por exemplo: q10 = 1 e q03 &gt;= 18)
          </label>
          <input
            id={`${id}-texto`}
            className={`${CAMPO} font-mono`}
            value={texto}
            aria-describedby={erroTexto ? `${id}-erro` : undefined}
            onChange={(e) => {
              const t = e.target.value;
              setTexto(t);
              if (!t.trim()) {
                setErroTexto("");
                aoMudar(null);
                return;
              }
              try {
                const no = analisar(t);
                setErroTexto("");
                aoMudar(no);
              } catch (erro) {
                setErroTexto(erro instanceof ErroCondicao ? erro.message : "Condição não entendida.");
              }
            }}
          />
          {erroTexto && (
            <p id={`${id}-erro`} className="text-sm font-semibold text-terra-600">
              ✖ {erroTexto} Enquanto isso, vale a última condição completa.
            </p>
          )}
          <Botao
            tipo="secundario"
            disabled={!!erroTexto}
            onClick={() => {
              let atual: No | null = null;
              try {
                atual = texto.trim() ? analisar(texto) : null;
              } catch {
                return;
              }
              const s = paraSimples(atual);
              if (!s) {
                setErroTexto("Esta condição tem parênteses e só pode ser editada como texto.");
                return;
              }
              setSimples(s);
              setModo("simples");
            }}
          >
            Voltar às linhas
          </Botao>
        </>
      )}
    </fieldset>
  );
}
