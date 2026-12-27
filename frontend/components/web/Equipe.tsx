"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { PAPEIS, type Membro, type Papel } from "@/lib/pesquisas";
import { Botao, Campo, Erro, Escolha, LinkGerado, Sucesso, useAcao } from "./ui";

type Convite = { codigo: string | null };

export function Equipe({
  pesquisaId,
  membros,
  podeGerir,
  aoMudar,
}: {
  pesquisaId: string;
  membros: Membro[];
  podeGerir: boolean;
  aoMudar: () => void;
}) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("campo");
  const [link, setLink] = useState<{ codigo: string; nome: string }>();
  const [aviso, setAviso] = useState("");
  const { ocupado, erro, executar } = useAcao();
  const rota = `/pesquisas/${pesquisaId}/membros`;

  const agir = (acao: () => Promise<unknown>) => {
    setLink(undefined);
    setAviso("");
    return executar(async () => {
      await acao();
      aoMudar();
    });
  };

  return (
    <div className="space-y-4">
      <Erro>{erro}</Erro>
      <Sucesso>{aviso}</Sucesso>
      {link && <LinkGerado key={link.codigo} {...link} />}
      <ul className="divide-y divide-borda/40">
        {membros.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-semibold">{m.nome}</p>
              <p className="text-sm break-all">{m.email}</p>
              {m.situacao === "convidado" && <p className="text-sm text-ambar-texto">⏳ Ainda não entrou</p>}
              {m.situacao === "desativado" && <p className="text-sm text-terra-600">✖ Conta desativada</p>}
            </div>
            {podeGerir ? (
              <>
                <Escolha
                  rotulo={`Papel de ${m.nome}`}
                  ocultarRotulo
                  opcoes={PAPEIS}
                  valor={m.papel}
                  disabled={ocupado}
                  aoMudar={(p) => void agir(() => api(`${rota}/${m.id}`, "PATCH", { papel: p }))}
                />
                {m.situacao === "convidado" && (
                  <Botao
                    tipo="secundario"
                    disabled={ocupado}
                    onClick={() =>
                      void agir(async () => {
                        const r = await api<{ codigo: string }>(`${rota}/${m.id}/link`, "POST");
                        setLink({ codigo: r.codigo, nome: m.nome });
                      })
                    }
                  >
                    Novo link
                  </Botao>
                )}
                <Botao
                  tipo="secundario"
                  disabled={ocupado}
                  aria-label={`Retirar ${m.nome} da equipe`}
                  onClick={() => {
                    if (window.confirm(`Retirar ${m.nome} da equipe?`))
                      void agir(() => api(`${rota}/${m.id}`, "DELETE"));
                  }}
                >
                  Retirar
                </Botao>
              </>
            ) : (
              <span>{PAPEIS[m.papel]}</span>
            )}
          </li>
        ))}
      </ul>
      {podeGerir && (
        <form
          className="space-y-3 rounded-cartao bg-creme p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void agir(async () => {
              const r = await api<Convite>(rota, "POST", { email, papel, nome: nome.trim() || null });
              if (r.codigo) setLink({ codigo: r.codigo, nome });
              else setAviso("Pessoa incluída. Ela já tem conta e verá a pesquisa ao entrar.");
              setNome("");
              setEmail("");
            });
          }}
        >
          <h3 className="font-bold">Incluir pessoa</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} minLength={2} maxLength={120} />
            <Campo rotulo="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Escolha rotulo="Papel na pesquisa" opcoes={PAPEIS} valor={papel} aoMudar={setPapel} />
          </div>
          <p className="text-sm">Quem ainda não tem conta recebe um link de primeiro acesso, que você envia.</p>
          <Botao type="submit" disabled={ocupado}>
            Incluir na equipe
          </Botao>
        </form>
      )}
    </div>
  );
}
