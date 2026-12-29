"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Botao, Erro, Selo, Sucesso, useAcao } from "@/components/web/ui";
import { api, ErroApi, mensagem } from "@/lib/api";
import { iguais, type Posicao } from "@/lib/formulario/construtor";
import { validar, variaveisRemovidas, type Formulario } from "@/lib/formulario/esquema";
import type { Papel, Situacao } from "@/lib/pesquisas";
import { Abas } from "./Abas";
import { Construtor } from "./Construtor";
import { Importar } from "./Importar";
import { Planilha } from "./Planilha";
import { Previa } from "./Previa";
import { Versoes, type Versao } from "./Versoes";

export type EstadoFormulario = {
  pesquisa: { id: string; nome: string; situacao: Situacao };
  papel: Papel;
  pode_editar: boolean;
  pode_publicar: boolean;
  versoes: Versao[];
  publicada: Formulario | null;
  rascunho: Formulario | null;
  revisao?: number;
  atualizado_em?: string | null;
  atualizado_por?: string | null;
};

type Aba = "montar" | "planilha" | "previa" | "versoes";
const ESPERA_SALVAR = 1200; // ms sem digitar antes de salvar

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Construtor com salvamento automático do rascunho, problemas ao vivo e publicação de versões. */
export function EditorFormulario({ estado, aoRecarregar }: { estado: EstadoFormulario; aoRecarregar: () => void }) {
  const pesquisaId = estado.pesquisa.id;
  const editavel = estado.pode_editar && estado.rascunho !== null;
  const [rascunho, setRascunho] = useState<Formulario | null>(estado.rascunho);
  const [salvo, setSalvo] = useState<Formulario | null>(estado.rascunho);
  const [salvoEm, setSalvoEm] = useState<Date | null>(estado.atualizado_em ? new Date(estado.atualizado_em) : null);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState("");
  const [conflito, setConflito] = useState(false);
  const [aba, setAba] = useState<Aba>(editavel ? "montar" : "previa");
  const [selecionada, setSelecionada] = useState<Posicao | null>(null);
  const [importando, setImportando] = useState(false);
  const [verProblemas, setVerProblemas] = useState(false);
  const [publicada, setPublicada] = useState<{ versao: number; removidas: string[] }>();
  const revisao = useRef(estado.revisao ?? 0);
  const fila = useRef<Promise<boolean>>(Promise.resolve(true));
  const publicar = useAcao();

  // Sem edição (equipe de campo ou pesquisa encerrada), vale o que foi publicado.
  const formulario = editavel ? rascunho : (estado.publicada ?? rascunho);
  const problemas = useMemo(() => (rascunho ? validar(rascunho) : []), [rascunho]);
  const erros = problemas.filter((p) => p.gravidade === "erro");
  const pendente = rascunho !== salvo;
  const alterado = !estado.publicada || (rascunho !== null && !iguais(rascunho, estado.publicada));
  const proxima = (estado.versoes[0]?.versao ?? 0) + 1;

  /** Grava o rascunho; as gravações entram em fila para respeitar a ordem das revisões. */
  const salvar = useCallback(
    (alvo: Formulario) => {
      fila.current = fila.current.then(async () => {
        setSalvando(true);
        try {
          const r = await api<{ revisao: number }>(`/pesquisas/${pesquisaId}/formulario`, "PUT", {
            formulario: alvo,
            revisao: revisao.current,
          });
          revisao.current = r.revisao;
          setSalvo(alvo);
          setSalvoEm(new Date());
          setErroSalvar("");
          return true;
        } catch (e) {
          setErroSalvar(mensagem(e));
          if (e instanceof ErroApi && e.situacao === 409) setConflito(true);
          return false;
        } finally {
          setSalvando(false);
        }
      });
      return fila.current;
    },
    [pesquisaId],
  );

  useEffect(() => {
    if (!rascunho || rascunho === salvo || conflito || !editavel) return;
    const espera = setTimeout(() => void salvar(rascunho), ESPERA_SALVAR);
    return () => clearTimeout(espera);
  }, [rascunho, salvo, conflito, editavel, salvar]);

  useEffect(() => {
    if (!pendente && !salvando) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [pendente, salvando]);

  const mudar = (f: Formulario) => {
    setPublicada(undefined);
    setRascunho(f);
  };

  const publicarVersao = async () => {
    if (!rascunho) return;
    const removidas = estado.publicada ? variaveisRemovidas(estado.publicada, rascunho) : [];
    const pergunta =
      `Publicar a versão ${proxima}? Depois de publicada, ela não pode mais ser alterada.` +
      (removidas.length
        ? `\n\nAtenção: estas variáveis da versão anterior deixam de existir: ${removidas.join(", ")}. ` +
          "Evite renomear variáveis depois que a coleta começou."
        : "");
    if (!window.confirm(pergunta)) return;
    const ok = await publicar.executar(async () => {
      if (rascunho !== salvo && !(await salvar(rascunho))) throw new ErroApi("Não foi possível salvar o rascunho.", 0);
      const r = await api<{ versao: number; variaveis_removidas: string[] }>(
        `/pesquisas/${pesquisaId}/formulario/publicar`,
        "POST",
        { revisao: revisao.current },
      );
      setPublicada({ versao: r.versao, removidas: r.variaveis_removidas });
      // O servidor guarda a forma canônica (espaços aparados etc.); o rascunho passa a ser exatamente ela.
      const v = await api<{ definicao: Formulario }>(`/pesquisas/${pesquisaId}/formulario/versoes/${r.versao}`);
      setRascunho(v.definicao);
      setSalvo(v.definicao);
    });
    if (ok) aoRecarregar();
  };

  const abas: [Aba, string][] = editavel
    ? [
        ["montar", "Montar"],
        ["planilha", "Planilha"],
        ["previa", "Pré-visualização"],
        ["versoes", "Versões e arquivos"],
      ]
    : [
        ["previa", "Pré-visualização"],
        ["planilha", "Planilha"],
        ["versoes", "Versões e arquivos"],
      ];

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link href={`/pesquisas/${pesquisaId}`} className="font-semibold underline">
          ← {estado.pesquisa.nome}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">Formulário</h1>
          <Selo situacao={estado.pesquisa.situacao} />
          <span className="rotulo font-semibold">
            {estado.versoes.length ? `Versão publicada: ${estado.versoes[0].versao}` : "Ainda não publicado"}
          </span>
        </div>
      </div>

      {editavel && (
        <div className="flex flex-wrap items-center gap-3 rounded-cartao bg-white p-4 shadow-sm">
          <p role="status" className="min-w-48 font-semibold">
            {salvando
              ? "Salvando…"
              : erroSalvar
                ? "✖ Rascunho não salvo"
                : pendente
                  ? "Alterações ainda não salvas"
                  : salvoEm
                    ? `✔ Rascunho salvo às ${hora(salvoEm)}`
                    : "Rascunho novo"}
          </p>
          <button
            type="button"
            aria-expanded={verProblemas}
            onClick={() => setVerProblemas((v) => !v)}
            className="rotulo min-h-11 rounded-cartao border-2 border-borda bg-white px-3 font-bold"
          >
            {erros.length ? `✖ ${erros.length} erro(s)` : "✔ Sem erros"}
            {problemas.length > erros.length && ` · ⚠ ${problemas.length - erros.length} aviso(s)`}
          </button>
          <Botao tipo="secundario" onClick={() => setImportando((v) => !v)}>
            Importar de Markdown
          </Botao>
          {estado.pode_publicar ? (
            <Botao
              className="ml-auto"
              disabled={publicar.ocupado || erros.length > 0 || !alterado || conflito}
              onClick={publicarVersao}
            >
              Publicar versão {proxima}
            </Botao>
          ) : (
            <p className="ml-auto text-sm">Só a coordenação publica versões.</p>
          )}
        </div>
      )}

      {conflito && (
        <div className="space-y-2">
          <Erro>{erroSalvar}</Erro>
          <Botao onClick={() => window.location.reload()}>Recarregar a página</Botao>
        </div>
      )}
      {!conflito && erroSalvar && (
        <div className="flex flex-wrap items-center gap-3">
          <Erro>{erroSalvar}</Erro>
          {rascunho && <Botao onClick={() => void salvar(rascunho)}>Tentar salvar de novo</Botao>}
        </div>
      )}
      <Erro>{publicar.erro}</Erro>
      {publicada && (
        <Sucesso>
          Versão {publicada.versao} publicada.
          {publicada.removidas.length > 0 && ` Variáveis que deixaram de existir: ${publicada.removidas.join(", ")}.`}
        </Sucesso>
      )}
      {editavel && !alterado && estado.versoes.length > 0 && !publicada && (
        <p>O rascunho é igual à versão {estado.versoes[0].versao}. Faça alterações para publicar uma nova versão.</p>
      )}

      {verProblemas && editavel && (
        <section aria-label="Problemas do formulário" className="rounded-cartao bg-white p-4 shadow-sm">
          {problemas.length === 0 ? (
            <p>Nenhum problema encontrado.</p>
          ) : (
            <ul className="space-y-1">
              {problemas.map((p, i) => (
                <li key={i}>
                  {p.secao !== null && p.pergunta !== null ? (
                    <button
                      type="button"
                      className="text-left underline"
                      onClick={() => {
                        setSelecionada({ s: p.secao! - 1, q: p.pergunta! - 1 });
                        setAba("montar");
                      }}
                    >
                      {p.gravidade === "erro" ? "✖" : "⚠"} Seção {p.secao}, pergunta {p.pergunta}: {p.mensagem}
                    </button>
                  ) : (
                    <span>
                      {p.gravidade === "erro" ? "✖" : "⚠"} {p.mensagem}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {importando && editavel && (
        <Importar
          aoFechar={() => setImportando(false)}
          aoUsar={(f) => {
            mudar(f);
            setSelecionada(null);
            setImportando(false);
            setAba("montar");
          }}
        />
      )}

      {!formulario ? (
        <p>O formulário ainda não foi publicado. Ele aparece aqui quando a coordenação publicar a primeira versão.</p>
      ) : (
        <Abas rotulo="Partes do formulário" abas={abas} atual={aba} aoTrocar={setAba}>
          {aba === "montar" && rascunho && (
            <Construtor
              formulario={rascunho}
              problemas={problemas}
              aoMudar={mudar}
              selecionada={selecionada}
              aoSelecionar={setSelecionada}
            />
          )}
          {aba === "planilha" && (
            <Planilha
              formulario={formulario}
              problemas={problemas}
              editavel={editavel}
              aoMudar={mudar}
              aoAbrir={(pos) => {
                if (!editavel) return;
                setSelecionada(pos);
                setAba("montar");
              }}
            />
          )}
          {aba === "previa" && <Previa formulario={formulario} />}
          {aba === "versoes" && (
            <Versoes pesquisaId={pesquisaId} versoes={estado.versoes} rascunho={estado.rascunho !== null} />
          )}
        </Abas>
      )}
    </div>
  );
}
