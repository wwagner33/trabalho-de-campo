"use client";

// Relatório de campo: texto digitado ou um arquivo anexado (PDF, DOCX ou TXT, até 10 MB).
import { useRef, useState } from "react";
import { formatarBytes } from "@/lib/imagem";
import { salvarRelatorio } from "@/lib/coleta/acoes";
import { conteudoRelatorio, lerPacotes, relatoriosLocais } from "@/lib/coleta/banco";
import { problemaDoArquivo } from "@/lib/coleta/regras";
import { chave } from "@/lib/coleta/sessao";
import { useColeta, useLocal } from "./contexto";
import { Alerta, Bloco, Botao, CAMPO, quando, Tela } from "./ui";

const POR_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
};

/** Alguns aparelhos não informam o tipo do arquivo; a extensão resolve. */
export const mimeDoArquivo = (a: File) => a.type || POR_EXTENSAO[a.name.split(".").pop()?.toLowerCase() ?? ""] || "";

async function lerRelatorios(pesquisaId: string) {
  const k = chave();
  const pacote = (await lerPacotes(k)).find((p) => p.id === pesquisaId);
  const lista = await relatoriosLocais(pesquisaId);
  const itens = [];
  for (const r of lista.sort((a, b) => b.escrito_em.localeCompare(a.escrito_em))) itens.push({ r, c: await conteudoRelatorio(k, r) });
  return { pacote, itens };
}

export function Relatorios({ pesquisaId }: { pesquisaId: string }) {
  const { voltar, recarregar, sincronizar, desligado } = useColeta();
  const { dados, erro: erroLeitura } = useLocal(() => lerRelatorios(pesquisaId), [pesquisaId]);
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const [anexo, setAnexo] = useState<File | null>(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  return (
    <Tela titulo="Relatório de campo" voltar={voltar}>
      <Alerta>{erroLeitura}</Alerta>
      {dados?.pacote && <p className="text-lg">{dados.pacote.nome}</p>}
      {!desligado && (
        <Bloco titulo="Novo relatório">
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setErro("");
              setOk("");
              if (!titulo.trim()) return setErro("Escreva um título.");
              if (!texto.trim() && !anexo) return setErro("Escreva o relatório ou anexe um arquivo.");
              if (anexo) {
                const problema = problemaDoArquivo("documento", mimeDoArquivo(anexo), anexo.size);
                if (problema) return setErro(`${problema} Use PDF, DOCX ou TXT de até 10 MB.`);
              }
              setOcupado(true);
              try {
                const arquivo = anexo && new File([anexo], anexo.name, { type: mimeDoArquivo(anexo) });
                await salvarRelatorio(chave(), pesquisaId, { titulo: titulo.trim(), texto: texto.trim() }, arquivo);
                setTitulo("");
                setTexto("");
                setAnexo(null);
                if (entrada.current) entrada.current.value = "";
                setOk("Relatório guardado. Ele é enviado quando houver internet.");
                recarregar();
                void sincronizar();
              } catch (falha) {
                setErro(falha instanceof Error ? falha.message : "Não foi possível guardar o relatório.");
              } finally {
                setOcupado(false);
              }
            }}
          >
            <label className="block">
              <span className="rotulo block text-lg font-bold">Título</span>
              <input className={CAMPO} maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            </label>
            <label className="block">
              <span className="rotulo block text-lg font-bold">Relatório</span>
              <textarea className={CAMPO} rows={8} maxLength={20000} value={texto} onChange={(e) => setTexto(e.target.value)} />
            </label>
            <label className="block">
              <span className="rotulo block text-lg font-bold">Ou anexe um arquivo (PDF, DOCX ou TXT, até 10 MB)</span>
              <input
                ref={entrada}
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="mt-1 block min-h-12 w-full text-lg"
                onChange={(e) => setAnexo(e.target.files?.[0] ?? null)}
              />
            </label>
            {anexo && (
              <p>
                {anexo.name} · {formatarBytes(anexo.size)}
              </p>
            )}
            <Alerta>{erro}</Alerta>
            <Alerta tipo="ok">{ok}</Alerta>
            <Botao type="submit" disabled={ocupado}>
              {ocupado ? "Guardando…" : "Guardar relatório"}
            </Botao>
          </form>
        </Bloco>
      )}
      {dados && dados.itens.length > 0 && (
        <Bloco titulo="Relatórios neste aparelho">
          <ul className="space-y-3">
            {dados.itens.map(({ r, c }) => (
              <li key={r.id} className="rounded-lg bg-creme p-3">
                <span className="block font-bold">{c.titulo}</span>
                <span className="block text-sm">
                  {quando(r.escrito_em)} · {r.situacao === "enviado" ? "Enviado" : "Esperando envio"}
                </span>
                {c.anexo && <span className="block">Anexo: {c.anexo.nome}</span>}
                {r.mensagem && <span className="block font-bold text-terra-600">Não aceito: {r.mensagem}</span>}
              </li>
            ))}
          </ul>
        </Bloco>
      )}
    </Tela>
  );
}
