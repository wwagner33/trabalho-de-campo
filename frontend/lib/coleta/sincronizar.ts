// Sincronização: atualiza as pesquisas, envia formulários e relatórios em lotes e depois os arquivos.
//
// Tudo é idempotente pelo identificador gerado no aparelho (formulário, revisão, arquivo): se a conexão cair no meio,
// basta repetir. Nada sai do aparelho antes de o servidor confirmar; os bytes de um arquivo só são apagados depois
// que o servidor confere tamanho, tipo e soma SHA-256.
//
// Padrões usados:
// - Voo único: uma sincronização por vez; quem pede outra durante a primeira recebe o mesmo resultado.
// - Método-modelo com estratégias: o laço de envio (lotes, respostas, arquivos) é um só (`enviarRemessa`); o que muda
//   entre formulários e relatórios de campo fica em cada `Remessa`.
// - Escritor único: toda leitura-alteração-gravação de um registro passa pela fila serial (fila.ts), a mesma do
//   salvamento automático das telas.
import { ErroApi, mensagem } from "@/lib/api";
import {
  apagarTudo,
  banco,
  bytesMidia,
  conteudo,
  conteudoRelatorio,
  dadosMidia,
  gravarConfig,
  gravarFormulario,
  gravarPacote,
  gravarSecreto,
  lerPacotes,
  lerSecreto,
  type MidiaLocal,
  type Pacote,
  type PacoteLocal,
  pendentesPorPesquisa,
} from "./banco";
import { emFila } from "./fila";
import { AparelhoDesligado, apiColeta, enviarAoStorage, type Aparelho } from "./rede";
import { emLotes, montarEnvio, montarRelatorio, type MidiaConhecida } from "./regras";
import { chave } from "./sessao";

export interface Resultado {
  enviados: number;
  recusados: number;
  arquivos: number;
  /** Arquivos que ficaram para depois (envio só a pedido, ou falha). */
  faltam: number;
  /** Pesquisas encerradas cujos formulários já enviados saíram do aparelho (seção 6.3.2 do plano). */
  expurgadas: string[];
  erro?: string;
  desligado?: { apagar: boolean };
}

type RespostaItem = { id: string; situacao: "aceito" | "ja_recebido" | "rejeitado"; mensagem?: string; midias_pendentes: string[] };

export interface PacoteServidor {
  usuario: { id: string; nome: string; email: string };
  aparelho: { id: string; nome: string };
  hoje: string;
  pesquisas: Pacote[];
}

// ------------------------------------------------------------------------------------------------ voo único

let emCurso: Promise<Resultado> | null = null;

export function sincronizar(opcoes: { arquivos?: boolean; aoAvancar?: (texto: string) => void } = {}): Promise<Resultado> {
  emCurso ??= executar(opcoes.arquivos ?? true, opcoes.aoAvancar ?? (() => undefined)).finally(() => {
    emCurso = null;
  });
  return emCurso;
}

export const sincronizando = () => emCurso !== null;

// ------------------------------------------------------------------------------------------------- pacotes

/** Guarda o pacote novo, mantendo as versões antigas do formulário e as pesquisas com formulários no aparelho. */
/** Grava as pesquisas recebidas e devolve o nome das que tiveram formulários já enviados apagados do aparelho. */
export async function atualizarPacotes(k: CryptoKey, pesquisas: Pacote[]): Promise<string[]> {
  const antigos = new Map((await lerPacotes(k)).map((p) => [p.id, p]));
  for (const p of pesquisas) {
    const versoes = { ...(antigos.get(p.id)?.versoes ?? {}) };
    if (p.formulario && p.versao) versoes[String(p.versao)] = p.formulario;
    await gravarPacote(k, { ...p, versoes });
    antigos.delete(p.id);
  }
  // Pesquisa que saiu da lista (encerrada e fora do prazo, ou a pessoa saiu da equipe): fica só se houver
  // formulário ou relatório dela ainda não enviado; os já enviados são apagados do aparelho.
  const b = banco();
  const expurgadas: string[] = [];
  for (const [id, antigo] of antigos)
    await emFila(async () => {
      const formularios = await b.formularios.where("pesquisa_id").equals(id).toArray();
      const relatorios = await b.relatorios.where("pesquisa_id").equals(id).toArray();
      const enviados = formularios.filter((f) => f.situacao === "enviado" && !f.editando).map((f) => f.id);
      const relEnviados = relatorios.filter((r) => r.situacao === "enviado").map((r) => r.id);
      if (enviados.length || relEnviados.length) expurgadas.push(antigo.nome);
      await b.transaction("rw", [b.formularios, b.relatorios, b.midias, b.pesquisas], async () => {
        await b.formularios.bulkDelete(enviados);
        await b.relatorios.bulkDelete(relEnviados);
        await b.midias.where("dono").anyOf([...enviados, ...relEnviados]).delete();
        if (enviados.length === formularios.length && relEnviados.length === relatorios.length) await b.pesquisas.delete(id);
      });
    });
  return expurgadas;
}

