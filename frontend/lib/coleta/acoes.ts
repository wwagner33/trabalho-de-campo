// O que a pessoa faz no aplicativo de coleta, gravado no banco local a cada passo (salvamento automático, D23).
// Fachada sobre o banco local: as telas chamam estas ações e não mexem nos registros cifrados. Toda alteração de um
// formulário passa pela fila serial (fila.ts), a mesma usada pela sincronização.
import { aplicarSaltos, conferirRespostas, type Formulario } from "@/lib/formulario/esquema";
import {
  banco,
  bytesMidia,
  conteudo,
  conteudoRelatorio,
  contarPendentes,
  dadosMidia,
  espacoLivre,
  formularioLocal,
  formulariosLocais,
  relatoriosLocais,
  gravarConfig,
  gravarFormulario,
  guardarMidia,
  lugar,
  type ConteudoFormulario,
  type ConteudoRelatorio,
  type Edicao,
  type FormularioLocal,
  type Gps,
  type PacoteLocal,
  type TipoMidia,
} from "./banco";
import { cifrar, novoId, sha256 } from "./cifra";
import { escreverCopia } from "./copia";
import { coalescer, emFila } from "./fila";
import type { Aparelho } from "./rede";
import { dentroDoPeriodo, midiasDasRespostas, montarEnvio, montarRelatorio, motivoParaNaoComecar } from "./regras";
import { midiasDe } from "./sincronizar";

/** Abaixo disso, não se começa formulário nem se grava arquivo novo. */
export const ESPACO_MINIMO = 30 * 1024 * 1024;

export async function motivoParaNaoCriar(p: PacoteLocal, agora = new Date()): Promise<string | null> {
  const periodo = motivoParaNaoComecar(p, agora);
  if (periodo) return periodo;
  if ((await contarPendentes()) >= p.ajustes.limite_pendentes)
    return `Há ${p.ajustes.limite_pendentes} ou mais formulários esperando envio. Envie antes de começar outro.`;
  const livre = await espacoLivre();
  if (livre !== null && livre < ESPACO_MINIMO) return "Pouco espaço livre no aparelho. Envie os formulários ou libere espaço.";
  return null;
}

export async function novoFormulario(k: CryptoKey, p: PacoteLocal): Promise<string> {
  const id = novoId();
  const c: ConteudoFormulario = {
    versao: p.versao!,
    iniciada_em: new Date().toISOString(),
    finalizada_em: null,
    gps: null,
    revisoes: [],
    recebidas: [],
    edicao: {
      respostas: {},
      comentario: "",
      municipio: p.municipios.length === 1 ? p.municipios[0].codigo : null,
      localidade: "",
      posicao: 0,
    },
  };
  await gravarFormulario(k, { id, pesquisa_id: p.id, situacao: "rascunho", editando: true, criado_em: Date.now() }, c);
  return id;
}


async function ler(k: CryptoKey, id: string): Promise<[FormularioLocal, ConteudoFormulario]> {
  const f = await formularioLocal(id);
  if (!f) throw new Error("Formulário não encontrado neste aparelho.");
  return [f, await conteudo(k, f)];
}

export const lerFormulario = ler;

/** Nome da medida (User Timing; W3C, 2026) do toque à gravação cifrada, conferida no teste de desempenho (seção 8.4). */
export const MEDIDA_SALVAMENTO = "tdc:salvamento";

// Coalescida: a cada toque vale a edição mais recente; não se enfileira uma gravação por letra digitada (fila.ts).
const gravarEdicao = coalescer<{ k: CryptoKey; edicao: Edicao }>(async (id, { k, edicao }) => {
  const [f, c] = await ler(k, id);
  await gravarFormulario(k, f, { ...c, edicao });
});

export const salvarEdicao = (k: CryptoKey, id: string, edicao: Edicao) => {
  const inicio = performance.now();
  return gravarEdicao(id, { k, edicao }).finally(() => {
    // A coleta de um dia inteiro não acumula medidas na memória: recomeça a cada 200.
    if (performance.getEntriesByName(MEDIDA_SALVAMENTO, "measure").length >= 200) performance.clearMeasures(MEDIDA_SALVAMENTO);
    performance.measure(MEDIDA_SALVAMENTO, { start: inicio });
  });
};

