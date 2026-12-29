"use client";

import { useId, useState } from "react";
import { Botao, Cartao } from "@/components/web/ui";
import { formatar } from "@/lib/formulario/condicao";
import {
  alterarPergunta,
  duplicarPergunta,
  incluirPergunta,
  incluirSecao,
  moverPergunta,
  moverSecao,
  numeracao,
  removerPergunta,
  removerSecao,
  renomearSecao,
  totalPerguntas,
  trocarTipo,
  vizinha,
  type Posicao,
} from "@/lib/formulario/construtor";
import { LIMITES, TIPOS, type Formulario, type Pergunta, type Problema, type Tipo } from "@/lib/formulario/esquema";
import { EditorPergunta } from "./EditorPergunta";

const CAMPO = "mt-1 block min-h-11 w-full rounded-lg border-2 border-borda bg-white px-3 py-2 text-terra-900";
const iguais = (a: Posicao | null, b: Posicao) => !!a && a.s === b.s && a.q === b.q;

/** Aba "Montar": dados do formulário, seções, perguntas e o editor da pergunta escolhida. */
export function Construtor({
  formulario: f,
  problemas,
  aoMudar,
  selecionada,
  aoSelecionar,
}: {
  formulario: Formulario;
  problemas: Problema[];
  aoMudar: (f: Formulario) => void;
  selecionada: Posicao | null;
  aoSelecionar: (p: Posicao | null) => void;
}) {
  const id = useId();
  const [tipoNovo, setTipoNovo] = useState<Tipo>("texto_curto");
  const [arrastando, setArrastando] = useState<Posicao | null>(null);
  const [aviso, setAviso] = useState("");
  const numeros = numeracao(f);
  const atual = selecionada ? f.secoes[selecionada.s]?.perguntas[selecionada.q] : undefined;
  const anteriores: Pergunta[] = [];
  if (selecionada)
    f.secoes.forEach((secao, s) =>
      secao.perguntas.forEach((p, q) => {
        if (p.tipo !== "nota" && p.variavel && (s < selecionada.s || (s === selecionada.s && q < selecionada.q)))
          anteriores.push(p);
      }),
    );
  const problemasDe = (pos: Posicao) => problemas.filter((p) => p.secao === pos.s + 1 && p.pergunta === pos.q + 1);
  const anunciar = (texto: string) => setAviso(texto);

  const mover = (de: Posicao, sentido: -1 | 1) => {
    const para = vizinha(f, de, sentido);
    if (!para) return;
    // Ao passar para outra seção, a pergunta vai para o fim da anterior ou o começo da seguinte.
    const destino = para.s !== de.s ? { s: para.s, q: sentido === -1 ? f.secoes[para.s].perguntas.length : 0 } : para;
    aoMudar(moverPergunta(f, de, destino));
    aoSelecionar(destino);
    anunciar(`Pergunta movida para a posição ${destino.q + 1} da seção ${destino.s + 1}.`);
  };

  return (
    <div className="space-y-5">
      <p role="status" aria-live="polite" className="sr-only">
        {aviso}
      </p>
      <Cartao titulo="Identificação do formulário">
        <div className="space-y-4">
          <div>
            <label htmlFor={`${id}-titulo`} className="rotulo font-semibold">
              Título
            </label>
            <input
              id={`${id}-titulo`}
              maxLength={LIMITES.tamanhos.titulo}
              className={CAMPO}
              value={f.titulo}
              onChange={(e) => aoMudar({ ...f, titulo: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`${id}-descricao`} className="rotulo font-semibold">
              Descrição (opcional)
            </label>
            <textarea
              id={`${id}-descricao`}
              rows={2}
              maxLength={LIMITES.tamanhos.descricao}
              className={CAMPO}
              value={f.descricao}
              onChange={(e) => aoMudar({ ...f, descricao: e.target.value })}
            />
          </div>
        </div>
      </Cartao>

      <div className="flex flex-wrap items-end gap-3 rounded-cartao bg-white p-4 shadow-sm">
        <div className="min-w-56">
          <label htmlFor={`${id}-tipo-novo`} className="rotulo font-semibold">
            Tipo da nova pergunta
          </label>
          <select
            id={`${id}-tipo-novo`}
            className={CAMPO}
            value={tipoNovo}
            onChange={(e) => setTipoNovo(e.target.value as Tipo)}
          >
            {(Object.entries(TIPOS) as [Tipo, string][]).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <Botao
          disabled={totalPerguntas(f) >= LIMITES.perguntas}
          onClick={() => {
            const [novo, pos] = incluirPergunta(f, tipoNovo, selecionada ?? undefined);
            aoMudar(novo);
            aoSelecionar(pos);
            anunciar("Pergunta incluída.");
          }}
        >
          + Incluir pergunta
        </Botao>
        <Botao tipo="secundario" disabled={f.secoes.length >= LIMITES.secoes} onClick={() => aoMudar(incluirSecao(f))}>
          + Incluir seção
        </Botao>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {f.secoes.map((secao, s) => (
            <section
              key={s}
              aria-label={`Seção ${s + 1}${secao.titulo ? `: ${secao.titulo}` : ""}`}
              className="space-y-3 rounded-cartao border-2 border-borda/40 bg-white p-3"
              onDragOver={(e) => arrastando && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!arrastando) return;
                const para = { s, q: f.secoes[s].perguntas.length - (arrastando.s === s ? 1 : 0) };
                aoMudar(moverPergunta(f, arrastando, para));
                aoSelecionar(para);
                setArrastando(null);
              }}
            >
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-40 flex-1">
                  <label htmlFor={`${id}-secao-${s}`} className="text-sm font-semibold">
                    Título da seção {s + 1}
                  </label>
                  <input
                    id={`${id}-secao-${s}`}
                    maxLength={LIMITES.tamanhos.secao}
                    placeholder="Sem título"
                    className={`${CAMPO} font-sans font-bold`}
                    value={secao.titulo}
                    onChange={(e) => aoMudar(renomearSecao(f, s, e.target.value))}
                  />
                </div>
                <Botao tipo="secundario" aria-label={`Subir seção ${s + 1}`} disabled={s === 0} onClick={() => aoMudar(moverSecao(f, s, -1))}>
                  ↑
                </Botao>
                <Botao
                  tipo="secundario"
                  aria-label={`Descer seção ${s + 1}`}
                  disabled={s === f.secoes.length - 1}
                  onClick={() => aoMudar(moverSecao(f, s, 1))}
                >
                  ↓
                </Botao>
                <Botao
                  tipo="secundario"
                  aria-label={`Remover seção ${s + 1}`}
                  disabled={f.secoes.length <= 1}
                  onClick={() => {
                    const n = secao.perguntas.length;
                    if (n && !window.confirm(`Remover a seção? As ${n} pergunta(s) dela passam para a seção vizinha.`)) return;
                    aoMudar(removerSecao(f, s));
                    aoSelecionar(null);
                  }}
                >
                  ✕
                </Botao>
              </div>

              {secao.perguntas.length === 0 && <p className="text-sm">Seção vazia. Inclua perguntas ou arraste uma para cá.</p>}
              <ol className="space-y-2">
                {secao.perguntas.map((p, q) => {
                  const pos = { s, q };
                  const seus = problemasDe(pos);
                  const erros = seus.filter((x) => x.gravidade === "erro").length;
                  const escolhida = iguais(selecionada, pos);
                  return (
                    <li
                      key={q}
                      draggable
                      onDragStart={(e) => {
                        setArrastando(pos);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => setArrastando(null)}
                      onDragOver={(e) => arrastando && e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!arrastando || iguais(arrastando, pos)) return;
                        const para = { s, q: arrastando.s === s && arrastando.q < q ? q - 1 : q };
                        aoMudar(moverPergunta(f, arrastando, para));
                        aoSelecionar(para);
                        setArrastando(null);
                      }}
                      className={`rounded-lg border-2 p-2 ${escolhida ? "border-terra-600 bg-creme" : "border-borda/40 bg-white"} ${
                        iguais(arrastando, pos) ? "opacity-50" : ""
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={escolhida}
                        onClick={() => {
                          aoSelecionar(pos);
                          // No celular o editor fica abaixo da lista: leva a pessoa até ele.
                          if (window.matchMedia("(max-width: 1023px)").matches)
                            requestAnimationFrame(() => document.getElementById(`${id}-editor`)?.scrollIntoView());
                        }}
                        className="block w-full min-h-11 cursor-grab text-left"
                      >
                        <span className="rotulo font-bold">
                          {p.tipo === "nota" ? "Orientação" : `${numeros.get(p)}.`}{" "}
                          <span className="font-mono text-sm font-normal">{p.variavel}</span>
                        </span>{" "}
                        <span>{p.enunciado || <em>(sem enunciado)</em>}</span>
                        {p.obrigatoria && (
                          <>
                            <span aria-hidden="true"> *</span>
                            <span className="sr-only"> (obrigatória)</span>
                          </>
                        )}
                        <span className="mt-1 block text-sm">
                          {TIPOS[p.tipo] ?? p.tipo}
                          {p.se && <> · só se {formatar(p.se)}</>}
                          {erros > 0 && <strong className="text-terra-600"> · ✖ {erros} erro(s)</strong>}
                          {erros === 0 && seus.length > 0 && <strong className="text-ambar-texto"> · ⚠ aviso</strong>}
                        </span>
                      </button>
                      {escolhida && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Botao tipo="secundario" disabled={!vizinha(f, pos, -1)} onClick={() => mover(pos, -1)}>
                            ↑ Subir
                          </Botao>
                          <Botao tipo="secundario" disabled={!vizinha(f, pos, 1)} onClick={() => mover(pos, 1)}>
                            ↓ Descer
                          </Botao>
                          <Botao
                            tipo="secundario"
                            disabled={totalPerguntas(f) >= LIMITES.perguntas}
                            onClick={() => {
                              const [novo, nova] = duplicarPergunta(f, pos);
                              aoMudar(novo);
                              aoSelecionar(nova);
                              anunciar("Pergunta duplicada.");
                            }}
                          >
                            Duplicar
                          </Botao>
                          <Botao
                            tipo="secundario"
                            onClick={() => {
                              if (!window.confirm("Excluir esta pergunta?")) return;
                              aoMudar(removerPergunta(f, pos));
                              aoSelecionar(null);
                              anunciar("Pergunta excluída.");
                            }}
                          >
                            Excluir
                          </Botao>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>

        <div id={`${id}-editor`} className="scroll-mt-4 lg:sticky lg:top-4 lg:self-start">
          <Cartao titulo={atual ? "Editar pergunta" : "Nenhuma pergunta escolhida"}>
            {atual && selecionada ? (
              <>
                {problemasDe(selecionada).length > 0 && (
                  <ul className="mb-4 space-y-1">
                    {problemasDe(selecionada).map((x) => (
                      <li key={x.codigo} className={`font-semibold ${x.gravidade === "erro" ? "text-terra-600" : "text-ambar-texto"}`}>
                        {x.gravidade === "erro" ? "✖" : "⚠"} {x.mensagem}
                      </li>
                    ))}
                  </ul>
                )}
                <EditorPergunta
                  key={`${selecionada.s}-${selecionada.q}`}
                  pergunta={atual}
                  anteriores={anteriores}
                  aoMudar={(mudancas) => aoMudar(alterarPergunta(f, selecionada, mudancas))}
                  aoTrocarTipo={(tipo) => aoMudar(trocarTipo(f, selecionada, tipo))}
                />
              </>
            ) : (
              <p>Escolha uma pergunta na lista para editá-la, ou inclua uma nova.</p>
            )}
          </Cartao>
        </div>
      </div>
    </div>
  );
}
