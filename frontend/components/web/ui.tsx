"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { api, enderecoAcesso, mensagem } from "@/lib/api";
import { SITUACOES, type Situacao } from "@/lib/pesquisas";

const BASE = "inline-flex min-h-11 items-center justify-center rounded-cartao px-4 py-2 font-sans font-bold disabled:opacity-60";
export const ESTILO_BOTAO = {
  primario: `${BASE} bg-terra-600 text-white hover:bg-terra-700`,
  secundario: `${BASE} border-2 border-borda bg-white text-terra-900 hover:bg-creme`,
};

export function Botao({
  tipo = "primario",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tipo?: keyof typeof ESTILO_BOTAO }) {
  return <button type="button" {...props} className={`${ESTILO_BOTAO[tipo]} ${className}`} />;
}

const ESTILO_CAMPO = "mt-1 block min-h-11 w-full rounded-lg border-2 border-borda bg-white px-3 py-2 text-terra-900";

export function Campo({
  rotulo,
  ajuda,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { rotulo: string; ajuda?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="rotulo font-semibold">
        {rotulo}
      </label>
      {ajuda && (
        <p id={`${id}-ajuda`} className="text-sm">
          {ajuda}
        </p>
      )}
      <input id={id} aria-describedby={ajuda ? `${id}-ajuda` : undefined} {...props} className={ESTILO_CAMPO} />
    </div>
  );
}

export function AreaTexto({ rotulo, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { rotulo: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="rotulo font-semibold">
        {rotulo}
      </label>
      <textarea id={id} rows={3} {...props} className={ESTILO_CAMPO} />
    </div>
  );
}

export function Escolha<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  disabled,
  ocultarRotulo,
}: {
  rotulo: string;
  opcoes: Record<T, string>;
  valor: T;
  aoMudar: (v: T) => void;
  disabled?: boolean;
  ocultarRotulo?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={ocultarRotulo ? "sr-only" : "rotulo font-semibold"}>
        {rotulo}
      </label>
      <select
        id={id}
        value={valor}
        disabled={disabled}
        onChange={(e) => aoMudar(e.target.value as T)}
        className={ESTILO_CAMPO}
      >
        {(Object.entries(opcoes) as [T, string][]).map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Bloco com título; o título dá nome à seção, que os leitores de tela anunciam como região. */
export function Cartao({ titulo, acao, children }: { titulo?: string; acao?: React.ReactNode; children: React.ReactNode }) {
  const id = useId();
  return (
    <section className="rounded-cartao bg-white p-4 shadow-sm sm:p-5" aria-labelledby={titulo ? id : undefined}>
      {titulo && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id={id} className="text-lg font-bold">
            {titulo}
          </h2>
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Área que rola para os lados em telas estreitas (tabelas largas no celular). Focável e com nome, para que quem usa
 * o teclado também consiga rolar (WCAG 2.2, critério 2.1.1).
 */
export function Rolagem({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={rotulo}>
      {children}
    </div>
  );
}

export function Erro({ children }: { children: React.ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-lg border-2 border-terra-600 bg-white p-3 font-semibold text-terra-600">
      ✖ {children}
    </p>
  ) : null;
}

export function Sucesso({ children }: { children: React.ReactNode }) {
  return children ? (
    <p role="status" className="rounded-lg border-2 border-verde-texto bg-white p-3 font-semibold text-verde-texto">
      ✔ {children}
    </p>
  ) : null;
}

const SELOS: Record<Situacao, [string, string]> = {
  rascunho: ["✎", "border-ambar-texto text-ambar-texto"],
  em_coleta: ["●", "border-verde-texto text-verde-texto"],
  encerrada: ["■", "border-terra-600 text-terra-600"],
  arquivada: ["▣", "border-borda text-terra-900"],
};

export function Selo({ situacao }: { situacao: Situacao }) {
  const [icone, cor] = SELOS[situacao];
  return (
    <span className={`rotulo inline-block rounded-full border-2 bg-white px-3 py-0.5 text-sm font-bold ${cor}`}>
      <span aria-hidden="true">{icone}</span> {SITUACOES[situacao]}
    </span>
  );
}

/** Lê uma rota da API ao abrir a tela e quando se pede para recarregar. */
export function useDados<T>(rota: string) {
  const [dados, setDados] = useState<T>();
  const [erro, setErro] = useState("");
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let ativo = true;
    api<T>(rota)
      .then((d) => {
        if (!ativo) return;
        setDados(d);
        setErro("");
      })
      .catch((e) => ativo && setErro(mensagem(e)));
    return () => {
      ativo = false;
    };
  }, [rota, vez]);
  const recarregar = useCallback(() => setVez((v) => v + 1), []);
  return { dados, erro, recarregar };
}

/** Executa uma ação com indicação de andamento e mensagem de erro. */
export function useAcao() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const executar = async (acao: () => Promise<unknown>) => {
    setOcupado(true);
    setErro("");
    try {
      await acao();
      return true;
    } catch (e) {
      setErro(mensagem(e));
      return false;
    } finally {
      setOcupado(false);
    }
  };
  return { ocupado, erro, executar };
}

/** Link de uso único, mostrado uma só vez a quem convidou. */
export function LinkGerado({ codigo, nome }: { codigo: string; nome: string }) {
  const [copiado, setCopiado] = useState(false);
  const endereco = enderecoAcesso(codigo);
  return (
    <div role="status" className="space-y-3 rounded-cartao border-2 border-verde-texto bg-white p-4">
      <p className="font-semibold">Envie este link a {nome}. Ele vale por 72 horas e só pode ser usado uma vez.</p>
      <Campo rotulo="Link de acesso" readOnly value={endereco} onFocus={(e) => e.target.select()} />
      <Botao
        onClick={async () => {
          await navigator.clipboard.writeText(endereco).then(
            () => setCopiado(true),
            () => setCopiado(false),
          );
        }}
      >
        {copiado ? "✔ Link copiado" : "Copiar link"}
      </Botao>
      <p className="text-sm">Por segurança, o link não aparece de novo. Se for perdido, gere outro.</p>
    </div>
  );
}