export const gravarGps = (k: CryptoKey, id: string, gps: Gps) =>
  emFila(async () => {
    const [f, c] = await ler(k, id);
    if (!c.revisoes.length) await gravarFormulario(k, f, { ...c, gps });
  });

/** Apaga arquivos do formulário que nenhuma revisão (nem a edição em curso, se mantida) cita. */
async function limparArquivos(id: string, definicao: Formulario, c: ConteudoFormulario) {
  const citados = new Set<string>();
  for (const r of c.revisoes) for (const m of midiasDasRespostas(definicao, r.respostas).keys()) citados.add(m);
  if (c.edicao) for (const v of Object.values(c.edicao.respostas)) if (typeof v === "string") citados.add(v);
  await banco()
    .midias.where("dono")
    .equals(id)
    .filter((m) => !citados.has(m.id))
    .delete();
}

/** Problemas que impedem finalizar, por variável ("_local" para o município e "_motivo" para a retificação). */
export function problemasDaEdicao(definicao: Formulario, e: Edicao, retificacao: boolean): Record<string, string> {
  const problemas: Record<string, string> = {};
  if (!e.municipio) problemas._local = "Escolha o município.";
  if (retificacao && (e.motivo ?? "").trim().length < 3) problemas._motivo = "Escreva o motivo da retificação.";
  return { ...problemas, ...conferirRespostas(definicao, aplicarSaltos(definicao, e.respostas).efetivas) };
}

export const finalizar = (k: CryptoKey, id: string, p: PacoteLocal, agora = new Date()) =>
  emFila(async (): Promise<string | null> => {
    const [f, c] = await ler(k, id);
    const definicao = p.versoes[String(c.versao)];
    const e = c.edicao;
    if (!e || !definicao) return "Nada a finalizar.";
    if (!dentroDoPeriodo(p, agora)) return "O período da pesquisa terminou. Este formulário não pode mais ser finalizado.";
    const retificacao = c.revisoes.length > 0;
    if (Object.keys(problemasDaEdicao(definicao, e, retificacao)).length) return "Há respostas a corrigir.";
    const quando = agora.toISOString();
    c.revisoes.push({
      id: novoId(),
      base_id: retificacao ? (e.base_id ?? c.revisoes.at(-1)!.id) : null,
      respostas: aplicarSaltos(definicao, e.respostas).efetivas,
      comentario: e.comentario.trim(),
      municipio: e.municipio!,
      localidade: e.localidade.trim(),
      motivo: retificacao ? e.motivo!.trim() : null,
      criada_em: quando,
    });
    c.finalizada_em ??= quando;
    c.edicao = null;
    await limparArquivos(id, definicao, c);
    await gravarFormulario(k, { ...f, situacao: "pendente", editando: false, mensagem: undefined }, c);
    return null;
  });

/** Rascunho novo: apaga tudo. Retificação: volta à última revisão. */
export const descartar = (k: CryptoKey, id: string, p: PacoteLocal | undefined) =>
  emFila(async () => {
    const [f, c] = await ler(k, id);
    const b = banco();
    if (!c.revisoes.length) {
      await b.transaction("rw", [b.formularios, b.midias], async () => {
        await b.midias.where("dono").equals(id).delete();
        await b.formularios.delete(id);
      });
      return;
    }
    c.edicao = null;
    const definicao = p?.versoes[String(c.versao)];
    if (definicao) await limparArquivos(id, definicao, c);
    await gravarFormulario(k, { ...f, editando: false }, c);
  });

export const comecarRetificacao = (k: CryptoKey, id: string) =>
  emFila(async () => {
    const [f, c] = await ler(k, id);
    const ultima = c.revisoes.at(-1);
    if (!ultima || c.edicao) return;
    c.edicao = {
      respostas: structuredClone(ultima.respostas),
      comentario: ultima.comentario,
      municipio: ultima.municipio,
      localidade: ultima.localidade,
      posicao: 0,
      motivo: "",
      base_id: ultima.id,
    };
    await gravarFormulario(k, { ...f, editando: true }, c);
  });

