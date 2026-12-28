"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { CamposPesquisa } from "@/components/web/CamposPesquisa";
import { Equipe } from "@/components/web/Equipe";
import { EscolherLocalidades } from "@/components/web/Localidades";
import { MapaCeara } from "@/components/web/MapaCeara";
import { Botao, Campo, Cartao, ESTILO_BOTAO, Erro, Selo, Sucesso, useAcao, useDados } from "@/components/web/ui";
import { api } from "@/lib/api";
import { dataBr, metaValida, type Ajustes, type Dados, type Meta, type Pesquisa, type Situacao } from "@/lib/pesquisas";

const PROXIMA: Partial<Record<Situacao, { situacao: Situacao; botao: string; pergunta: string }>> = {
  rascunho: { situacao: "em_coleta", botao: "Iniciar coleta", pergunta: "Iniciar a coleta desta pesquisa?" },
  em_coleta: {
    situacao: "encerrada",
    botao: "Encerrar coleta",
    pergunta: "Encerrar a coleta? Depois disso, a pesquisa não pode ser alterada.",
  },
  encerrada: { situacao: "arquivada", botao: "Arquivar", pergunta: "Arquivar esta pesquisa?" },
};

function EditarDados({ pesquisa, aoFechar }: { pesquisa: Pesquisa; aoFechar: () => void }) {
  const { nome, descricao, inicio, fim } = pesquisa;
  const [dados, setDados] = useState<Dados>({ nome, descricao, inicio, fim });
  const { ocupado, erro, executar } = useAcao();
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await executar(() => api(`/pesquisas/${pesquisa.id}`, "PATCH", dados))) aoFechar();
      }}
    >
      <Erro>{erro}</Erro>
      <CamposPesquisa dados={dados} aoMudar={setDados} />
      <div className="flex gap-3">
        <Botao type="submit" disabled={ocupado}>
          Salvar dados
        </Botao>
        <Botao tipo="secundario" onClick={aoFechar}>
          Cancelar
        </Botao>
      </div>
    </form>
  );
}

function EditarMetas({ pesquisa, aoFechar }: { pesquisa: Pesquisa; aoFechar: () => void }) {
  const [metas, setMetas] = useState<Meta[]>(pesquisa.municipios);
  const { ocupado, erro, executar } = useAcao();
  const salvar = async () => {
    const municipios = metas.map(({ codigo, meta }) => ({ codigo, meta }));
    if (await executar(() => api(`/pesquisas/${pesquisa.id}/municipios`, "PUT", { municipios }))) aoFechar();
  };
  return (
    <div className="space-y-4">
      <Erro>{erro}</Erro>
      <EscolherLocalidades metas={metas} aoMudar={setMetas} />
      <div className="flex gap-3">
        <Botao disabled={ocupado || metas.some((m) => !metaValida(m.meta))} onClick={salvar}>
          Salvar metas
        </Botao>
        <Botao tipo="secundario" onClick={aoFechar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}

const CAMPOS_AJUSTES: [keyof Ajustes, string, string, number, number][] = [
  ["limite_pendentes", "Formulários guardados no aparelho, no máximo", "Com esse número esperando envio, o aplicativo pede para enviar antes de começar outro.", 1, 1000],
  ["lembrete_copia_formularios", "Lembrar a cópia de segurança a cada (formulários)", "Formulários não enviados que ainda não estão em nenhuma cópia.", 1, 1000],
  ["lembrete_copia_horas", "Ou a cada (horas)", "Tempo desde o formulário mais antigo fora da cópia.", 1, 720],
  ["cota_video_mb", "Cota de vídeos da pesquisa (MB)", "Soma de todos os vídeos recebidos. Zero recusa vídeos.", 0, 1000],
];

function AjustesDaColeta({ pesquisa, aoSalvar }: { pesquisa: Pesquisa; aoSalvar: () => void }) {
  const [ajustes, setAjustes] = useState<Ajustes>(pesquisa.ajustes);
  const [salvo, setSalvo] = useState(false);
  const { ocupado, erro, executar } = useAcao();
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSalvo(false);
        if (await executar(() => api(`/pesquisas/${pesquisa.id}/ajustes`, "PUT", ajustes))) {
          setSalvo(true);
          aoSalvar();
        }
      }}
    >
      <Erro>{erro}</Erro>
      {salvo && <Sucesso>Ajustes salvos. Os aparelhos recebem na próxima conexão.</Sucesso>}
      <div className="grid gap-4 md:grid-cols-2">
        {CAMPOS_AJUSTES.map(([chave, rotulo, ajuda, min, max]) => (
          <Campo
            key={chave}
            rotulo={rotulo}
            ajuda={ajuda}
            type="number"
            min={min}
            max={max}
            required
            value={Number.isNaN(ajustes[chave]) ? "" : ajustes[chave]}
            onChange={(e) => setAjustes({ ...ajustes, [chave]: e.target.valueAsNumber })}
          />
        ))}
      </div>
      <Botao type="submit" disabled={ocupado}>
        Salvar ajustes
      </Botao>
    </form>
  );
}

