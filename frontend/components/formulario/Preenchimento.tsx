"use client";

// Preenchimento de um formulário, com os saltos aplicados. Usado na pré-visualização (Fase 2) e na coleta (Fase 3).
import { useId, useState } from "react";
import type { Respostas } from "@/lib/formulario/condicao";
import { aplicarSaltos, conferirResposta, perguntas, type Formulario, type Pergunta } from "@/lib/formulario/esquema";

const CAMPO = "mt-2 block min-h-12 w-full rounded-lg border-2 border-borda bg-white px-3 py-2 text-lg text-terra-900";
const MIDIA = { imagem: "a foto", audio: "o áudio", video: "o vídeo" } as const;

/** Campo numérico que aceita a digitação parcial ("-", "1.") sem perder o que foi escrito. */
export function CampoNumero({
  valor,
  aoMudar,
  decimal = false,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  valor: number | null | undefined;
  aoMudar: (v: number | null) => void;
  decimal?: boolean;
}) {
  const escrito = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? "" : String(v));
  const [texto, setTexto] = useState(escrito(valor));
  const [anterior, setAnterior] = useState(valor);
  // Valor mudou por fora (ex.: opção movida): atualiza o texto, sem desfazer uma digitação parcial equivalente.
  if (!Object.is(valor, anterior)) {
    setAnterior(valor);
    const lido = texto.trim() && /^-?\d+(\.\d+)?$/.test(texto.trim()) ? Number(texto.trim()) : null;
    if (!Object.is(lido, valor ?? null)) setTexto(escrito(valor));
  }
  return (
    <input
      {...props}
      inputMode={decimal ? "decimal" : "numeric"}
      value={texto}
      onChange={(e) => {
        const t = e.target.value.replace(",", ".");
        setTexto(t);
        if (!t.trim()) aoMudar(null);
        else if (/^-?\d+(\.\d+)?$/.test(t.trim())) aoMudar(Number(t.trim()));
      }}
    />
  );
}

export function Enunciado({ p, numero, id }: { p: Pergunta; numero?: number; id: string }) {
  return (
    <>
      <span id={id} className="rotulo block text-lg font-bold">
        {numero !== undefined && `${numero}. `}
        {p.enunciado || "(sem enunciado)"}
        {p.obrigatoria && (
          <>
            <span aria-hidden="true"> *</span>
            <span className="sr-only"> (obrigatória)</span>
          </>
        )}
      </span>
      {p.ajuda && <span className="mt-1 block whitespace-pre-line text-base">{p.ajuda}</span>}
    </>
  );
}

