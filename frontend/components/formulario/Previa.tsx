"use client";

import { useState } from "react";
import { Botao } from "@/components/web/ui";
import { respondida, type Respostas } from "@/lib/formulario/condicao";
import { aplicarSaltos, conferirRespostas, perguntas, type Formulario } from "@/lib/formulario/esquema";
import { Preenchimento } from "./Preenchimento";

function escrever(v: unknown, rotulos: Map<number, string> | undefined): string {
  if (Array.isArray(v)) return v.map((x) => rotulos?.get(x) ?? String(x)).join(", ");
  if (typeof v === "number" && rotulos?.has(v)) return `${v} (${rotulos.get(v)})`;
  return String(v);
}

/** Pré-visualização em moldura de celular, percorrendo os saltos, com as respostas registradas ao lado. */
export function Previa({ formulario }: { formulario: Formulario }) {
  const [respostas, setRespostas] = useState<Respostas>({});
  const [conferir, setConferir] = useState(false);
  const [vez, setVez] = useState(0);
  const { visiveis, naoSeAplica, efetivas } = aplicarSaltos(formulario, respostas);
  const erros = conferir ? conferirRespostas(formulario, respostas) : {};
  const rotulos = new Map<string, Map<number, string>>();
  for (const [, , p] of perguntas(formulario))
    if (p.opcoes.length) rotulos.set(p.variavel, new Map(p.opcoes.map((o) => [o.valor, o.rotulo])));
  const quantosErros = Object.keys(erros).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
      <div>
        <div
          role="region"
          aria-label="Pré-visualização no celular"
          className="mx-auto w-full max-w-[380px] rounded-[2.5rem] border-[12px] border-terra-900 bg-creme shadow-lg"
        >
          <div className="h-[640px] overflow-y-auto rounded-[1.6rem] px-4 py-5">
            <h2 className="mb-4 text-xl font-bold">{formulario.titulo || "Formulário sem título"}</h2>
            <Preenchimento
              key={vez}
              formulario={formulario}
              respostas={respostas}
              mostrarErros={conferir}
              aoResponder={(variavel, valor) => setRespostas((r) => ({ ...r, [variavel]: valor }))}
            />
            <Botao className="mt-6 w-full" onClick={() => setConferir(true)}>
              Conferir respostas
            </Botao>
          </div>
        </div>
        <div className="mt-3 flex justify-center">
          <Botao
            tipo="secundario"
            onClick={() => {
              setRespostas({});
              setConferir(false);
              setVez((v) => v + 1);
            }}
          >
            Limpar respostas
          </Botao>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold">Como as respostas ficam registradas</h2>
        <p>
          Pergunta escondida por uma condição recebe <strong>Não se aplica</strong>; pergunta exibida e deixada em branco
          recebe <strong>Sem resposta</strong>.
        </p>
        {conferir && (
          <p role="status" className="font-semibold">
            {quantosErros ? `${quantosErros} resposta(s) precisam de ajuste.` : "✔ Nenhum problema nas respostas."}
          </p>
        )}
        <table className="w-full bg-white text-left">
          <caption className="sr-only">Respostas registradas por variável</caption>
          <thead>
            <tr className="border-b-2 border-borda">
              <th scope="col" className="p-2">
                Variável
              </th>
              <th scope="col" className="p-2">
                Registro
              </th>
            </tr>
          </thead>
          <tbody>
            {[...visiveis, ...naoSeAplica]
              .sort((a, b) => ordem(formulario, a) - ordem(formulario, b))
              .map((v) => {
                const nsa = naoSeAplica.includes(v);
                const valor = efetivas[v];
                return (
                  <tr key={v} className="border-b border-borda/40">
                    <th scope="row" className="p-2 font-mono font-normal">
                      {v}
                    </th>
                    <td className="p-2" data-registro={v}>
                      {nsa ? (
                        <em>Não se aplica</em>
                      ) : respondida(valor) ? (
                        escrever(valor, rotulos.get(v))
                      ) : (
                        <span className="text-borda">Sem resposta</span>
                      )}
                      {erros[v] && <span className="ml-2 font-semibold text-terra-600">✖ {erros[v]}</span>}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ordem(f: Formulario, variavel: string): number {
  let i = 0;
  for (const [, , p] of perguntas(f)) {
    if (p.variavel === variavel) return i;
    i++;
  }
  return i;
}
