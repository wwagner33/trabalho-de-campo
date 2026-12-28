"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Cartao, Erro, useAcao, useDados } from "@/components/web/ui";
import { api } from "@/lib/api";
import { formatarBytes } from "@/lib/imagem";

interface Relatorio {
  id: string;
  titulo: string;
  texto: string;
  escrito_em: string;
  recebido_em: string;
  autor: string;
  anexo_id: string | null;
  anexo_nome: string | null;
  anexo_tamanho: number | null;
  anexo_recebido: boolean | null;
}

const quando = (t: string) => new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" });

export default function PaginaRelatorios() {
  const { id } = useParams<{ id: string }>();
  const { dados, erro } = useDados<Relatorio[]>(`/pesquisas/${id}/relatorios-campo`);
  const abrir = useAcao();
  if (!dados) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  return (
    <>
      <Link href={`/pesquisas/${id}`} className="font-semibold underline">
        ← Voltar à pesquisa
      </Link>
      <h1 className="text-2xl font-bold">Relatórios de campo</h1>
      <Erro>{abrir.erro}</Erro>
      {!dados.length && <p>Nenhum relatório recebido ainda.</p>}
      {dados.map((r) => (
        <Cartao key={r.id} titulo={r.titulo}>
          <p className="text-sm">
            {r.autor} · escrito em {quando(r.escrito_em)} · recebido em {quando(r.recebido_em)}
          </p>
          {r.texto && <p className="mt-3 whitespace-pre-line">{r.texto}</p>}
          {r.anexo_id && (
            <p className="mt-3">
              Anexo: {r.anexo_nome} ({formatarBytes(r.anexo_tamanho ?? 0)}){" "}
              {r.anexo_recebido ? (
                <button
                  type="button"
                  className="min-h-11 font-semibold underline"
                  disabled={abrir.ocupado}
                  onClick={() =>
                    abrir.executar(async () => {
                      const m = await api<{ url: string }>(`/pesquisas/${id}/midias/${r.anexo_id}`);
                      window.open(m.url, "_blank", "noopener");
                    })
                  }
                >
                  Abrir o anexo
                </button>
              ) : (
                "— ainda não chegou do aparelho"
              )}
            </p>
          )}
        </Cartao>
      ))}
    </>
  );
}
