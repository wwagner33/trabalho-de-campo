"use client";

import { useId, useRef } from "react";

/** Abas acessíveis (padrão WAI-ARIA): setas esquerda e direita trocam de aba; Home e End vão às pontas. */
export function Abas<T extends string>({
  rotulo,
  abas,
  atual,
  aoTrocar,
  children,
}: {
  rotulo: string;
  abas: [T, string][];
  atual: T;
  aoTrocar: (aba: T) => void;
  children: React.ReactNode;
}) {
  const id = useId();
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);
  const ir = (i: number) => {
    const n = (i + abas.length) % abas.length;
    aoTrocar(abas[n][0]);
    botoes.current[n]?.focus();
  };
  return (
    <div>
      <div role="tablist" aria-label={rotulo} className="flex flex-wrap gap-1 border-b-4 border-terra-700">
        {abas.map(([chave, texto], i) => (
          <button
            key={chave}
            ref={(b) => {
              botoes.current[i] = b;
            }}
            type="button"
            role="tab"
            id={`${id}-${chave}`}
            aria-selected={chave === atual}
            aria-controls={`${id}-painel`}
            tabIndex={chave === atual ? 0 : -1}
            onClick={() => aoTrocar(chave)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") ir(i + 1);
              else if (e.key === "ArrowLeft") ir(i - 1);
              else if (e.key === "Home") ir(0);
              else if (e.key === "End") ir(abas.length - 1);
              else return;
              e.preventDefault();
            }}
            className={`rotulo min-h-11 rounded-t-lg px-4 font-bold ${
              chave === atual ? "bg-terra-700 text-white" : "bg-white text-terra-900 hover:bg-creme"
            }`}
          >
            {texto}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-painel`} aria-labelledby={`${id}-${atual}`} tabIndex={0} className="pt-5">
        {children}
      </div>
    </div>
  );
}
