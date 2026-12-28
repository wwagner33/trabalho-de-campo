"use client";

// Preenchimento: uma pergunta por tela, com os saltos aplicados. Cada resposta é gravada na hora (D23).
import { useEffect, useId, useState } from "react";
import { Enunciado, Resposta } from "@/components/formulario/Preenchimento";
import { descartar, finalizar, gravarGps, lerFormulario, motivoParaNaoCriar, novoFormulario, problemasDaEdicao, salvarEdicao } from "@/lib/coleta/acoes";
import { lerPacotes, type ConteudoFormulario, type Edicao, type PacoteLocal } from "@/lib/coleta/banco";
import { lerGps } from "@/lib/coleta/gps";
import { chave } from "@/lib/coleta/sessao";
import { aplicarSaltos, conferirResposta, MIDIA, perguntas, type Formulario, type Pergunta } from "@/lib/formulario/esquema";
import { CampoMidia } from "./CampoMidia";
import { useColeta } from "./contexto";
import { Alerta, Botao, CAMPO, Tela } from "./ui";

interface Aberto {
  c: ConteudoFormulario;
  p: PacoteLocal;
  definicao: Formulario;
}

type Passo = { tipo: "local" } | { tipo: "pergunta"; p: Pergunta; secao: string } | { tipo: "fim" };

function montarPassos(definicao: Formulario, edicao: Edicao): Passo[] {
  const { exibidas } = aplicarSaltos(definicao, edicao.respostas);
  const passos: Passo[] = [{ tipo: "local" }];
  for (const [s, , p] of perguntas(definicao))
    if (exibidas.has(p)) passos.push({ tipo: "pergunta", p, secao: definicao.secoes[s - 1].titulo });
  passos.push({ tipo: "fim" });
  return passos;
}

