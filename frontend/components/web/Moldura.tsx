"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Cabecalho } from "@/components/Cabecalho";
import { ControleTamanhoLetra } from "@/components/TamanhoLetra";
import { api, contas, ErroApi, mensagem } from "@/lib/api";
import type { Perfil } from "@/lib/pesquisas";
import { Botao, Erro } from "./ui";

export type Eu = {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  segundo_fator: boolean;
  solicitacao: { situacao: "pendente" | "aprovada" | "negada" | "automatica" } | null;
};

const Contexto = createContext<{ eu: Eu; atualizar: () => Promise<void> } | null>(null);

export function useEu() {
  const c = useContext(Contexto);
  if (!c) throw new Error("useEu fora da Moldura");
  return c;
}

/** Cabeçalho, navegação e guarda de sessão das telas de gestão. */
export function Moldura({ children }: { children: React.ReactNode }) {
  const [eu, setEu] = useState<Eu>();
  const [erro, setErro] = useState("");
  const rota = usePathname();
  const router = useRouter();

  const atualizar = useCallback(
    () =>
      api<Eu>("/eu").then(
        (d) => {
          setEu(d);
          setErro("");
        },
        (e) => {
          if (e instanceof ErroApi && e.situacao === 401) router.replace("/entrar");
          else setErro(mensagem(e));
        },
      ),
    [router],
  );
  useEffect(() => {
    void atualizar();
  }, [atualizar]);

  const sair = async () => {
    await (await contas()).signOut({ scope: "local" });
    router.replace("/entrar");
  };

  const itens = [
    ["/pesquisas", "Pesquisas"],
    ["/perfil", "Meu perfil"],
    ...(eu?.perfil === "administrador" ? [["/admin", "Administração"]] : []),
  ];

  return (
    <>
      <Cabecalho titulo="Trabalho de Campo" subtitulo={eu?.nome} largo direita={<ControleTamanhoLetra claro />} />
      <nav aria-label="Principal" className="bg-sol text-terra-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-1 px-2">
          {itens.map(([href, texto]) => (
            <Link
              key={href}
              href={href}
              aria-current={rota.startsWith(href) ? "page" : undefined}
              className="rotulo flex min-h-11 items-center border-b-4 border-transparent px-3 font-bold hover:underline aria-[current=page]:border-terra-900"
            >
              {texto}
            </Link>
          ))}
          {eu && (
            <button type="button" onClick={sair} className="ml-auto min-h-11 px-3 font-bold hover:underline">
              Sair
            </button>
          )}
        </div>
      </nav>
      <main className={`mx-auto space-y-5 px-4 py-6 ${rota.endsWith("/formulario") ? "max-w-7xl" : "max-w-5xl"}`}>
        {erro && (
          <>
            <Erro>{erro}</Erro>
            <Botao onClick={() => void atualizar()}>Tentar de novo</Botao>
          </>
        )}
        {eu ? (
          <Contexto.Provider value={{ eu, atualizar }}>{children}</Contexto.Provider>
        ) : (
          !erro && <p role="status">Carregando…</p>
        )}
        <p className="pt-4 text-sm">Ambiente de demonstração. Use apenas dados fictícios.</p>
      </main>
    </>
  );
}