export async function midiasDe(k: CryptoKey, dono: string): Promise<Map<string, MidiaConhecida & { local: MidiaLocal }>> {
  const lista = await banco().midias.where("dono").equals(dono).toArray();
  const mapa = new Map<string, MidiaConhecida & { local: MidiaLocal }>();
  for (const m of lista) mapa.set(m.id, { tamanho: m.tamanho, dados: await dadosMidia(k, m), local: m });
  return mapa;
}

// --------------------------------------------------------------------------------------- remessas (estratégias)

/** Um item pronto para ir ao servidor: o corpo no formato da API e os arquivos que ele declara. */
interface Preparado {
  id: string;
  corpo: unknown;
  arquivos: MidiaLocal[];
  /** Revisões enviadas (só formulários). */
  revisoes: string[];
}

/** O que muda entre formulários e relatórios; o laço comum está em `enviarRemessa`. */
interface Remessa {
  campo: "envios" | "relatorios";
  maxItens: number;
  rotulo: string;
  preparar(k: CryptoKey, pacotes: Map<string, PacoteLocal>): Promise<Preparado[]>;
  /** Grava a aceitação; `faltam` são os arquivos que o servidor ainda espera deste item. */
  aceito(k: CryptoKey, p: Preparado, faltam: Set<string>): Promise<void>;
  recusado(k: CryptoKey, p: Preparado, mensagem: string): Promise<void>;
}

const FORMULARIOS: Remessa = {
  campo: "envios",
  maxItens: 50,
  rotulo: "formulários",
  async preparar(k, pacotes) {
    const itens: Preparado[] = [];
    for (const f of await banco().formularios.where("situacao").equals("pendente").toArray()) {
      const c = await conteudo(k, f);
      const definicao = pacotes.get(f.pesquisa_id)?.versoes[String(c.versao)];
      if (!definicao || !c.revisoes.length) continue;
      const midias = await midiasDe(k, f.id);
      // Todas as revisões vão de novo; o servidor ignora as que já tem.
      const corpo = montarEnvio(f, c, definicao, midias);
      itens.push({ id: f.id, corpo, arquivos: corpo.midias.map((d) => midias.get(d.id)!.local), revisoes: corpo.revisoes.map((r) => r.id) });
    }
    return itens;
  },
  aceito: (k, p, faltam) =>
    emFila(async () => {
      const atual = await banco().formularios.get(p.id);
      if (!atual) return;
      const c = await conteudo(k, atual);
      const recebidas = [...new Set([...c.recebidas, ...p.revisoes])];
      const tudo = faltam.size === 0 && c.revisoes.every((r) => recebidas.includes(r.id));
      await gravarFormulario(
        k,
        { ...atual, mensagem: undefined, situacao: tudo ? "enviado" : "pendente", enviado_em: tudo ? Date.now() : atual.enviado_em },
        { ...c, recebidas },
      );
    }),
  recusado: (k, p, texto) =>
    emFila(async () => {
      const atual = await banco().formularios.get(p.id);
      if (atual) await gravarFormulario(k, { ...atual, mensagem: texto }, await conteudo(k, atual));
    }),
};

const RELATORIOS: Remessa = {
  campo: "relatorios",
  maxItens: 20,
  rotulo: "relatórios de campo",
  async preparar(k) {
    const itens: Preparado[] = [];
    for (const r of await banco().relatorios.where("situacao").equals("pendente").toArray()) {
      const c = await conteudoRelatorio(k, r);
      const anexo = c.anexo ? (await midiasDe(k, r.id)).get(c.anexo.id) : undefined;
      itens.push({ id: r.id, corpo: montarRelatorio(r, c, anexo?.dados.sha256), arquivos: anexo ? [anexo.local] : [], revisoes: [] });
    }
    return itens;
  },
  aceito: async (_k, p, faltam) => {
    await banco().relatorios.update(p.id, { mensagem: undefined, situacao: faltam.size ? "pendente" : "enviado" });
  },
  recusado: async (_k, p, texto) => {
    await banco().relatorios.update(p.id, { mensagem: texto });
  },
};

// ------------------------------------------------------------------------------------------ laço comum

/** Arquivo confirmado pelo servidor: os bytes saem do aparelho (só os metadados ficam, para a cópia e a lista). */
const marcarArquivoEnviado = (m: MidiaLocal) => banco().midias.update(m.id, { situacao: "enviada", dados: undefined });

async function enviarArquivo(k: CryptoKey, a: Aparelho, m: MidiaLocal): Promise<void> {
  const autorizacao = await apiColeta<{ ja_enviada?: boolean; url?: string; mime?: string }>(a, `/coleta/midias/${m.id}/autorizar`, "POST");
  if (!autorizacao.ja_enviada && autorizacao.url && autorizacao.mime) {
    const bytes = await bytesMidia(k, m);
    if (!bytes) throw new ErroApi("O arquivo não está mais neste aparelho.", 0);
    await enviarAoStorage(autorizacao.url, bytes, autorizacao.mime);
  }
  await apiColeta(a, `/coleta/midias/${m.id}/confirmar`, "POST");
  await marcarArquivoEnviado(m);
}

