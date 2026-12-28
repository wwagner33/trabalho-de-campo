"use client";

import { useState } from "react";
import { motivoParaNaoCriar, novoFormulario } from "@/lib/coleta/acoes";
import { bytesAEnviar, formulariosLocais, lerConfig, lerPacotes, lerSecreto, type PacoteLocal } from "@/lib/coleta/banco";
import { dataBr, pedeCopia } from "@/lib/coleta/regras";
import { formatarBytes } from "@/lib/imagem";
import { chave } from "@/lib/coleta/sessao";
import { useColeta, useLocal } from "./contexto";
import { Alerta, Bloco, Botao, plural, quando, Tela } from "./ui";

interface Resumo {
  pacote: PacoteLocal;
  emAndamento: number;
  pendentes: number;
  enviados: number;
  recusados: number;
  motivo: string | null;
  lembrarCopia: boolean;
}

async function lerInicio() {
  const k = chave();
  const pacotes = (await lerPacotes(k)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const formularios = await formulariosLocais();
  const resumos: Resumo[] = [];
  for (const p of pacotes) {
    const daPesquisa = formularios.filter((f) => f.pesquisa_id === p.id);
    const ultimaCopia = (await lerConfig<number>(`copia:${p.id}`)) ?? 0;
    const foraDaCopia = daPesquisa.filter((f) => f.situacao === "pendente" && f.atualizado_em > ultimaCopia).map((f) => f.atualizado_em);
    resumos.push({
      pacote: p,
      emAndamento: daPesquisa.filter((f) => f.situacao === "rascunho" || f.editando).length,
      pendentes: daPesquisa.filter((f) => f.situacao === "pendente").length,
      enviados: daPesquisa.filter((f) => f.situacao === "enviado").length,
      recusados: daPesquisa.filter((f) => f.situacao === "pendente" && f.mensagem).length,
      motivo: await motivoParaNaoCriar(p),
      lembrarCopia: pedeCopia(foraDaCopia, p.ajustes),
    });
  }
  return {
    resumos,
    usuario: await lerSecreto<{ nome: string }>(k, "usuario"),
    ultima: await lerConfig<number>("ultima_sincronizacao"),
    bytes: await bytesAEnviar(),
  };
}

export function Inicio() {
  const { online, pendentes, sincronia, desligado, ir, sincronizar, recarregar } = useColeta();
  const { dados, erro } = useLocal(lerInicio, []);
  const [erroNovo, setErroNovo] = useState("");
  const resultado = sincronia.resultado;
  const precisaEntrar = resultado?.erro === "Entre para continuar.";

  async function comecar(p: PacoteLocal) {
    setErroNovo("");
    const motivo = await motivoParaNaoCriar(p);
    if (motivo) return setErroNovo(motivo);
    const id = await novoFormulario(chave(), p);
    recarregar();
    ir({ nome: "preencher", id });
  }

  return (
    <Tela titulo={dados?.usuario ? `Olá, ${dados.usuario.nome.split(" ")[0]}` : "Coleta em campo"}>
      <Alerta>{erro}</Alerta>
      {desligado && (
        <Alerta>
          Este aparelho foi desligado da plataforma. Ele não envia mais formulários. Salve a cópia de segurança e entregue à
          coordenação.
        </Alerta>
      )}

      <Bloco titulo="Envio">
        <p className="text-lg" role="status" aria-live="polite">
          {pendentes === 0
            ? "Tudo enviado."
            : `${plural(pendentes, "item guardado espera", "itens guardados esperam")} envio${dados?.bytes ? ` (${formatarBytes(dados.bytes)} em arquivos)` : ""}.`}
        </p>
        {sincronia.ocupado && <p role="status">{sincronia.texto}</p>}
        {!sincronia.ocupado && resultado && !resultado.erro && (resultado.enviados > 0 || resultado.arquivos > 0) && (
          <Alerta tipo="ok">
            Enviado agora: {plural(resultado.enviados, "item", "itens")}
            {resultado.arquivos > 0 && ` e ${plural(resultado.arquivos, "arquivo", "arquivos")}`}.
          </Alerta>
        )}
        {!sincronia.ocupado && resultado && resultado.expurgadas.length > 0 && (
          <Alerta tipo="aviso">
            Coleta encerrada em {resultado.expurgadas.join(", ")}. Os formulários já enviados saíram deste aparelho e continuam
            guardados na coordenação.
          </Alerta>
        )}
        {!sincronia.ocupado && resultado && resultado.faltam > 0 && (
          <Alerta tipo="aviso">{plural(resultado.faltam, "arquivo ficou", "arquivos ficaram")} para enviar depois.</Alerta>
        )}
        {!sincronia.ocupado && resultado?.erro && !desligado && <Alerta>{resultado.erro}</Alerta>}
        {precisaEntrar && online && <Botao onClick={() => ir({ nome: "entrar" })}>Entrar de novo</Botao>}
        {!desligado && (
          <div className="flex flex-wrap gap-2">
            <Botao disabled={!online || sincronia.ocupado} onClick={() => void sincronizar()}>
              {online ? "Enviar e atualizar agora" : "Sem internet para enviar"}
            </Botao>
            {resultado && resultado.faltam > 0 && (
              <Botao variante="secundario" disabled={!online || sincronia.ocupado} onClick={() => void sincronizar(true)}>
                Enviar os arquivos agora
              </Botao>
            )}
          </div>
        )}
        {dados?.ultima && <p className="text-sm">Última conexão com a coordenação: {quando(dados.ultima)}.</p>}
      </Bloco>

      <Alerta>{erroNovo}</Alerta>
      {dados && dados.resumos.length === 0 && (
        <Bloco>
          <p className="text-lg">Nenhuma pesquisa neste aparelho ainda.</p>
          <p>Com internet, toque em “Enviar e atualizar agora”. Se continuar vazio, peça à coordenação para incluir você na equipe.</p>
        </Bloco>
      )}
      {dados?.resumos.map((r) => (
        <Bloco key={r.pacote.id} titulo={r.pacote.nome}>
          <p>
            Período: {dataBr(r.pacote.inicio)} a {dataBr(r.pacote.fim)}
          </p>
          <ul className="space-y-1">
            {r.emAndamento > 0 && <li>{plural(r.emAndamento, "formulário em preenchimento", "formulários em preenchimento")}</li>}
            <li>{plural(r.pendentes, "formulário esperando envio", "formulários esperando envio")}</li>
            <li>{plural(r.enviados, "formulário enviado", "formulários enviados")}</li>
          </ul>
          {r.recusados > 0 && (
            <Alerta>{plural(r.recusados, "formulário precisa de atenção", "formulários precisam de atenção")}. Veja em “Formulários”.</Alerta>
          )}
          {r.lembrarCopia && (
            <Alerta tipo="aviso">
              Salve uma cópia de segurança: há formulários guardados só neste aparelho.{" "}
              <button type="button" className="min-h-11 underline" onClick={() => ir({ nome: "copia" })}>
                Salvar agora
              </button>
            </Alerta>
          )}
          {r.motivo && <p className="font-bold">{r.motivo}</p>}
          <div className="flex flex-wrap gap-2">
            {!desligado && (
              <Botao disabled={Boolean(r.motivo)} onClick={() => void comecar(r.pacote)}>
                Novo formulário
              </Botao>
            )}
            <Botao variante="secundario" onClick={() => ir({ nome: "formularios", pesquisa: r.pacote.id })}>
              Formulários
            </Botao>
            <Botao variante="secundario" onClick={() => ir({ nome: "relatorios", pesquisa: r.pacote.id })}>
              Relatório de campo
            </Botao>
          </div>
        </Bloco>
      ))}

      <div className="flex flex-wrap gap-2">
        <Botao variante="secundario" onClick={() => ir({ nome: "copia" })}>
          Cópia de segurança
        </Botao>
        <Botao variante="secundario" onClick={() => ir({ nome: "mais" })}>
          Mais opções
        </Botao>
      </div>
    </Tela>
  );
}
