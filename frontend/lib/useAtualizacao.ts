"use client";

// Gancho do React sobre lib/atualizacao.ts: consulta o painel a cada 30 segundos, só com a aba visível, sem
// consultas sobrepostas (Observador e voo único; ADR 0009).

import { useEffect, useRef, useState } from "react";
import { mensagem } from "@/lib/api";
import { agendarConsultas, ConsultaUnica, INTERVALO_MS } from "@/lib/atualizacao";

export { INTERVALO_MS };

export function useAtualizacaoPeriodica<T>(carregar: () => Promise<T>, intervalo = INTERVALO_MS) {
  const [dados, setDados] = useState<T>();
  const [erro, setErro] = useState("");
  const [atualizando, setAtualizando] = useState(false);
  const consulta = useRef<ConsultaUnica<T>>(null);

  // Uma só ConsultaUnica por componente; ao trocar `carregar` (outro município), ela abandona a consulta em voo.
  useEffect(() => {
    if (!consulta.current) {
      consulta.current = new ConsultaUnica(carregar, {
        dados: (d) => {
          setDados(d);
          setErro("");
        },
        erro: (e) => setErro(mensagem(e)),
        ocupado: setAtualizando,
      });
    }
    void consulta.current.trocar(carregar);
  }, [carregar]);

  useEffect(() => agendarConsultas(() => void consulta.current?.consultar(), intervalo, document), [intervalo]);

  const atualizarAgora = () => consulta.current?.consultar() ?? Promise.resolve();
  return { dados, erro, atualizando, atualizarAgora };
}
