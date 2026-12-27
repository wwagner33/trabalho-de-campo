"use client";

import { useId, useState } from "react";
import { Botao, Cartao, Erro, useAcao } from "@/components/web/ui";
import { api, ErroApi } from "@/lib/api";
import { totalPerguntas } from "@/lib/formulario/construtor";
import type { Formulario } from "@/lib/formulario/esquema";

type ProblemaLinha = { linha: number; gravidade: "erro" | "aviso"; codigo: string; mensagem: string };
type Lido = { formulario: Formulario; problemas: ProblemaLinha[] };
const MAXIMO = 500_000;

/** Importação de Markdown (plano, seção 6.2.4): problemas por linha e, se a pessoa quiser, troca do rascunho. */
export function Importar({ aoUsar, aoFechar }: { aoUsar: (f: Formulario) => void; aoFechar: () => void }) {
  const id = useId();
  const [texto, setTexto] = useState("");
  const [lido, setLido] = useState<Lido>();
  const { ocupado, erro, executar } = useAcao();
  const erros = lido?.problemas.filter((p) => p.gravidade === "erro").length ?? 0;

  return (
    <Cartao
      titulo="Importar de Markdown"
      acao={
        <Botao tipo="secundario" onClick={aoFechar}>
          Fechar
        </Botao>
      }
    >
      <div className="space-y-4">
        <p>
          Cole o texto ou escolha um arquivo .md. O formato está no plano do projeto (seção 6.2.4): # abre uma seção, ##
          uma pergunta, e os atributos vão entre chaves.
        </p>
        <div>
          <label htmlFor={`${id}-arquivo`} className="rotulo font-semibold">
            Arquivo Markdown
          </label>
          <input
            id={`${id}-arquivo`}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            className="mt-1 block min-h-11"
            onChange={async (e) => {
              const arquivo = e.target.files?.[0];
              if (!arquivo) return;
              if (arquivo.size > MAXIMO) {
                void executar(() => Promise.reject(new ErroApi("O arquivo passa de 500 KB.", 0)));
                return;
              }
              setTexto(await arquivo.text());
              setLido(undefined);
            }}
          />
        </div>
        <div>
          <label htmlFor={`${id}-texto`} className="rotulo font-semibold">
            Texto em Markdown
          </label>
          <textarea
            id={`${id}-texto`}
            rows={12}
            maxLength={MAXIMO}
            spellCheck={false}
            className="mt-1 block w-full rounded-lg border-2 border-borda bg-white p-3 font-mono text-sm text-terra-900"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setLido(undefined);
            }}
          />
        </div>
        <Erro>{erro}</Erro>
        <Botao
          disabled={ocupado || !texto.trim()}
          onClick={() =>
            executar(async () => setLido(await api<Lido>("/formularios/importar", "POST", { texto })))
          }
        >
          Ler o Markdown
        </Botao>

        {lido && (
          <div role="status" className="space-y-3">
            <p className="font-semibold">
              {totalPerguntas(lido.formulario)} pergunta(s) em {lido.formulario.secoes.length} seção(ões).{" "}
              {lido.problemas.length === 0
                ? "✔ Nenhum problema encontrado."
                : `${erros} erro(s) e ${lido.problemas.length - erros} aviso(s):`}
            </p>
            {lido.problemas.length > 0 && (
              <ul className="space-y-1">
                {lido.problemas.map((p, i) => (
                  <li key={i} className={p.gravidade === "erro" ? "text-terra-600" : "text-ambar-texto"}>
                    <strong>Linha {p.linha}:</strong> {p.gravidade === "erro" ? "✖" : "⚠"} {p.mensagem}
                  </li>
                ))}
              </ul>
            )}
            {erros > 0 && <p>Você pode importar assim mesmo e corrigir os erros no construtor.</p>}
            <Botao
              onClick={() => {
                if (!window.confirm("Substituir o rascunho atual pelo formulário importado?")) return;
                aoUsar(lido.formulario);
              }}
            >
              Usar este formulário
            </Botao>
          </div>
        )}
      </div>
    </Cartao>
  );
}