export function Preencher({ id }: { id: string }) {
  const { voltar, ir, recarregar, sincronizar } = useColeta();
  const base = useId();
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erro, setErro] = useState("");
  const [mostrarErro, setMostrarErro] = useState(false);
  const [gps, setGps] = useState<"lendo" | "ok" | "falhou" | null>(null);
  const [concluido, setConcluido] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let ativo = true;
    (async () => {
      const k = chave();
      const [f, c] = await lerFormulario(k, id);
      const p = (await lerPacotes(k)).find((x) => x.id === f.pesquisa_id);
      const definicao = p?.versoes[String(c.versao)];
      if (!ativo) return;
      if (!p || !definicao || !c.edicao) return setErro("Este formulário não pode ser aberto para edição.");
      setAberto({ c, p, definicao });
      setEdicao(c.edicao);
      if (!c.revisoes.length && !c.gps) {
        setGps("lendo");
        const ponto = await lerGps();
        if (!ativo) return;
        setGps(ponto ? "ok" : "falhou");
        if (ponto) await gravarGps(k, id, ponto);
      } else setGps(c.gps ? "ok" : null);
    })().catch((e: unknown) => ativo && setErro(e instanceof Error ? e.message : "Não foi possível abrir o formulário."));
    return () => {
      ativo = false;
    };
  }, [id]);

  if (concluido && aberto)
    return (
      <Tela titulo="Formulário guardado">
        <Alerta tipo="ok">Guardado neste aparelho. Ele é enviado quando houver internet.</Alerta>
        <div className="flex flex-wrap gap-2">
          <Botao
            onClick={async () => {
              const motivo = await motivoParaNaoCriar(aberto.p);
              if (motivo) return setErro(motivo);
              const novo = await novoFormulario(chave(), aberto.p);
              recarregar();
              ir({ nome: "preencher", id: novo });
            }}
          >
            Novo formulário
          </Botao>
          <Botao variante="secundario" onClick={() => ir({ nome: "inicio" })}>
            Voltar ao início
          </Botao>
        </div>
        <Alerta>{erro}</Alerta>
      </Tela>
    );

  if (!aberto || !edicao)
    return (
      <Tela titulo="Formulário" voltar={voltar}>
        {erro ? <Alerta>{erro}</Alerta> : <p role="status">Abrindo…</p>}
      </Tela>
    );

  const { p: pacote, definicao, c } = aberto;
  const retificacao = c.revisoes.length > 0;
  const passos = montarPassos(definicao, edicao);
  const posicao = Math.min(Math.max(edicao.posicao, 0), passos.length - 1);
  const passo = passos[posicao];

  const atualizar = (mudanca: Partial<Edicao>) => {
    const nova = { ...edicao, ...mudanca };
    setEdicao(nova);
    void salvarEdicao(chave(), id, nova).catch(() => setErro("Não foi possível guardar a resposta. Confira o espaço do aparelho."));
  };
  const responder = (variavel: string, v: unknown) => {
    const respostas = { ...edicao.respostas };
    if (v === undefined) delete respostas[variavel];
    else respostas[variavel] = v;
    setMostrarErro(false);
    atualizar({ respostas });
  };
  const irPara = (n: number) => {
    setMostrarErro(false);
    atualizar({ posicao: n });
    window.scrollTo(0, 0);
  };
  const problemaAtual =
    passo.tipo === "local"
      ? edicao.municipio
        ? null
        : "Escolha o município."
      : passo.tipo === "pergunta" && passo.p.tipo !== "nota"
        ? conferirResposta(passo.p, edicao.respostas[passo.p.variavel])
        : null;
  const avancar = () => {
    if (problemaAtual) return setMostrarErro(true);
    irPara(posicao + 1);
  };
  const problemas = passo.tipo === "fim" ? problemasDaEdicao(definicao, edicao, retificacao) : {};
  const idDoPasso = `${base}-passo`;

  return (
    <Tela titulo={retificacao ? "Retificar formulário" : pacote.nome} voltar={voltar}>
      <div>
        <p className="font-bold">
          Passo {posicao + 1} de {passos.length}
        </p>
        <progress className="h-3 w-full accent-terra-600" max={passos.length} value={posicao + 1} aria-label="Andamento do formulário" />
        <p className="text-sm">As respostas ficam guardadas a cada toque.</p>
      </div>

      {passo.tipo === "local" && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Onde é a entrevista?</h2>
          {pacote.municipios.length === 1 ? (
            <p className="text-lg">Município: {pacote.municipios[0].nome}</p>
          ) : (
            <label className="block">
              <span className="rotulo block text-lg font-bold">Município</span>
              <select
                className={CAMPO}
                value={edicao.municipio ?? ""}
                onChange={(e) => atualizar({ municipio: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Escolha…</option>
                {pacote.municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className="rotulo block text-lg font-bold">Localidade (distrito, comunidade ou sítio)</span>
            <input className={CAMPO} maxLength={200} value={edicao.localidade} onChange={(e) => atualizar({ localidade: e.target.value })} />
          </label>
          {!retificacao && (
            <p role="status">
              {gps === "lendo" && "Registrando a localização…"}
              {gps === "ok" && "✔ Localização registrada."}
              {gps === "falhou" && "Localização não registrada. O formulário segue sem ela."}
            </p>
          )}
        </div>
      )}

      {passo.tipo === "pergunta" && (
        <div className="space-y-2">
          {passo.secao && <p className="rounded-lg bg-sol/40 px-3 py-2 text-lg font-bold">{passo.secao}</p>}
          {passo.p.tipo === "nota" ? (
            <div className="rounded-lg border-l-4 border-sol bg-white p-3">
              <Enunciado p={passo.p} id={idDoPasso} />
            </div>
          ) : (
            <div role="group" aria-labelledby={idDoPasso}>
              <Enunciado p={passo.p} id={idDoPasso} />
              <Resposta
                p={passo.p}
                valor={edicao.respostas[passo.p.variavel]}
                aoMudar={(v) => responder(passo.p.variavel, v)}
                rotulo={idDoPasso}
                descricao={mostrarErro && problemaAtual ? `${idDoPasso}-erro` : undefined}
                midia={
                  MIDIA.has(passo.p.tipo) ? (
                    <CampoMidia
                      formularioId={id}
                      pergunta={passo.p}
                      valor={edicao.respostas[passo.p.variavel]}
                      aoMudar={(v) => responder(passo.p.variavel, v)}
                    />
                  ) : undefined
                }
              />
            </div>
          )}
        </div>
      )}

      {passo.tipo === "fim" && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Conferir e finalizar</h2>
          {retificacao && (
            <label className="block">
              <span className="rotulo block text-lg font-bold">Motivo da retificação (obrigatório)</span>
              <textarea
                className={CAMPO}
                rows={3}
                maxLength={1000}
                value={edicao.motivo ?? ""}
                onChange={(e) => atualizar({ motivo: e.target.value })}
              />
            </label>
          )}
          <label className="block">
            <span className="rotulo block text-lg font-bold">Comentário (opcional)</span>
            <textarea
              className={CAMPO}
              rows={3}
              maxLength={4000}
              value={edicao.comentario}
              onChange={(e) => atualizar({ comentario: e.target.value })}
            />
          </label>
          {Object.keys(problemas).length > 0 && (
            <div className="space-y-2 rounded-cartao border-2 border-terra-600 bg-white p-3" role="alert">
              <p className="font-bold text-terra-600">Falta corrigir antes de finalizar:</p>
              <ul className="space-y-2">
                {Object.entries(problemas).map(([variavel, texto]) => {
                  const alvo =
                    variavel === "_local"
                      ? 0
                      : variavel === "_motivo"
                        ? -1
                        : passos.findIndex((x) => x.tipo === "pergunta" && x.p.variavel === variavel);
                  const enunciado = alvo > 0 && passos[alvo].tipo === "pergunta" ? (passos[alvo] as { p: Pergunta }).p.enunciado : null;
                  return (
                    <li key={variavel}>
                      {enunciado ? `${enunciado}: ` : ""}
                      {texto}{" "}
                      {alvo >= 0 && (
                        <button type="button" className="min-h-11 font-bold underline" onClick={() => irPara(alvo)}>
                          Corrigir
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <Botao
            disabled={ocupado || Object.keys(problemas).length > 0}
            onClick={async () => {
              setOcupado(true);
              setErro("");
              const falha = await finalizar(chave(), id, pacote).catch((e: Error) => e.message);
              setOcupado(false);
              if (falha) return setErro(falha);
              recarregar();
              setConcluido(true);
              void sincronizar();
            }}
          >
            {retificacao ? "Salvar retificação" : "Finalizar formulário"}
          </Botao>
          <div>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={async () => {
                const pergunta = retificacao
                  ? "Desistir da retificação? O formulário volta a ser como estava."
                  : "Descartar este formulário? As respostas serão apagadas.";
                if (!window.confirm(pergunta)) return;
                await descartar(chave(), id, pacote);
                recarregar();
                ir({ nome: "inicio" });
              }}
            >
              {retificacao ? "Desistir da retificação" : "Descartar formulário"}
            </button>
          </div>
        </div>
      )}

      {mostrarErro && problemaAtual && (
        <p id={`${idDoPasso}-erro`} role="alert" className="text-lg font-bold text-terra-600">
          ✖ {problemaAtual}
        </p>
      )}
      <Alerta>{erro}</Alerta>

      <div className="flex gap-2">
        {posicao > 0 && (
          <Botao variante="secundario" onClick={() => irPara(posicao - 1)}>
            Anterior
          </Botao>
        )}
        {passo.tipo !== "fim" && <Botao onClick={avancar}>Próxima</Botao>}
      </div>
    </Tela>
  );
}
