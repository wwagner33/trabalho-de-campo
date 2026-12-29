"use client";

import { useState } from "react";
import { buscarMunicipios, metaValida, somarMetas, type Meta, type Municipio } from "@/lib/pesquisas";
import { MapaCeara } from "./MapaCeara";
import { Botao, Campo, Erro, useDados } from "./ui";

const META_INICIAL = 10;

/** Escolha dos municípios, pela busca ou pelo mapa, e da meta de cada um. */
export function EscolherLocalidades({ metas, aoMudar }: { metas: Meta[]; aoMudar: (m: Meta[]) => void }) {
  const { dados: municipios, erro } = useDados<Municipio[]>("/municipios");
  const [busca, setBusca] = useState("");
  const marcados = new Set(metas.map((m) => m.codigo));
  const alternar = (codigo: number) => {
    const municipio = municipios?.find((m) => m.codigo === codigo);
    if (marcados.has(codigo)) aoMudar(metas.filter((m) => m.codigo !== codigo));
    else if (municipio) aoMudar([...metas, { ...municipio, meta: META_INICIAL }]);
  };
  const achados = buscarMunicipios(municipios ?? [], busca);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-4">
        <Erro>{erro}</Erro>
        <Campo rotulo="Buscar município" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <ul
          aria-label="Municípios do Ceará"
          tabIndex={0}
          className="max-h-60 overflow-y-auto rounded-lg border-2 border-borda bg-white"
        >
          {achados.map((m) => (
            <li key={m.codigo}>
              <label className="flex min-h-11 items-center gap-3 px-3 hover:bg-creme">
                <input
                  type="checkbox"
                  className="size-5 accent-terra-600"
                  checked={marcados.has(m.codigo)}
                  onChange={() => alternar(m.codigo)}
                />
                {m.nome}
              </label>
            </li>
          ))}
          {municipios && !achados.length && <li className="p-3">Nenhum município com este nome.</li>}
        </ul>
        <div>
          <h3 className="font-bold">Metas de formulários</h3>
          {!metas.length && <p>Marque os municípios na lista ou no mapa.</p>}
          <ul className="mt-2 space-y-2">
            {metas.map((m) => (
              <li key={m.codigo} className="flex items-end gap-2">
                <div className="flex-1">
                  <Campo
                    rotulo={`Meta de ${m.nome}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100000}
                    required
                    value={m.meta || ""}
                    onChange={(e) =>
                      aoMudar(metas.map((x) => (x.codigo === m.codigo ? { ...x, meta: Number(e.target.value) } : x)))
                    }
                  />
                </div>
                <Botao tipo="secundario" aria-label={`Retirar ${m.nome}`} onClick={() => alternar(m.codigo)}>
                  Retirar
                </Botao>
              </li>
            ))}
          </ul>
          <p role="status" className="mt-3 text-lg font-bold">
            Meta total: {somarMetas(metas)} formulários
          </p>
          {metas.some((m) => !metaValida(m.meta)) && (
            <p className="font-semibold text-terra-600">Cada meta deve ser um número a partir de 1.</p>
          )}
        </div>
      </div>
      <MapaCeara marcados={marcados} aoTocar={alternar} />
    </div>
  );
}
