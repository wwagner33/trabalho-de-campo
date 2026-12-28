"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Resultado } from "@/lib/coleta/sincronizar";

export type TelaApp =
  | { nome: "inicio" }
  | { nome: "preencher"; id: string }
  | { nome: "formularios"; pesquisa: string }
  | { nome: "formulario"; id: string }
  | { nome: "relatorios"; pesquisa: string }
  | { nome: "copia" }
  | { nome: "mais" }
  | { nome: "entrar" };

export interface Sincronia {
  ocupado: boolean;
  texto: string;
  resultado?: Resultado;
  em?: number;
}

export interface Coleta {
  online: boolean;
  pendentes: number;
  versao: number;
  sincronia: Sincronia;
  desligado: boolean;
  ir: (t: TelaApp) => void;
  voltar: () => void;
  /** Releia os dados do aparelho (depois de gravar algo). */
  recarregar: () => void;
  sincronizar: (arquivos?: boolean) => Promise<void>;
}

export const ContextoColeta = createContext<Coleta | null>(null);

export function useColeta(): Coleta {
  const c = useContext(ContextoColeta);
  if (!c) throw new Error("Fora do aplicativo de coleta.");
  return c;
}

/** Lê do banco local ao abrir a tela e a cada gravação (versão). */
export function useLocal<T>(ler: () => Promise<T>, chaves: unknown[]): { dados: T | undefined; erro: string } {
  const { versao } = useColeta();
  const [dados, setDados] = useState<T>();
  const [erro, setErro] = useState("");
  useEffect(() => {
    let ativo = true;
    ler().then(
      (d) => ativo && (setDados(d), setErro("")),
      (e: unknown) => ativo && setErro(e instanceof Error ? e.message : "Não foi possível ler os dados do aparelho."),
    );
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as chaves dizem quando ler de novo
  }, [versao, ...chaves]);
  return { dados, erro };
}
