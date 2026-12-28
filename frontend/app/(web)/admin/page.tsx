"use client";

import { useState } from "react";
import { Aparelhos } from "@/components/web/Aparelhos";
import { useEu } from "@/components/web/Moldura";
import { Botao, Campo, Cartao, Erro, Escolha, LinkGerado, useAcao, useDados } from "@/components/web/ui";
import { api } from "@/lib/api";
import { PAPEIS, PERFIS, type Papel, type Perfil } from "@/lib/pesquisas";

type Pessoa = {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  situacao: "convidado" | "ativo" | "desativado";
  segundo_fator: boolean;
};
type Link = { codigo: string; nome: string };

function Pessoas() {
  const { dados, erro, recarregar } = useDados<Pessoa[]>("/admin/usuarios");
  const { ocupado, erro: erroAcao, executar } = useAcao();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<Link>();
  const [aparelhosDe, setAparelhosDe] = useState<string>();
  const agir = (acao: () => Promise<unknown>) => {
    setLink(undefined);
    void executar(acao).then(recarregar);
  };

  return (
    <>
      <Cartao titulo="Convidar pessoa">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            agir(async () => {
              const r = await api<{ codigo: string }>("/convites", "POST", { nome, email });
              setLink({ codigo: r.codigo, nome });
              setNome("");
              setEmail("");
            });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Nome" required minLength={2} maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
            <Campo rotulo="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <p className="text-sm">Toda pessoa convidada entra como equipe de campo.</p>
          <Botao type="submit" disabled={ocupado}>
            Gerar convite
          </Botao>
        </form>
      </Cartao>
      <Erro>{erroAcao || erro}</Erro>
      {link && <LinkGerado key={link.codigo} {...link} />}
      <Cartao titulo="Pessoas">
        <ul className="divide-y divide-borda/40">
          {dados?.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1 basis-52">
                <p className="font-semibold">{p.nome}</p>
                <p className="text-sm break-all">{p.email}</p>
                <p className="text-sm">
                  {{ ativo: "✔ Ativa", convidado: "⏳ Ainda não entrou", desativado: "✖ Desativada" }[p.situacao]}
                  {p.segundo_fator && " · com código de segurança"}
                </p>
              </div>
              <Escolha
                rotulo={`Perfil de ${p.nome}`}
                ocultarRotulo
                opcoes={PERFIS}
                valor={p.perfil}
                disabled={ocupado}
                aoMudar={(perfil) => agir(() => api(`/admin/usuarios/${p.id}`, "PATCH", { perfil }))}
              />
              {p.situacao !== "desativado" && (
                <Botao
                  tipo="secundario"
                  disabled={ocupado}
                  onClick={() =>
                    agir(async () => {
                      const r = await api<{ codigo: string }>(`/admin/usuarios/${p.id}/link`, "POST");
                      setLink({ codigo: r.codigo, nome: p.nome });
                    })
                  }
                >
                  {p.situacao === "convidado" ? "Novo convite" : "Nova senha"}
                </Botao>
              )}
              {p.segundo_fator && (
                <Botao
                  tipo="secundario"
                  disabled={ocupado}
                  onClick={() => {
                    if (window.confirm(`Retirar o código de segurança de ${p.nome}?`))
                      agir(() => api(`/admin/usuarios/${p.id}/segundo-fator`, "DELETE"));
                  }}
                >
                  Retirar código
                </Botao>
              )}
              <Botao
                tipo="secundario"
                disabled={ocupado}
                onClick={() => {
                  const situacao = p.situacao === "desativado" ? "ativo" : "desativado";
                  if (situacao === "ativo" || window.confirm(`Desativar a conta de ${p.nome}?`))
                    agir(() => api(`/admin/usuarios/${p.id}`, "PATCH", { situacao }));
                }}
              >
                {p.situacao === "desativado" ? "Reativar" : "Desativar"}
              </Botao>
              <Botao tipo="secundario" aria-expanded={aparelhosDe === p.id} onClick={() => setAparelhosDe(aparelhosDe === p.id ? undefined : p.id)}>
                Aparelhos
              </Botao>
              {aparelhosDe === p.id && (
                <div className="basis-full rounded-cartao bg-creme p-3">
                  <Aparelhos rota={`/admin/usuarios/${p.id}/dispositivos`} dono={p.nome} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Cartao>
    </>
  );
}

const MODOS = { manual: "Manual: a administração decide", automatico: "Automático: aceitar na hora" };

function Pedidos() {
  const pedidos = useDados<{ id: number; nome: string; email: string }[]>("/admin/solicitacoes");
  const config = useDados<{ aceite_pesquisador: keyof typeof MODOS }>("/admin/configuracao");
  const { ocupado, erro, executar } = useAcao();
  const decidir = (id: number, aprovar: boolean) =>
    void executar(() => api(`/admin/solicitacoes/${id}`, "PATCH", { aprovar })).then(pedidos.recarregar);
  return (
    <>
      <Erro>{erro || pedidos.erro || config.erro}</Erro>
      <Cartao titulo="Pedidos de perfil de pesquisador">
        {pedidos.dados?.length === 0 && <p>Nenhum pedido à espera.</p>}
        <ul className="divide-y divide-borda/40">
          {pedidos.dados?.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1 basis-52">
                <p className="font-semibold">{s.nome}</p>
                <p className="text-sm break-all">{s.email}</p>
              </div>
              <Botao disabled={ocupado} aria-label={`Aceitar ${s.nome}`} onClick={() => decidir(s.id, true)}>
                Aceitar
              </Botao>
              <Botao
                tipo="secundario"
                disabled={ocupado}
                aria-label={`Recusar ${s.nome}`}
                onClick={() => decidir(s.id, false)}
              >
                Recusar
              </Botao>
            </li>
          ))}
        </ul>
      </Cartao>
      <Cartao titulo="Como aceitar os pedidos">
        {config.dados && (
          <Escolha
            rotulo="Modo de aceite"
            opcoes={MODOS}
            valor={config.dados.aceite_pesquisador}
            disabled={ocupado}
            aoMudar={(v) =>
              void executar(() => api("/admin/configuracao", "PATCH", { aceite_pesquisador: v })).then(config.recarregar)
            }
          />
        )}
      </Cartao>
    </>
  );
}

function TodasPesquisas() {
  const { dados, erro, recarregar } = useDados<{ id: string; nome: string; sou_membro: boolean }[]>("/admin/pesquisas");
  const [papel, setPapel] = useState<Papel>("coordenador");
  const acao = useAcao();
  return (
    <Cartao titulo="Pesquisas da plataforma">
      <p className="mb-3">
        A administração só vê os dados de uma pesquisa quando participa dela. A sua entrada fica registrada no histórico.
      </p>
      <Erro>{acao.erro || erro}</Erro>
      <Escolha rotulo="Entrar com o papel" opcoes={PAPEIS} valor={papel} aoMudar={setPapel} />
      <ul className="mt-3 divide-y divide-borda/40">
        {dados?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 basis-52 font-semibold">{p.nome}</span>
            {p.sou_membro ? (
              <span>✔ Você participa</span>
            ) : (
              <Botao
                tipo="secundario"
                disabled={acao.ocupado}
                aria-label={`Entrar em ${p.nome}`}
                onClick={() =>
                  void acao.executar(() => api(`/admin/pesquisas/${p.id}/entrar`, "POST", { papel })).then(recarregar)
                }
              >
                Entrar
              </Botao>
            )}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

type Registro = { id: number; criado_em: string; acao: string; entidade: string; ator: string | null };

function Historico() {
  const { dados, erro } = useDados<Registro[]>("/admin/auditoria");
  return (
    <Cartao titulo="Últimas 100 ações">
      <Erro>{erro}</Erro>
      <ul className="divide-y divide-borda/40">
        {dados?.map((a) => (
          <li key={a.id} className="py-2">
            <span className="font-semibold">{a.acao.replaceAll("_", " ")}</span> ({a.entidade}) ·{" "}
            {a.ator ?? "Instalação"} ·{" "}
            {new Date(a.criado_em).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" })}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

const ABAS = { Pessoas, Pedidos, Pesquisas: TodasPesquisas, Histórico: Historico };

export default function Administracao() {
  const { eu } = useEu();
  const [aba, setAba] = useState<keyof typeof ABAS>("Pessoas");
  if (eu.perfil !== "administrador") return <Erro>Só a administração pode abrir esta tela.</Erro>;
  const Conteudo = ABAS[aba];
  return (
    <>
      <h1 className="text-2xl font-bold">Administração</h1>
      <div role="group" aria-label="Seções" className="flex flex-wrap gap-2">
        {(Object.keys(ABAS) as (keyof typeof ABAS)[]).map((nome) => (
          <Botao key={nome} tipo={nome === aba ? "primario" : "secundario"} aria-pressed={nome === aba} onClick={() => setAba(nome)}>
            {nome}
          </Botao>
        ))}
      </div>
      <Conteudo />
    </>
  );
}
