"use client";

// Importação da cópia de segurança (D20): o arquivo vai direto ao Storage e o servidor o abre com a chave privada
// da pesquisa. Formulários já recebidos não se repetem.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Botao, Cartao, Erro, useAcao, useDados } from "@/components/web/ui";
import { api, ErroApi } from "@/lib/api";
import { TAMANHO_PARTE } from "@/lib/coleta/copia";
import { enviarAoStorage } from "@/lib/coleta/rede";
import { formatarBytes } from "@/lib/imagem";
import type { Pesquisa } from "@/lib/pesquisas";

interface Resumo {
  parte: number;
  partes: number;
  envios: { aceitos: number; ja_recebidos: number; rejeitados: { id: string; mensagem: string }[]; ilegiveis: number };
  relatorios: { aceitos: number; ja_recebidos: number; rejeitados: { id: string; mensagem: string }[]; ilegiveis: number };
  midias: { recuperadas: number; ja_recebidas: number; sem_formulario: number };
}

interface Cabecalho {
  copia?: string;
  parte?: number;
  partes?: number;
  pesquisa_id?: string;
  criada_em?: string;
  formularios?: number;
}

/** O cabeçalho da cópia é legível: serve para pôr as partes em ordem e avisar cedo sobre arquivos trocados. */
async function lerCabecalho(arquivo: File): Promise<Cabecalho | null> {
  const inicio = new Uint8Array(await arquivo.slice(0, 64 * 1024 + 8).arrayBuffer());
  if (inicio.length < 8 || new TextDecoder().decode(inicio.slice(0, 4)) !== "TDC1") return null;
  const tamanho = new DataView(inicio.buffer).getUint32(4);
  try {
    return JSON.parse(new TextDecoder().decode(inicio.slice(8, 8 + tamanho)));
  } catch {
    return null;
  }
}

type Resultado = { nome: string; resumo?: Resumo; erro?: string };

export default function PaginaCopias() {
  const { id } = useParams<{ id: string }>();
  const pesquisa = useDados<Pesquisa>(`/pesquisas/${id}`);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [andamento, setAndamento] = useState("");
  const { ocupado, erro, executar } = useAcao();

  const importar = () =>
    executar(async () => {
      setResultados([]);
      const lidos = await Promise.all(arquivos.map(async (a) => ({ a, c: await lerCabecalho(a) })));
      lidos.sort((x, y) => (x.c?.copia ?? "").localeCompare(y.c?.copia ?? "") || (x.c?.parte ?? 0) - (y.c?.parte ?? 0));
      const saida: Resultado[] = [];
      for (const { a, c } of lidos) {
        setAndamento(`Importando ${a.name}…`);
        if (!c) saida.push({ nome: a.name, erro: "Este arquivo não é uma cópia de segurança da coleta." });
        else if (c.pesquisa_id !== id) saida.push({ nome: a.name, erro: "Esta cópia é de outra pesquisa." });
        else if (a.size > TAMANHO_PARTE) saida.push({ nome: a.name, erro: "O arquivo passa de 50 MB." });
        else
          try {
            const destino = await api<{ id: string; url: string }>(`/pesquisas/${id}/copias`, "POST");
            await enviarAoStorage(destino.url, await a.arrayBuffer(), "application/octet-stream");
            const resumo = await api<Resumo>(`/pesquisas/${id}/copias/${destino.id}/importar`, "POST");
            saida.push({ nome: a.name, resumo });
          } catch (e) {
            saida.push({ nome: a.name, erro: e instanceof ErroApi ? e.message : "Não foi possível importar. Tente de novo." });
          }
        setResultados([...saida]);
      }
      setAndamento("");
    });

  return (
    <>
      <Link href={`/pesquisas/${id}`} className="font-semibold underline">
        ← {pesquisa.dados?.nome ?? "Voltar à pesquisa"}
      </Link>
      <h1 className="text-2xl font-bold">Importar cópia de segurança</h1>
      <Cartao>
        <div className="space-y-4">
          <p>
            Escolha o arquivo <code>.tdc</code> salvo no aplicativo de coleta. Se a cópia veio em partes, escolha todas de uma vez: elas são
            importadas na ordem certa. Formulários que já chegaram não se repetem.
          </p>
          <label className="block">
            <span className="rotulo block font-semibold">Arquivos da cópia</span>
            <input
              type="file"
              multiple
              accept=".tdc,application/octet-stream"
              className="mt-1 block min-h-11 w-full"
              onChange={(e) => {
                setArquivos([...(e.target.files ?? [])]);
                setResultados([]);
              }}
            />
          </label>
          {arquivos.length > 0 && (
            <ul className="text-sm">
              {arquivos.map((a) => (
                <li key={a.name}>
                  {a.name} ({formatarBytes(a.size)})
                </li>
              ))}
            </ul>
          )}
          <Erro>{erro}</Erro>
          <Botao disabled={ocupado || !arquivos.length} onClick={() => void importar()}>
            {ocupado ? "Importando…" : "Importar"}
          </Botao>
          {andamento && <p role="status">{andamento}</p>}
        </div>
      </Cartao>
      {resultados.map((r) => (
        <Cartao key={r.nome} titulo={r.nome}>
          {r.erro ? (
            <Erro>{r.erro}</Erro>
          ) : (
            r.resumo && (
              <div role="status" className="space-y-1">
                {r.resumo.partes > 1 && (
                  <p>
                    Parte {r.resumo.parte} de {r.resumo.partes}
                  </p>
                )}
                <p>
                  Formulários: {r.resumo.envios.aceitos} novos, {r.resumo.envios.ja_recebidos} já recebidos
                  {r.resumo.envios.rejeitados.length > 0 && `, ${r.resumo.envios.rejeitados.length} não aceitos`}
                  {r.resumo.envios.ilegiveis > 0 && `, ${r.resumo.envios.ilegiveis} ilegíveis`}.
                </p>
                <p>
                  Relatórios: {r.resumo.relatorios.aceitos} novos, {r.resumo.relatorios.ja_recebidos} já recebidos.
                </p>
                <p>
                  Arquivos: {r.resumo.midias.recuperadas} recuperados, {r.resumo.midias.ja_recebidas} já recebidos
                  {r.resumo.midias.sem_formulario > 0 && `, ${r.resumo.midias.sem_formulario} sem formulário (importe a primeira parte antes)`}.
                </p>
                {r.resumo.envios.rejeitados.map((x) => (
                  <p key={x.id} className="text-terra-600">
                    Não aceito: {x.mensagem}
                  </p>
                ))}
              </div>
            )
          )}
        </Cartao>
      ))}
    </>
  );
}
