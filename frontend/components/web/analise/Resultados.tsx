"use client";

// Cartões de resultado da sessão de análise: tabelas, teste, avisos, "Ver script" e o gráfico com a tabela dos dados.
// O gráfico vem do servidor em SVG e entra num <img>: o navegador não executa nada do arquivo (ADR 0010).

import { useId, useMemo, useState } from "react";
import { Botao, Erro, Rolagem, useAcao } from "@/components/web/ui";
import { api } from "@/lib/api";
import { formatar, textoAusentes, textoDoTeste, type Item, type Tabela } from "@/lib/analise";

export function TabelaDeDados({ tabela, rotulo }: { tabela: Tabela; rotulo: string }) {
  return (
    <div className="mt-3">
      {tabela.titulo && <p className="font-semibold">{tabela.titulo}</p>}
      <Rolagem rotulo={rotulo}>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-borda">
              {tabela.colunas.map((c, i) => (
                <th key={i} scope="col" className={`py-2 pr-3 ${tabela.formatos[i] === "texto" ? "" : "text-right"}`}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tabela.linhas.map((linha, i) => (
              <tr key={i} className="border-b border-borda/40">
                {linha.map((valor, j) =>
                  j === 0 ? (
                    <th key={j} scope="row" className="py-1.5 pr-3 font-normal">
                      {formatar(valor, tabela.formatos[j])}
                    </th>
                  ) : (
                    <td key={j} className={`py-1.5 pr-3 ${tabela.formatos[j] === "texto" ? "" : "text-right tabular-nums"}`}>
                      {formatar(valor, tabela.formatos[j])}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Rolagem>
      {tabela.nota && <p className="mt-1 text-sm">{tabela.nota}</p>}
    </div>
  );
}

function Avisos({ avisos }: { avisos: string[] }) {
  if (!avisos.length) return null;
  return (
    <ul className="mt-3 space-y-1" aria-label="Avisos sobre o resultado">
      {avisos.map((a) => (
        <li key={a} className="rounded-lg border-2 border-ambar-texto bg-white p-2 text-ambar-texto">
          <span aria-hidden="true">⚠ </span>
          <strong>Atenção:</strong> {a}
        </li>
      ))}
    </ul>
  );
}

function Script({ pesquisa, item }: { pesquisa: string; item: Extract<Item, { tipo: "analise" }> }) {
  const [script, setScript] = useState<{ arquivo: string; codigo: string }>();
  const { ocupado, erro, executar } = useAcao();
  const id = useId();
  const baixar = () => {
    if (!script) return;
    const endereco = URL.createObjectURL(new Blob([script.codigo], { type: "text/x-python;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: endereco, download: script.arquivo });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(endereco), 1000);
  };
  return (
    <div className="mt-3">
      <Erro>{erro}</Erro>
      {script ? (
        <div className="space-y-2">
          <p id={id} className="text-sm">
            Para refazer no seu computador: exporte os dados em CSV (valores em códigos) e rode{" "}
            <code>python {script.arquivo} dados.csv</code>.
          </p>
          {/* A própria caixa rola nos dois sentidos: é ela que recebe o foco do teclado (WCAG 2.2, critério 2.1.1). */}
          <pre
            className="max-h-96 overflow-auto rounded-lg bg-creme p-3 text-xs"
            tabIndex={0}
            role="region"
            aria-label={`Script ${script.arquivo}`}
            aria-describedby={id}
          >
            <code>{script.codigo}</code>
          </pre>
          <div className="flex flex-wrap gap-3">
            <Botao onClick={baixar}>Baixar script</Botao>
            <Botao tipo="secundario" onClick={() => setScript(undefined)}>
              Fechar script
            </Botao>
          </div>
        </div>
      ) : (
        <Botao
          tipo="secundario"
          disabled={ocupado}
          onClick={() =>
            executar(async () =>
              setScript(await api(`/pesquisas/${pesquisa}/analises/script`, "POST", { pedido: item.pedido, filtros: item.filtros })),
            )
          }
        >
          {ocupado ? "Gerando…" : "Ver script"}
        </Botao>
      )}
    </div>
  );
}

function Controles({ item, aoMudar, aoRemover }: { item: Item; aoMudar: (i: Item) => void; aoRemover: () => void }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-borda/40 pt-3">
      <label className="flex min-h-11 items-center gap-2 font-semibold">
        <input
          type="checkbox"
          className="h-5 w-5"
          checked={item.incluir}
          onChange={(e) => aoMudar({ ...item, incluir: e.target.checked })}
        />
        Incluir no relatório
      </label>
      <Botao tipo="secundario" onClick={aoRemover}>
        Remover
      </Botao>
    </div>
  );
}

function Recorte({ filtros, formularios }: { filtros: string[]; formularios?: number }) {
  return (
    <p className="text-sm">
      {formularios !== undefined && `${formularios} formulários com os filtros. `}
      Filtros: {filtros.length ? filtros.join("; ") : "nenhum"}.
    </p>
  );
}

export function CartaoAnalise({
  pesquisa,
  item,
  aoMudar,
  aoRemover,
}: {
  pesquisa: string;
  item: Extract<Item, { tipo: "analise" }>;
  aoMudar: (i: Item) => void;
  aoRemover: () => void;
}) {
  const r = item.resultado;
  const ausentes = textoAusentes(r.ausentes);
  const titulo = useId();
  return (
    <article className="rounded-cartao bg-white p-4 shadow-sm sm:p-5" aria-labelledby={titulo}>
      <h3 id={titulo} className="text-lg font-bold">
        {r.titulo}
      </h3>
      <Recorte filtros={r.filtros} formularios={r.formularios} />
      <p className="mt-2">
        <strong>Casos válidos:</strong> {r.n}.{ausentes && ` Fora da análise: ${ausentes}.`}
      </p>
      <details className="mt-1">
        <summary className="cursor-pointer font-semibold">Como foi calculado</summary>
        <p className="mt-1 text-sm">{r.metodo}</p>
      </details>
      {r.estatisticas.length > 0 && (
        <TabelaDeDados
          rotulo={`Medidas de ${r.titulo}`}
          tabela={{
            titulo: null,
            colunas: ["Medida", "Valor"],
            formatos: ["texto", "texto"],
            linhas: r.estatisticas.map((e) => [e.nome, formatar(e.valor, e.formato)]),
          }}
        />
      )}
      {r.tabelas.map((t, i) => (
        <TabelaDeDados key={i} tabela={t} rotulo={t.titulo ?? `Tabela de ${r.titulo}`} />
      ))}
      {r.teste && <p className="mt-3 font-bold">{textoDoTeste(r.teste)}</p>}
      <Avisos avisos={r.avisos} />
      <Script pesquisa={pesquisa} item={item} />
      <Controles item={item} aoMudar={aoMudar} aoRemover={aoRemover} />
    </article>
  );
}


export function CartaoGrafico({
  item,
  aoMudar,
  aoRemover,
}: {
  item: Extract<Item, { tipo: "grafico" }>;
  aoMudar: (i: Item) => void;
  aoRemover: () => void;
}) {
  const g = item.grafico;
  const endereco = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(g.svg)}`, [g.svg]);
  const titulo = useId();
  return (
    <article className="rounded-cartao bg-white p-4 shadow-sm sm:p-5" aria-labelledby={titulo}>
      <h3 id={titulo} className="text-lg font-bold">
        {g.titulo}
      </h3>
      <Recorte filtros={g.filtros} formularios={g.formularios} />
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG gerado agora pelo servidor, em endereço data: */}
      <img src={endereco} alt={g.descricao} className="mt-3 h-auto w-full max-w-3xl" />
      <details className="mt-2" open>
        <summary className="cursor-pointer font-semibold">Tabela do gráfico</summary>
        <TabelaDeDados tabela={g.tabela} rotulo={`Dados de ${g.titulo}`} />
      </details>
      <Controles item={item} aoMudar={aoMudar} aoRemover={aoRemover} />
    </article>
  );
}