export default function PaginaPesquisa() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { dados: p, erro, recarregar } = useDados<Pesquisa>(`/pesquisas/${id}`);
  const [editando, setEditando] = useState<"dados" | "metas">();
  const acao = useAcao();

  if (!p) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  const coordena = p.papel === "coordenador";
  const proxima = PROXIMA[p.situacao];
  const fechar = () => {
    setEditando(undefined);
    recarregar();
  };

  return (
    <>
      <div className="space-y-2">
        <Selo situacao={p.situacao} />
        <h1 className="text-2xl font-bold">{p.nome}</h1>
        {coordena && (
          <div className="flex flex-wrap gap-3">
            {proxima && (
              <Botao
                disabled={acao.ocupado}
                onClick={async () => {
                  if (!window.confirm(proxima.pergunta)) return;
                  await acao.executar(() => api(`/pesquisas/${id}/situacao`, "POST", { situacao: proxima.situacao }));
                  recarregar();
                }}
              >
                {proxima.botao}
              </Botao>
            )}
            {p.situacao === "rascunho" && (
              <Botao
                tipo="secundario"
                disabled={acao.ocupado}
                onClick={async () => {
                  if (!window.confirm("Excluir este rascunho? Não é possível desfazer.")) return;
                  if (await acao.executar(() => api(`/pesquisas/${id}`, "DELETE"))) router.replace("/pesquisas");
                }}
              >
                Excluir rascunho
              </Botao>
            )}
          </div>
        )}
      </div>
      <Erro>{acao.erro || erro}</Erro>
      {p.situacao === "encerrada" && p.editavel && (
        <p className="rounded-cartao bg-sol p-3">O período terminou. Para continuar coletando, altere a data de fim.</p>
      )}

      <Cartao
        titulo="Dados da pesquisa"
        acao={
          p.editavel &&
          editando !== "dados" && (
            <Botao tipo="secundario" onClick={() => setEditando("dados")}>
              Editar dados
            </Botao>
          )
        }
      >
        {editando === "dados" ? (
          <EditarDados pesquisa={p} aoFechar={fechar} />
        ) : (
          <>
            <p>
              <strong>Período:</strong> {dataBr(p.inicio)} a {dataBr(p.fim)}
            </p>
            {p.descricao && <p className="mt-2 whitespace-pre-line">{p.descricao}</p>}
          </>
        )}
      </Cartao>

      <Cartao
        titulo="Localidades e metas"
        acao={
          p.editavel &&
          editando !== "metas" && (
            <Botao tipo="secundario" onClick={() => setEditando("metas")}>
              Editar metas
            </Botao>
          )
        }
      >
        {editando === "metas" ? (
          <EditarMetas pesquisa={p} aoFechar={fechar} />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <p className="text-lg font-bold">Meta total: {p.meta_total} formulários</p>
              <table className="mt-3 w-full text-left">
                <thead>
                  <tr className="border-b-2 border-borda">
                    <th scope="col" className="py-2">
                      Município
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Meta
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {p.municipios.map((m) => (
                    <tr key={m.codigo} className="border-b border-borda/40">
                      <th scope="row" className="py-2 font-normal">
                        {m.nome}
                      </th>
                      <td className="py-2 text-right">{m.meta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <MapaCeara marcados={new Set(p.municipios.map((m) => m.codigo))} />
          </div>
        )}
      </Cartao>

      {p.equipe && (
        <Cartao titulo="Equipe">
          <Equipe pesquisaId={id} membros={p.equipe} podeGerir={coordena && p.editavel} aoMudar={recarregar} />
        </Cartao>
      )}

      <Cartao titulo="Formulário">
        <p>
          {p.formulario.versao
            ? `Versão publicada: ${p.formulario.versao}.`
            : p.formulario.tem_rascunho
              ? "Em montagem: ainda não há versão publicada."
              : "Ainda não montado."}
          {p.situacao === "rascunho" && !p.formulario.versao && " A coleta só pode começar depois da primeira publicação."}
        </p>
        <Link href={`/pesquisas/${id}/formulario`} className={`mt-4 ${ESTILO_BOTAO.primario}`}>
          {p.papel === "campo" ? "Ver formulário" : p.formulario.tem_rascunho ? "Abrir formulário" : "Montar formulário"}
        </Link>
      </Cartao>

      {p.situacao !== "rascunho" && (
        <Cartao titulo="Coleta">
          <p>
            {p.envios === 1 ? "1 formulário recebido" : `${p.envios} formulários recebidos`}
            {p.papel === "campo" ? " de você." : "."} A equipe coleta pelo aplicativo, no endereço /coleta.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/pesquisas/${id}/monitoramento`} className={ESTILO_BOTAO.primario}>
              Monitoramento
            </Link>
            <Link href={`/pesquisas/${id}/envios`} className={ESTILO_BOTAO.secundario}>
              Formulários recebidos
            </Link>
            <Link href={`/pesquisas/${id}/relatorios-campo`} className={ESTILO_BOTAO.secundario}>
              Relatórios de campo
            </Link>
            <Link href={`/pesquisas/${id}/copias`} className={ESTILO_BOTAO.secundario}>
              Importar cópia de segurança
            </Link>
          </div>
        </Cartao>
      )}

      {p.papel !== "campo" && p.formulario.versao && (
        <Cartao titulo="Análise e exportação">
          <p>Estatísticas, gráficos, relatório em PDF e dados para outras ferramentas, com os dados pessoais protegidos.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/pesquisas/${id}/analise`} className={ESTILO_BOTAO.primario}>
              Analisar
            </Link>
            <Link href={`/pesquisas/${id}/exportar`} className={ESTILO_BOTAO.secundario}>
              Exportar dados
            </Link>
          </div>
        </Cartao>
      )}

      {coordena && p.situacao !== "arquivada" && (
        <Cartao titulo="Ajustes da coleta">
          <AjustesDaColeta pesquisa={p} aoSalvar={recarregar} />
        </Cartao>
      )}
    </>
  );
}
