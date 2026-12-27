"use client";

import { useId } from "react";
import { Botao } from "@/components/web/ui";
import { moverItem, novaOpcao } from "@/lib/formulario/construtor";
import {
  COM_OPCOES,
  LIMITES,
  MENSURACAO,
  SENSIVEL,
  sensiveisDoTipo,
  TIPOS,
  type Mensuracao,
  type Pergunta,
  type Sensivel,
  type Tipo,
} from "@/lib/formulario/esquema";
import { EditorCondicao } from "./EditorCondicao";
import { CampoNumero } from "./Preenchimento";

const CAMPO = "mt-1 block min-h-11 w-full rounded-lg border-2 border-borda bg-white px-3 py-2 text-terra-900";
const MENSURACOES: Record<Mensuracao, string> = {
  nominal: "Nominal (categorias sem ordem)",
  ordinal: "Ordinal (categorias com ordem)",
  escalar: "Escalar (números)",
};

function Rotulo({ para, children }: { para: string; children: React.ReactNode }) {
  return (
    <label htmlFor={para} className="rotulo font-semibold">
      {children}
    </label>
  );
}

/** Editor da pergunta selecionada no construtor. */
export function EditorPergunta({
  pergunta: p,
  anteriores,
  aoMudar,
  aoTrocarTipo,
}: {
  pergunta: Pergunta;
  anteriores: Pergunta[];
  aoMudar: (mudancas: Partial<Pergunta>) => void;
  aoTrocarTipo: (tipo: Tipo) => void;
}) {
  const id = useId();
  const T = LIMITES.tamanhos;
  const mensuracoes = MENSURACAO[p.tipo]?.[1] ?? [];
  const limites = p.tipo === "inteiro" || p.tipo === "decimal" || p.tipo === "escala";
  const caracteres = p.tipo === "texto_curto" || p.tipo === "texto_longo";

  return (
    <div className="space-y-4">
      <div>
        <Rotulo para={`${id}-tipo`}>Tipo</Rotulo>
        <select id={`${id}-tipo`} className={CAMPO} value={p.tipo} onChange={(e) => aoTrocarTipo(e.target.value as Tipo)}>
          {(Object.entries(TIPOS) as [Tipo, string][]).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div>
        <Rotulo para={`${id}-enunciado`}>{p.tipo === "nota" ? "Texto da orientação" : "Enunciado"}</Rotulo>
        <textarea
          id={`${id}-enunciado`}
          rows={2}
          maxLength={T.enunciado}
          className={CAMPO}
          value={p.enunciado}
          onChange={(e) => aoMudar({ enunciado: e.target.value })}
        />
      </div>

      {p.tipo !== "nota" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Rotulo para={`${id}-variavel`}>Nome da variável</Rotulo>
            <p id={`${id}-variavel-ajuda`} className="text-sm">
              Letras minúsculas sem acento, números e _.
            </p>
            <input
              id={`${id}-variavel`}
              aria-describedby={`${id}-variavel-ajuda`}
              maxLength={T.variavel}
              spellCheck={false}
              autoCapitalize="off"
              className={`${CAMPO} font-mono`}
              value={p.variavel}
              onChange={(e) => aoMudar({ variavel: e.target.value.trim().toLowerCase() })}
            />
          </div>
          <label className="flex min-h-11 items-center gap-3 self-end font-semibold">
            <input
              type="checkbox"
              className="h-6 w-6 accent-terra-600"
              checked={p.obrigatoria}
              onChange={(e) => aoMudar({ obrigatoria: e.target.checked })}
            />
            Resposta obrigatória
          </label>
        </div>
      )}

      <div>
        <Rotulo para={`${id}-ajuda`}>Texto de ajuda (opcional)</Rotulo>
        <textarea
          id={`${id}-ajuda`}
          rows={2}
          maxLength={T.ajuda}
          className={CAMPO}
          value={p.ajuda}
          onChange={(e) => aoMudar({ ajuda: e.target.value })}
        />
      </div>

      {COM_OPCOES.has(p.tipo) && (
        <fieldset className="space-y-2 rounded-lg border-2 border-borda/50 p-3">
          <legend className="rotulo px-1 font-semibold">Opções</legend>
          {p.opcoes.map((o, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <div className="w-20">
                <label htmlFor={`${id}-op${i}-valor`} className="text-sm font-semibold">
                  Código
                </label>
                <CampoNumero
                  id={`${id}-op${i}-valor`}
                  className={CAMPO}
                  valor={o.valor}
                  aoMudar={(v) =>
                    aoMudar({ opcoes: p.opcoes.map((x, j) => (j === i ? { ...x, valor: v ?? Number.NaN } : x)) })
                  }
                />
              </div>
              <div className="min-w-40 flex-1">
                <label htmlFor={`${id}-op${i}-rotulo`} className="text-sm font-semibold">
                  Rótulo
                </label>
                <input
                  id={`${id}-op${i}-rotulo`}
                  maxLength={T.rotulo}
                  className={CAMPO}
                  value={o.rotulo}
                  onChange={(e) =>
                    aoMudar({ opcoes: p.opcoes.map((x, j) => (j === i ? { ...x, rotulo: e.target.value } : x)) })
                  }
                />
              </div>
              <div className="flex gap-1">
                <Botao tipo="secundario" aria-label={`Subir opção ${i + 1}`} disabled={i === 0} onClick={() => aoMudar({ opcoes: moverItem(p.opcoes, i, -1) })}>
                  ↑
                </Botao>
                <Botao
                  tipo="secundario"
                  aria-label={`Descer opção ${i + 1}`}
                  disabled={i === p.opcoes.length - 1}
                  onClick={() => aoMudar({ opcoes: moverItem(p.opcoes, i, 1) })}
                >
                  ↓
                </Botao>
                <Botao
                  tipo="secundario"
                  aria-label={`Remover opção ${i + 1}`}
                  onClick={() => aoMudar({ opcoes: p.opcoes.filter((_, j) => j !== i) })}
                >
                  ✕
                </Botao>
              </div>
            </div>
          ))}
          <Botao
            tipo="secundario"
            disabled={p.opcoes.length >= LIMITES.opcoes}
            onClick={() => aoMudar({ opcoes: [...p.opcoes, novaOpcao(p.opcoes)] })}
          >
            + Opção
          </Botao>
        </fieldset>
      )}

      {(limites || caracteres) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {(["min", "max"] as const).map((campo) => (
            <div key={campo}>
              <Rotulo para={`${id}-${campo}`}>
                {caracteres ? (campo === "min" ? "Mínimo de caracteres" : "Máximo de caracteres") : campo === "min" ? "Mínimo" : "Máximo"}
              </Rotulo>
              <CampoNumero
                id={`${id}-${campo}`}
                className={CAMPO}
                decimal={p.tipo === "decimal"}
                valor={p[campo]}
                aoMudar={(v) => aoMudar({ [campo]: v })}
              />
            </div>
          ))}
        </div>
      )}

      {p.tipo === "escala" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {(["rotulo_min", "rotulo_max"] as const).map((campo) => (
            <div key={campo}>
              <Rotulo para={`${id}-${campo}`}>{campo === "rotulo_min" ? "Rótulo do menor valor" : "Rótulo do maior valor"}</Rotulo>
              <input
                id={`${id}-${campo}`}
                maxLength={T.rotulo}
                className={CAMPO}
                value={p[campo] ?? ""}
                onChange={(e) => aoMudar({ [campo]: e.target.value || null })}
              />
            </div>
          ))}
        </div>
      )}

      {p.tipo === "texto_curto" && (
        <div>
          <Rotulo para={`${id}-padrao`}>Formato exigido (expressão regular, opcional)</Rotulo>
          <p id={`${id}-padrao-ajuda`} className="text-sm">
            Exemplo: \d{"{11}"} para 11 dígitos.
          </p>
          <input
            id={`${id}-padrao`}
            aria-describedby={`${id}-padrao-ajuda`}
            maxLength={T.padrao}
            spellCheck={false}
            className={`${CAMPO} font-mono`}
            value={p.padrao ?? ""}
            onChange={(e) => aoMudar({ padrao: e.target.value || null })}
          />
        </div>
      )}

      {(mensuracoes.length > 1 || p.tipo !== "nota") && (
        <div className="grid gap-4 sm:grid-cols-2">
          {mensuracoes.length > 1 && (
            <div>
              <Rotulo para={`${id}-mensuracao`}>Nível de mensuração</Rotulo>
              <select
                id={`${id}-mensuracao`}
                className={CAMPO}
                value={p.mensuracao ?? ""}
                onChange={(e) => aoMudar({ mensuracao: e.target.value as Mensuracao })}
              >
                {mensuracoes.map((m) => (
                  <option key={m} value={m}>
                    {MENSURACOES[m]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {p.tipo !== "nota" && (
            <div>
              <Rotulo para={`${id}-sensivel`}>Dado pessoal</Rotulo>
              <select
                id={`${id}-sensivel`}
                className={CAMPO}
                value={p.sensivel ?? ""}
                onChange={(e) => aoMudar({ sensivel: (e.target.value || null) as Sensivel | null })}
              >
                <option value="">Não é dado pessoal</option>
                {sensiveisDoTipo(p.tipo).map((s) => (
                  <option key={s} value={s}>
                    {SENSIVEL[s]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      <EditorCondicao se={p.se} anteriores={anteriores} aoMudar={(se) => aoMudar({ se })} />
    </div>
  );
}