/** Campo de resposta de uma pergunta. As mídias só são registradas no aplicativo de coleta, que passa o próprio campo. */
export function Resposta({
  p,
  valor,
  aoMudar,
  rotulo,
  descricao,
  midia,
}: {
  p: Pergunta;
  valor: unknown;
  aoMudar: (v: unknown) => void;
  rotulo: string;
  descricao?: string;
  midia?: React.ReactNode;
}) {
  const nome = useId();
  const marcado = "h-6 w-6 shrink-0 accent-terra-600";
  const opcao = "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 border-borda bg-white px-3 py-2";
  switch (p.tipo) {
    case "texto_longo":
      return (
        <textarea
          aria-labelledby={rotulo}
          aria-describedby={descricao}
          rows={4}
          className={CAMPO}
          value={typeof valor === "string" ? valor : ""}
          onChange={(e) => aoMudar(e.target.value)}
        />
      );
    case "inteiro":
    case "decimal":
      return (
        <CampoNumero
          aria-labelledby={rotulo}
          aria-describedby={descricao}
          className={CAMPO}
          decimal={p.tipo === "decimal"}
          valor={typeof valor === "number" ? valor : null}
          aoMudar={aoMudar}
        />
      );
    case "data":
    case "hora":
      return (
        <input
          type={p.tipo === "data" ? "date" : "time"}
          aria-labelledby={rotulo}
          aria-describedby={descricao}
          className={CAMPO}
          value={typeof valor === "string" ? valor : ""}
          onChange={(e) => aoMudar(e.target.value)}
        />
      );
    case "escolha_unica":
    case "multipla_escolha": {
      const lista = Array.isArray(valor) ? (valor as number[]) : [];
      return (
        <div className="mt-2 space-y-2">
          {p.opcoes.map((o) => (
            <label key={o.valor} className={opcao}>
              {p.tipo === "escolha_unica" ? (
                <input
                  type="radio"
                  name={nome}
                  className={marcado}
                  checked={valor === o.valor}
                  onChange={() => aoMudar(o.valor)}
                />
              ) : (
                <input
                  type="checkbox"
                  className={marcado}
                  checked={lista.includes(o.valor)}
                  onChange={(e) => aoMudar(e.target.checked ? [...lista, o.valor] : lista.filter((v) => v !== o.valor))}
                />
              )}
              <span className="text-lg">{o.rotulo || "(sem rótulo)"}</span>
            </label>
          ))}
        </div>
      );
    }
    case "escala": {
      const min = p.min ?? 1;
      const max = p.max ?? 5;
      const pontos = max >= min && max - min <= 10 ? Array.from({ length: max - min + 1 }, (_, i) => min + i) : [];
      return (
        <div className="mt-2">
          <div className="flex flex-wrap gap-2">
            {pontos.map((n) => (
              <label key={n} className="flex min-h-12 min-w-12 cursor-pointer flex-col items-center rounded-lg border-2 border-borda bg-white px-2 py-1">
                <input type="radio" name={nome} className={marcado} checked={valor === n} onChange={() => aoMudar(n)} />
                <span className="text-lg font-bold">{n}</span>
              </label>
            ))}
          </div>
          {(p.rotulo_min || p.rotulo_max) && (
            <p className="mt-1 text-sm">
              {p.rotulo_min && `${min} = ${p.rotulo_min}`}
              {p.rotulo_min && p.rotulo_max && " · "}
              {p.rotulo_max && `${max} = ${p.rotulo_max}`}
            </p>
          )}
        </div>
      );
    }
    case "imagem":
    case "audio":
    case "video":
      if (midia) return midia;
      return (
        <p className="mt-2 rounded-lg border-2 border-dashed border-borda bg-creme p-3">
          No aplicativo de coleta, aqui se registra {MIDIA[p.tipo]}.
        </p>
      );
    case "nota":
      return null;
    default:
      return (
        <input
          aria-labelledby={rotulo}
          aria-describedby={descricao}
          className={CAMPO}
          value={typeof valor === "string" ? valor : ""}
          onChange={(e) => aoMudar(e.target.value)}
        />
      );
  }
}

/** As perguntas exibidas, seção por seção; as que a condição esconde nem aparecem (recebem "Não se aplica"). */
export function Preenchimento({
  formulario,
  respostas,
  aoResponder,
  mostrarErros = false,
}: {
  formulario: Formulario;
  respostas: Respostas;
  aoResponder: (variavel: string, valor: unknown) => void;
  mostrarErros?: boolean;
}) {
  const base = useId();
  const { exibidas } = aplicarSaltos(formulario, respostas);
  const numeros = new Map<Pergunta, number>();
  for (const [, , p] of perguntas(formulario)) if (p.tipo !== "nota") numeros.set(p, numeros.size + 1);

  return (
    <div className="space-y-6">
      {formulario.secoes.map((secao, s) => {
        const visiveis = secao.perguntas.filter((p) => exibidas.has(p));
        if (!visiveis.length) return null;
        return (
          <section key={s} aria-labelledby={secao.titulo ? `${base}-s${s}` : undefined} className="space-y-5">
            {secao.titulo && (
              <h3 id={`${base}-s${s}`} className="rounded-lg bg-sol/40 px-3 py-2 text-xl font-bold">
                {secao.titulo}
              </h3>
            )}
            {visiveis.map((p) => {
              const q = secao.perguntas.indexOf(p);
              const id = `${base}-${s}-${q}`;
              if (p.tipo === "nota")
                return (
                  <div key={q} className="rounded-lg border-l-4 border-sol bg-white p-3">
                    <Enunciado p={p} id={id} />
                  </div>
                );
              const erro = mostrarErros ? conferirResposta(p, respostas[p.variavel]) : null;
              const grupo = p.tipo === "escolha_unica" || p.tipo === "multipla_escolha" || p.tipo === "escala";
              const conteudo = (
                <>
                  <Enunciado p={p} numero={numeros.get(p)} id={id} />
                  <Resposta
                    p={p}
                    valor={respostas[p.variavel]}
                    aoMudar={(v) => aoResponder(p.variavel, v)}
                    rotulo={id}
                    descricao={erro ? `${id}-erro` : undefined}
                  />
                  {erro && (
                    <p id={`${id}-erro`} className="mt-1 font-semibold text-terra-600">
                      ✖ {erro}
                    </p>
                  )}
                </>
              );
              return grupo ? (
                <div key={q} role="group" aria-labelledby={id} aria-describedby={erro ? `${id}-erro` : undefined}>
                  {conteudo}
                </div>
              ) : (
                <div key={q}>{conteudo}</div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
