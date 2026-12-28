"use client";

// Um formulário recebido: respostas de cada revisão, histórico (data, autoria e motivo) e retificação pela web.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Preenchimento } from "@/components/formulario/Preenchimento";
import { AreaTexto, Botao, Campo, Cartao, Erro, Sucesso, useAcao, useDados } from "@/components/web/ui";
import { api } from "@/lib/api";
import { textoDaResposta } from "@/lib/coleta/regras";
import type { Respostas } from "@/lib/formulario/condicao";
import { aplicarSaltos, conferirRespostas, MIDIA, perguntas, type Formulario } from "@/lib/formulario/esquema";
import type { Pesquisa } from "@/lib/pesquisas";

interface Revisao {
  id: string;
  numero: number;
  motivo: string | null;
  criada_em: string;
  recebida_em: string;
  autor: string;
  aparelho: string | null;
}

interface Detalhe {
  pesquisa: { id: string; nome: string; papel: string };
  envio: {
    id: string;
    coletor: string;
    aparelho: string | null;
    iniciada_em: string;
    finalizada_em: string;
    recebida_em: string;
    origem: string;
    revisao_atual: number;
    municipio_detectado_nome: string | null;
    latitude: number | null;
    longitude: number | null;
    precisao_m: number | null;
  };
  revisao: { id: string; numero: number; respostas: Respostas; comentario: string; municipio_codigo: number; municipio: string; localidade: string };
  revisoes: Revisao[];
  formulario: Formulario;
  midias: { id: string; variavel: string; tipo: string; confirmada_em: string | null }[];
  ocultas: string[];
  pode_retificar: boolean;
}

const quando = (t: string) => new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" });

function Retificar({ d, municipios, aoSalvar }: { d: Detalhe; municipios: { codigo: number; nome: string }[]; aoSalvar: (n: number) => void }) {
  const [respostas, setRespostas] = useState<Respostas>(() => structuredClone(d.revisao.respostas));
  const [municipio, setMunicipio] = useState(d.revisao.municipio_codigo);
  const [localidade, setLocalidade] = useState(d.revisao.localidade);
  const [comentario, setComentario] = useState(d.revisao.comentario);
  const [motivo, setMotivo] = useState("");
  const [mostrarErros, setMostrarErros] = useState(false);
  const { ocupado, erro, executar } = useAcao();
  const efetivas = aplicarSaltos(d.formulario, respostas).efetivas;
  const erros = conferirRespostas(d.formulario, efetivas);

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setMostrarErros(true);
        if (Object.keys(erros).length || motivo.trim().length < 3) return;
        await executar(async () => {
          const r = await api<{ numero: number }>(`/pesquisas/${d.pesquisa.id}/envios/${d.envio.id}/revisoes`, "POST", {
            id: crypto.randomUUID(),
            base_id: d.revisao.id,
            respostas: efetivas,
            comentario,
            municipio,
            localidade,
            motivo: motivo.trim(),
          });
          aoSalvar(r.numero);
        });
      }}
    >
      <p>As fotos, áudios e vídeos são mantidos como chegaram. A revisão atual fica guardada no histórico.</p>
      <label className="block">
        <span className="rotulo block font-semibold">Município</span>
        <select
          className="mt-1 block min-h-11 w-full rounded-lg border-2 border-borda bg-white px-3 py-2"
          value={municipio}
          onChange={(e) => setMunicipio(Number(e.target.value))}
        >
          {municipios.map((m) => (
            <option key={m.codigo} value={m.codigo}>
              {m.nome}
            </option>
          ))}
        </select>
      </label>
      <Campo rotulo="Localidade" maxLength={200} value={localidade} onChange={(e) => setLocalidade(e.target.value)} />
      <Preenchimento formulario={d.formulario} respostas={respostas} aoResponder={(v, x) => setRespostas({ ...respostas, [v]: x })} mostrarErros={mostrarErros} />
      <AreaTexto rotulo="Comentário" maxLength={4000} value={comentario} onChange={(e) => setComentario(e.target.value)} />
      <AreaTexto rotulo="Motivo da retificação (obrigatório)" required minLength={3} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      {mostrarErros && Object.keys(erros).length > 0 && <Erro>Há respostas a corrigir. Veja as marcadas com ✖.</Erro>}
      <Erro>{erro}</Erro>
      <Botao type="submit" disabled={ocupado}>
        Salvar retificação
      </Botao>
    </form>
  );
}

