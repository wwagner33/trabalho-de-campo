"use client";

import { useEffect, useSyncExternalStore } from "react";

type Tamanho = "menor" | "normal" | "maior";
const CHAVE = "tdc-tamanho-letra";

// Pequeno "armazém" do tamanho da letra: localStorage quando disponível, memória como reserva.
let emMemoria: Tamanho = "normal";
const ouvintes = new Set<() => void>();

function ler(): Tamanho {
  try {
    const v = localStorage.getItem(CHAVE);
    if (v === "menor" || v === "maior" || v === "normal") return v;
  } catch {
    /* armazenamento indisponível */
  }
  return emMemoria;
}

function aplicar(t: Tamanho) {
  if (t === "normal") delete document.documentElement.dataset.letra;
  else document.documentElement.dataset.letra = t;
}

function definir(t: Tamanho) {
  emMemoria = t;
  try {
    localStorage.setItem(CHAVE, t);
  } catch {
    /* o ajuste vale só nesta abertura */
  }
  aplicar(t);
  ouvintes.forEach((f) => f());
}

function assinar(aviso: () => void) {
  ouvintes.add(aviso);
  window.addEventListener("storage", aviso);
  return () => {
    ouvintes.delete(aviso);
    window.removeEventListener("storage", aviso);
  };
}

/** Aplica, ao abrir qualquer página, o tamanho de letra escolhido antes. */
export function AplicarTamanhoLetra() {
  useEffect(() => aplicar(ler()), []);
  return null;
}

/** Botões A−, A e A+ (mesmo recurso do site do CCTERRA). */
export function ControleTamanhoLetra({ claro = false }: { claro?: boolean }) {
  const atual = useSyncExternalStore(assinar, ler, () => "normal" as Tamanho);

  const opcoes: { t: Tamanho; rotulo: string; nome: string }[] = [
    { t: "menor", rotulo: "A−", nome: "A−, diminuir letra" },
    { t: "normal", rotulo: "A", nome: "A, letra normal" },
    { t: "maior", rotulo: "A+", nome: "A+, aumentar letra" },
  ];

  return (
    <div role="group" aria-label="Tamanho da letra" className="flex gap-1">
      {opcoes.map((o) => (
        <button
          key={o.t}
          type="button"
          aria-label={o.nome}
          aria-pressed={atual === o.t}
          onClick={() => definir(o.t)}
          className={`min-h-11 min-w-11 rounded-lg px-2 text-sm font-bold ${
            atual === o.t
              ? "bg-white text-terra-900 ring-2 ring-terra-900"
              : claro
                ? "bg-white/15 text-white"
                : "bg-terra-900/10 text-terra-900"
          }`}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
