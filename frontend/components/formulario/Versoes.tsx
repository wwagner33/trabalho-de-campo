"use client";

import { useState } from "react";
import { Botao, Cartao, Erro, useAcao } from "@/components/web/ui";
import { api, baixar } from "@/lib/api";
import type { Formulario } from "@/lib/formulario/esquema";
import { Previa } from "./Previa";

export type Versao = { versao: number; publicada_em: string; publicada_por: string };

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" });

/** Histórico de versões publicadas (imutáveis) e arquivos para baixar. */
export function Versoes({
  pesquisaId,
  versoes,
  rascunho,
}: {
  pesquisaId: string;
  versoes: Versao[];
  rascunho: boolean;
}) {
  const { ocupado, erro, executar } = useAcao();
  const [aberta, setAberta] = useState<{ versao: number; definicao: Formulario }>();
  const base = `/pesquisas/${pesquisaId}/formulario`;
  const arquivo = (formato: "md" | "pdf", versao?: number) =>
    executar(() => baixar(`${base}/exportar?formato=${formato}${versao ? `&versao=${versao}` : ""}`));

  return (
    <div className="space-y-5">
      <Erro>{erro}</Erro>
      {rascunho && (
        <Cartao titulo="Rascunho atual">
          <p>Baixe o rascunho para revisar ou guardar. O Markdown pode ser editado e importado de novo.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Botao tipo="secundario" disabled={ocupado} onClick={() => arquivo("md")}>
              Baixar rascunho (Markdown)
            </Botao>
            <Botao tipo="secundario" disabled={ocupado} onClick={() => arquivo("pdf")}>
              Baixar rascunho (PDF)
            </Botao>
          </div>
        </Cartao>
      )}
      <Cartao titulo="Versões publicadas">
        {versoes.length === 0 ? (
          <p>Nenhuma versão publicada ainda.</p>
        ) : (
          <ul className="divide-y divide-borda/40">
            {versoes.map((v) => (
              <li key={v.versao} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-48">
                  <strong className="rotulo">Versão {v.versao}</strong>
                  <span className="block text-sm">
                    {quando(v.publicada_em)} · {v.publicada_por}
                  </span>
                </span>
                <Botao
                  tipo="secundario"
                  disabled={ocupado}
                  onClick={() =>
                    executar(async () =>
                      setAberta(await api<{ versao: number; definicao: Formulario }>(`${base}/versoes/${v.versao}`)),
                    )
                  }
                >
                  Ver
                </Botao>
                <Botao tipo="secundario" disabled={ocupado} onClick={() => arquivo("md", v.versao)}>
                  Markdown
                </Botao>
                <Botao tipo="secundario" disabled={ocupado} onClick={() => arquivo("pdf", v.versao)}>
                  PDF
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
      {aberta && (
        <Cartao
          titulo={`Versão ${aberta.versao} (somente leitura)`}
          acao={
            <Botao tipo="secundario" onClick={() => setAberta(undefined)}>
              Fechar
            </Botao>
          }
        >
          <Previa key={aberta.versao} formulario={aberta.definicao} />
        </Cartao>
      )}
    </div>
  );
}