export default function PaginaEnvio() {
  const { id, sid } = useParams<{ id: string; sid: string }>();
  const [numero, setNumero] = useState<number>();
  const [retificando, setRetificando] = useState(false);
  const [salvo, setSalvo] = useState<number>();
  const rota = `/pesquisas/${id}/envios/${sid}${numero ? `?revisao=${numero}` : ""}`;
  const { dados: d, erro, recarregar } = useDados<Detalhe>(rota);
  const pesquisa = useDados<Pesquisa>(`/pesquisas/${id}`);
  const midia = useAcao();

  if (!d) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  const atual = d.revisao.numero === d.envio.revisao_atual;
  const exibidas = aplicarSaltos(d.formulario, d.revisao.respostas).exibidas;
  const verArquivo = (mid: string) =>
    midia.executar(async () => {
      const r = await api<{ url: string }>(`/pesquisas/${id}/midias/${mid}`);
      window.open(r.url, "_blank", "noopener");
    });

  return (
    <>
      <Link href={`/pesquisas/${id}/envios`} className="font-semibold underline">
        ← Formulários recebidos
      </Link>
      <h1 className="text-2xl font-bold">Formulário de {quando(d.envio.finalizada_em)}</h1>
      {salvo && <Sucesso>Retificação salva: revisão {salvo}.</Sucesso>}

      <Cartao titulo="Coleta">
        <ul className="space-y-1">
          <li>Coletado por {d.envio.coletor}{d.envio.aparelho && ` (aparelho “${d.envio.aparelho}”)`}</li>
          <li>Iniciado em {quando(d.envio.iniciada_em)} · finalizado em {quando(d.envio.finalizada_em)}</li>
          <li>
            Recebido em {quando(d.envio.recebida_em)}
            {d.envio.origem === "copia" && " (recuperado de cópia de segurança)"}
          </li>
          <li>
            {d.envio.latitude !== null && d.envio.longitude !== null
              ? `Localização: ${d.envio.latitude.toFixed(5)}, ${d.envio.longitude.toFixed(5)} (precisão de ${Math.round(d.envio.precisao_m ?? 0)} m)${d.envio.municipio_detectado_nome ? `, em ${d.envio.municipio_detectado_nome}` : ", fora do Ceará"}`
              : "Sem localização"}
          </li>
        </ul>
      </Cartao>

      <Cartao titulo={`Histórico (${d.revisoes.length} ${d.revisoes.length === 1 ? "revisão" : "revisões"})`}>
        <ol className="space-y-3">
          {d.revisoes.map((r) => (
            <li key={r.id} className={r.numero === d.revisao.numero ? "rounded-lg bg-creme p-2" : "p-2"}>
              <p className="font-semibold">
                {r.numero === 1 ? "Original" : `Retificação ${r.numero - 1}`} · {quando(r.criada_em)} · {r.autor}
                {r.aparelho ? ` (${r.aparelho})` : r.numero > 1 ? " (pela web)" : ""}
              </p>
              {r.motivo && <p>Motivo: {r.motivo}</p>}
              {r.numero === d.revisao.numero ? (
                <p className="text-sm">Em exibição</p>
              ) : (
                <button type="button" className="min-h-11 underline" onClick={() => (setRetificando(false), setNumero(r.numero))}>
                  Ver esta revisão
                </button>
              )}
            </li>
          ))}
        </ol>
      </Cartao>

      <Cartao
        titulo={`Respostas · revisão ${d.revisao.numero}${atual ? " (atual)" : ""}`}
        acao={
          d.pode_retificar &&
          atual &&
          !retificando && (
            <Botao tipo="secundario" onClick={() => setRetificando(true)}>
              Retificar
            </Botao>
          )
        }
      >
        {d.ocultas.length > 0 && (
          <p className="mb-3 rounded-lg bg-sol/30 p-2">Respostas com dados identificados ficam ocultas para o seu papel na pesquisa.</p>
        )}
        {retificando && pesquisa.dados ? (
          <Retificar
            d={d}
            municipios={pesquisa.dados.municipios}
            aoSalvar={(n) => {
              setRetificando(false);
              setSalvo(n);
              setNumero(undefined);
              recarregar();
            }}
          />
        ) : (
          <>
            <p className="mb-3">
              Município: {d.revisao.municipio}
              {d.revisao.localidade && ` · ${d.revisao.localidade}`}
            </p>
            <Erro>{midia.erro}</Erro>
            <dl className="space-y-3">
              {[...perguntas(d.formulario)]
                .filter(([, , p]) => p.tipo !== "nota" && exibidas.has(p))
                .map(([, , p]) => {
                  const v = d.revisao.respostas[p.variavel];
                  const arquivo = MIDIA.has(p.tipo) && typeof v === "string" ? d.midias.find((m) => m.id === v) : undefined;
                  return (
                    <div key={p.variavel}>
                      <dt className="font-semibold">
                        {p.enunciado} <span className="text-sm font-normal">({p.variavel})</span>
                      </dt>
                      <dd>
                        {d.ocultas.includes(p.variavel) ? (
                          "Oculta"
                        ) : arquivo ? (
                          arquivo.confirmada_em ? (
                            <button type="button" className="min-h-11 underline" disabled={midia.ocupado} onClick={() => void verArquivo(arquivo.id)}>
                              Abrir {p.tipo === "imagem" ? "a foto" : p.tipo === "audio" ? "o áudio" : "o vídeo"}
                            </button>
                          ) : (
                            "Arquivo ainda não chegou do aparelho"
                          )
                        ) : (
                          textoDaResposta(p, v)
                        )}
                      </dd>
                    </div>
                  );
                })}
            </dl>
            {d.revisao.comentario && (
              <p className="mt-4">
                <strong>Comentário:</strong> {d.revisao.comentario}
              </p>
            )}
          </>
        )}
      </Cartao>
    </>
  );
}
