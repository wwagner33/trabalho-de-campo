"use client";

// Cópia de segurança manual (D20): funciona sem internet e só a coordenação, pela plataforma, consegue abri-la.
import { useEffect, useRef, useState } from "react";
import { copiaDaPesquisa } from "@/lib/coleta/acoes";
import { formulariosLocais, lerConfig, lerPacotes, lerSecreto } from "@/lib/coleta/banco";
import { nomeDaCopia } from "@/lib/coleta/copia";
import type { Aparelho } from "@/lib/coleta/rede";
import { chave } from "@/lib/coleta/sessao";
import { formatarBytes } from "@/lib/imagem";
import { useColeta, useLocal } from "./contexto";
import { Alerta, Bloco, Botao, plural, quando, Tela } from "./ui";

interface Arquivo {
  nome: string;
  url: string;
  blob: Blob;
}

async function lerCopias() {
  const k = chave();
  const pacotes = await lerPacotes(k);
  const formularios = await formulariosLocais();
  const itens = [];
  for (const p of pacotes)
    itens.push({
      p,
      finalizados: formularios.filter((f) => f.pesquisa_id === p.id && f.situacao !== "rascunho").length,
      ultima: await lerConfig<number>(`copia:${p.id}`),
    });
  return itens;
}

export function Copia() {
  const { voltar, recarregar } = useColeta();
  const { dados, erro: erroLeitura } = useLocal(lerCopias, []);
  const [arquivos, setArquivos] = useState<Record<string, Arquivo[]>>({});
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState<string>();

  // Endereços dos arquivos prontos: liberados só ao sair da tela.
  const enderecos = useRef<string[]>([]);
  useEffect(() => () => enderecos.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function salvar(pesquisaId: string, nome: string) {
    setErro("");
    setOcupado(pesquisaId);
    try {
      const k = chave();
      const p = (await lerPacotes(k)).find((x) => x.id === pesquisaId)!;
      const a = await lerSecreto<Aparelho>(k, "aparelho");
      if (!a) throw new Error("Habilite este aparelho antes de salvar a cópia.");
      const agora = new Date();
      const partes = await copiaDaPesquisa(k, p, a);
      const prontos = partes.map((blob, i) => ({ nome: nomeDaCopia(nome, agora, i + 1, partes.length), url: URL.createObjectURL(blob), blob }));
      enderecos.current.push(...prontos.map((a) => a.url));
      setArquivos((atual) => ({ ...atual, [pesquisaId]: prontos }));
      recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar a cópia.");
    } finally {
      setOcupado(undefined);
    }
  }

  async function compartilhar(lista: Arquivo[]) {
    const files = lista.map((a) => new File([a.blob], a.nome, { type: "application/octet-stream" }));
    try {
      await navigator.share({ files, title: "Cópia de segurança da coleta" });
    } catch {
      // A pessoa pode cancelar; o botão "Baixar" continua disponível.
    }
  }

  return (
    <Tela titulo="Cópia de segurança" voltar={voltar}>
      <p className="text-lg">
        A cópia guarda os formulários deste aparelho num arquivo. Guarde-o em outro lugar (WhatsApp, e-mail, cartão de memória).
        Se o aparelho for perdido ou não puder enviar, entregue o arquivo à coordenação.
      </p>
      <p>O arquivo é cifrado: só a plataforma da pesquisa consegue abri-lo.</p>
      <Alerta>{erroLeitura || erro}</Alerta>
      {dados?.map(({ p, finalizados, ultima }) => {
        const prontos = arquivos[p.id];
        const podeCompartilhar = prontos && typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([], "x.tdc")] });
        return (
          <Bloco key={p.id} titulo={p.nome}>
            <p>{plural(finalizados, "formulário finalizado neste aparelho", "formulários finalizados neste aparelho")}.</p>
            {ultima && <p className="text-sm">Última cópia: {quando(ultima)}.</p>}
            <Botao disabled={ocupado !== undefined || finalizados === 0} onClick={() => void salvar(p.id, p.nome)}>
              {ocupado === p.id ? "Preparando…" : "Salvar cópia de segurança"}
            </Botao>
            {prontos && (
              <div className="space-y-2" role="status">
                <Alerta tipo="ok">
                  Cópia pronta{prontos.length > 1 ? ` em ${prontos.length} partes. Entregue todas.` : "."}
                </Alerta>
                <ul className="space-y-2">
                  {prontos.map((a) => (
                    <li key={a.nome}>
                      <a href={a.url} download={a.nome} className="inline-flex min-h-12 items-center rounded-xl border-2 border-terra-600 bg-white px-4 font-bold text-terra-600">
                        Baixar {a.nome} ({formatarBytes(a.blob.size)})
                      </a>
                    </li>
                  ))}
                </ul>
                {podeCompartilhar && <Botao onClick={() => void compartilhar(prontos)}>Compartilhar</Botao>}
              </div>
            )}
          </Bloco>
        );
      })}
      {dados && !dados.length && <p>Nenhuma pesquisa neste aparelho.</p>}
    </Tela>
  );
}
