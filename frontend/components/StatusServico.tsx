"use client";

import { useEffect, useState } from "react";

type Estado = { tipo: "carregando" } | { tipo: "ok"; regiao?: string } | { tipo: "erro" };

export function StatusServico() {
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });

  useEffect(() => {
    let ativo = true;
    fetch("/api/v1/saude", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { situacao: string; regiao?: string | null }) => {
        if (ativo) setEstado(d.situacao === "ok" ? { tipo: "ok", regiao: d.regiao ?? undefined } : { tipo: "erro" });
      })
      .catch(() => ativo && setEstado({ tipo: "erro" }));
    return () => {
      ativo = false;
    };
  }, []);

  if (estado.tipo === "carregando") return <p role="status" className="text-sm">Verificando o serviço de dados…</p>;
  if (estado.tipo === "erro")
    return (
      <p role="status" className="text-sm font-semibold text-terra-600">
        ✖ Serviço de dados indisponível no momento.
      </p>
    );
  return (
    <p role="status" className="text-sm font-semibold text-verde-texto">
      ✔ Serviço de dados funcionando{estado.regiao ? ` (região ${estado.regiao})` : ""}.
    </p>
  );
}
