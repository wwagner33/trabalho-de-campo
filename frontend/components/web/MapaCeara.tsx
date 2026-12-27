"use client";

import { useEffect, useMemo, useState } from "react";
import { desenhar, type Malha } from "@/lib/mapa";

/** Limites dos 184 municípios (IBGE). O mapa é um atalho para o mouse: a lista ao lado oferece o mesmo por teclado. */
export function MapaCeara({ marcados, aoTocar }: { marcados: Set<number>; aoTocar?: (codigo: number) => void }) {
  const [malha, setMalha] = useState<Malha>();
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    fetch("/geo/municipios-ce.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setMalha)
      .catch(() => setFalhou(true));
  }, []);
  const mapa = useMemo(() => malha && desenhar(malha), [malha]);

  if (falhou) return <p>O mapa não pôde ser carregado. Use a lista de municípios.</p>;
  if (!mapa) return <p>Carregando o mapa…</p>;
  return (
    <figure>
      <svg
        viewBox={`-2 -2 ${mapa.largura + 4} ${mapa.altura + 4}`}
        className="mx-auto max-h-[32rem] w-full"
        role="img"
        aria-label={`Mapa do Ceará com ${marcados.size} município(s) da pesquisa em destaque`}
      >
        {mapa.contornos.map((c) => (
          <path
            key={c.codigo}
            d={c.d}
            data-codigo={c.codigo}
            onClick={aoTocar && (() => aoTocar(c.codigo))}
            className={`stroke-borda ${marcados.has(c.codigo) ? "fill-laranja" : "fill-creme"} ${
              aoTocar ? "cursor-pointer hover:fill-sol" : ""
            }`}
            strokeWidth={0.6}
          >
            <title>{c.nome}</title>
          </path>
        ))}
      </svg>
      <figcaption className="text-center text-sm">Limites municipais: IBGE.</figcaption>
    </figure>
  );
}