export async function guardarArquivo(
  k: CryptoKey,
  dono: string,
  dados: { variavel: string; tipo: TipoMidia; mime: string; nome: string },
  bytes: ArrayBuffer,
): Promise<string> {
  const livre = await espacoLivre();
  if (livre !== null && livre < ESPACO_MINIMO + bytes.byteLength) throw new Error("Pouco espaço livre no aparelho para guardar o arquivo.");
  const id = novoId();
  await guardarMidia(k, id, dono, { ...dados, sha256: await sha256(bytes) }, bytes);
  return id;
}

export async function urlDoArquivo(k: CryptoKey, id: string): Promise<{ url: string; mime: string } | null> {
  const m = await banco().midias.get(id);
  if (!m) return null;
  const bytes = await bytesMidia(k, m);
  if (!bytes) return null;
  const { mime } = await dadosMidia(k, m);
  return { url: URL.createObjectURL(new Blob([bytes], { type: mime })), mime };
}

// ---------------------------------------------------------------------------------------- relatórios de campo

export async function salvarRelatorio(
  k: CryptoKey,
  pesquisaId: string,
  c: Omit<ConteudoRelatorio, "anexo">,
  anexo: File | null,
): Promise<void> {
  const id = novoId();
  let dadosAnexo: ConteudoRelatorio["anexo"] = null;
  if (anexo) {
    const bytes = await anexo.arrayBuffer();
    const idAnexo = await guardarArquivo(k, id, { variavel: "", tipo: "documento", mime: anexo.type, nome: anexo.name.slice(0, 200) }, bytes);
    dadosAnexo = { id: idAnexo, nome: anexo.name.slice(0, 200), mime: anexo.type, tamanho: bytes.byteLength };
  }
  const conteudoNovo: ConteudoRelatorio = { ...c, anexo: dadosAnexo };
  await banco().relatorios.put({
    id,
    pesquisa_id: pesquisaId,
    situacao: "pendente",
    escrito_em: new Date().toISOString(),
    c: await cifrar(k, conteudoNovo, lugar.relatorio(id)),
  });
}

// ------------------------------------------------------------------------------------------- cópia de segurança

/** Escreve a cópia de uma pesquisa com tudo o que foi finalizado neste aparelho. */
export async function copiaDaPesquisa(k: CryptoKey, p: PacoteLocal, a: Aparelho): Promise<Blob[]> {
  if (!p.chave_publica) throw new Error("Esta pesquisa ainda não tem chave para a cópia. Atualize as pesquisas com internet.");
  const envios = [];
  const midias = [];
  for (const f of await formulariosLocais(p.id)) {
    const c = await conteudo(k, f);
    const definicao = p.versoes[String(c.versao)];
    if (!c.revisoes.length || !definicao) continue;
    const conhecidas = await midiasDe(k, f.id);
    const envio = montarEnvio(f, c, definicao, conhecidas);
    envios.push(envio);
    for (const d of envio.midias) {
      const local = conhecidas.get(d.id)!.local;
      if (local.dados) midias.push({ id: d.id, tamanho: local.tamanho, ler: () => bytesMidia(k, local) });
    }
  }
  const relatorios = [];
  for (const r of await relatoriosLocais(p.id)) {
    const c = await conteudoRelatorio(k, r);
    const anexo = c.anexo ? (await midiasDe(k, r.id)).get(c.anexo.id) : undefined;
    relatorios.push(montarRelatorio(r, c, anexo?.dados.sha256));
    if (anexo?.local.dados) midias.push({ id: anexo.local.id, tamanho: anexo.local.tamanho, ler: () => bytesMidia(k, anexo.local) });
  }
  const partes = await escreverCopia(
    { pesquisa_id: p.id, usuario_id: a.usuario_id, aparelho_id: a.id, chave_publica: p.chave_publica },
    { envios, relatorios },
    midias,
  );
  await gravarConfig(`copia:${p.id}`, Date.now());
  return partes;
}