interface Espera {
  remessa: Remessa;
  item: Preparado;
  faltam: Set<string>;
}

/** Envia uma remessa em lotes e devolve os itens que esperam arquivos. */
async function enviarRemessa(
  k: CryptoKey,
  a: Aparelho,
  remessa: Remessa,
  pacotes: Map<string, PacoteLocal>,
  resultado: Resultado,
  aoAvancar: (texto: string) => void,
): Promise<Espera[]> {
  const esperas: Espera[] = [];
  const lotes = emLotes(await remessa.preparar(k, pacotes), remessa.maxItens);
  for (const [i, lote] of lotes.entries()) {
    aoAvancar(`Enviando ${remessa.rotulo} (${i + 1} de ${lotes.length})…`);
    const resposta = await apiColeta<Record<Remessa["campo"], RespostaItem[]>>(a, "/coleta/sincronizar", "POST", {
      envios: [],
      relatorios: [],
      [remessa.campo]: lote.map((item) => item.corpo),
      // A hora do aparelho: o servidor sinaliza relógios errados no monitoramento.
      relogio: new Date().toISOString(),
    });
    for (const r of resposta[remessa.campo]) {
      const item = lote.find((x) => x.id === r.id);
      if (!item) continue;
      if (r.situacao === "rejeitado") {
        resultado.recusados++;
        await remessa.recusado(k, item, r.mensagem ?? "Não aceito.");
        continue;
      }
      if (r.situacao === "aceito") resultado.enviados++;
      const faltam = new Set(r.midias_pendentes);
      // Arquivo que o servidor já tem (a resposta de um envio anterior se perdeu): só falta marcar.
      for (const m of item.arquivos) if (!faltam.has(m.id) && m.situacao === "local") await marcarArquivoEnviado(m);
      await remessa.aceito(k, item, faltam);
      if (faltam.size) esperas.push({ remessa, item, faltam });
    }
  }
  return esperas;
}

async function executar(arquivos: boolean, aoAvancar: (texto: string) => void): Promise<Resultado> {
  const resultado: Resultado = { enviados: 0, recusados: 0, arquivos: 0, faltam: 0, expurgadas: [] };
  const k = chave();
  const a = await lerSecreto<Aparelho>(k, "aparelho");
  if (!a) return { ...resultado, erro: "Habilite este aparelho para enviar." };
  try {
    aoAvancar("Atualizando as pesquisas…");
    const pacote = await apiColeta<PacoteServidor>(a, "/coleta/pesquisas");
    resultado.expurgadas = await atualizarPacotes(k, pacote.pesquisas);
    await gravarSecreto(k, "usuario", pacote.usuario);
    const pacotes = new Map<string, PacoteLocal>((await lerPacotes(k)).map((p) => [p.id, p]));

    const esperas: Espera[] = [];
    for (const remessa of [FORMULARIOS, RELATORIOS]) esperas.push(...(await enviarRemessa(k, a, remessa, pacotes, resultado, aoAvancar)));

    // Arquivos: um por vez, direto ao Storage. O item passa a "enviado" quando o último arquivo chega.
    const total = esperas.reduce((s, e) => s + e.faltam.size, 0);
    if (!arquivos) resultado.faltam = total;
    else {
      let n = 0;
      for (const espera of esperas) {
        for (const m of espera.item.arquivos.filter((x) => espera.faltam.has(x.id))) {
          aoAvancar(`Enviando arquivos (${++n} de ${total})…`);
          try {
            await enviarArquivo(k, a, m);
            espera.faltam.delete(m.id);
            resultado.arquivos++;
          } catch (e) {
            if (e instanceof AparelhoDesligado) throw e;
            resultado.faltam++;
          }
        }
        if (!espera.faltam.size) await espera.remessa.aceito(k, espera.item, espera.faltam);
      }
    }
    // O que ficou no aparelho, para o painel da coordenação. Uma falha aqui não desfaz o envio.
    await apiColeta(a, "/coleta/aparelho/pendencias", "POST", { pesquisas: await pendentesPorPesquisa() }).catch((e) => {
      if (e instanceof AparelhoDesligado) throw e;
    });
    await gravarConfig("ultima_sincronizacao", Date.now());
    return resultado;
  } catch (e) {
    if (e instanceof AparelhoDesligado) {
      if (e.apagar) await apagarTudo();
      else await gravarConfig("desligado", true);
      return { ...resultado, desligado: { apagar: e.apagar }, erro: e.message };
    }
    return { ...resultado, erro: mensagem(e) };
  }
}

/** Guarda o aparelho habilitado: o segredo vai cifrado; o dono, às claras, para conferir quem entra de novo. */
export async function guardarAparelho(k: CryptoKey, a: Aparelho): Promise<void> {
  await gravarSecreto(k, "aparelho", a);
  await gravarConfig("dono", a.usuario_id);
}
