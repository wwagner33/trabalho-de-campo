// Banco local do aplicativo de coleta (IndexedDB, via Dexie), separado do banco do aplicativo de teste da Fase 0.
//
// Gravação durável (D23): cada transação só termina depois de chegar ao disco ("strict"; W3C Indexed Database API
// 3.0, seção 2.7, durabilidade). Às claras ficam só identificadores, situações e datas, para contar o que falta
// enviar mesmo com o aplicativo bloqueado; respostas, fotos, relatórios e o pacote das pesquisas ficam cifrados
// (cifra.ts), cada um preso ao seu lugar pelos dados autenticados.
import Dexie, { type EntityTable } from "dexie";
import type { Respostas } from "@/lib/formulario/condicao";
import type { Formulario } from "@/lib/formulario/esquema";
import { cifrar, cifrarBytes, decifrar, decifrarBytes, type Cifrado, type Envolvida } from "./cifra";

// ------------------------------------------------------------------------------------------- tipos guardados

export interface Trava {
  sal: string;
  iteracoes: number;
  pin: Envolvida;
  biometria?: { credencialId: string; sal: string; chave: Envolvida };
}

export interface Gps {
  latitude: number;
  longitude: number;
  precisao: number;
  em: string;
}

export interface Municipio {
  codigo: number;
  nome: string;
}

export interface Ajustes {
  limite_pendentes: number;
  lembrete_copia_formularios: number;
  lembrete_copia_horas: number;
}

/** O que o servidor manda de cada pesquisa (GET /coleta/pesquisas). */
export interface Pacote {
  id: string;
  nome: string;
  descricao: string;
  inicio: string;
  fim: string;
  situacao: string;
  papel: string;
  aceita_novos: boolean;
  envio_ate: string;
  versao: number | null;
  formulario: Formulario | null;
  municipios: Municipio[];
  chave_publica: string | null;
  ajustes: Ajustes;
}

/** Pacote guardado: também as versões anteriores do formulário ainda usadas por formulários do aparelho. */
export type PacoteLocal = Pacote & { versoes: Record<string, Formulario> };

export interface Edicao {
  respostas: Respostas;
  comentario: string;
  municipio: number | null;
  localidade: string;
  /** Pergunta em que a pessoa parou. */
  posicao: number;
  /** Só nas retificações. */
  motivo?: string;
  base_id?: string;
}

export interface RevisaoLocal {
  id: string;
  base_id: string | null;
  respostas: Respostas;
  comentario: string;
  municipio: number;
  localidade: string;
  motivo: string | null;
  criada_em: string;
}

export interface ConteudoFormulario {
  versao: number;
  iniciada_em: string;
  finalizada_em: string | null;
  gps: Gps | null;
  revisoes: RevisaoLocal[];
  /** Revisões que o servidor já confirmou. */
  recebidas: string[];
  edicao: Edicao | null;
}

export type SituacaoFormulario = "rascunho" | "pendente" | "enviado";

export interface FormularioLocal {
  id: string;
  pesquisa_id: string;
  situacao: SituacaoFormulario;
  /** Retificação começada e ainda não concluída. */
  editando: boolean;
  /** Motivo da última recusa do servidor; o formulário segue guardado e é reenviado. */
  mensagem?: string;
  criado_em: number;
  atualizado_em: number;
  enviado_em?: number;
  c: Cifrado;
}

export type TipoMidia = "imagem" | "audio" | "video" | "documento";

export interface DadosMidia {
  variavel: string;
  tipo: TipoMidia;
  mime: string;
  nome: string;
  sha256: string;
}

export interface MidiaLocal {
  id: string;
  /** Formulário ou relatório a que pertence. */
  dono: string;
  situacao: "local" | "enviada";
  tamanho: number;
  m: Cifrado;
  /** Os bytes saem do aparelho depois que o servidor confirma o arquivo. */
  dados?: Cifrado;
}

export interface ConteudoRelatorio {
  titulo: string;
  texto: string;
  anexo: { id: string; nome: string; mime: string; tamanho: number } | null;
}

export interface RelatorioLocal {
  id: string;
  pesquisa_id: string;
  situacao: "pendente" | "enviado";
  escrito_em: string;
  mensagem?: string;
  c: Cifrado;
}

export interface PesquisaLocal {
  id: string;
  c: Cifrado;
}

interface ItemConfig {
  chave: string;
  valor: unknown;
}

// --------------------------------------------------------------------------------------------------- banco

class BancoColeta extends Dexie {
  config!: EntityTable<ItemConfig, "chave">;
  pesquisas!: EntityTable<PesquisaLocal, "id">;
  formularios!: EntityTable<FormularioLocal, "id">;
  midias!: EntityTable<MidiaLocal, "id">;
  relatorios!: EntityTable<RelatorioLocal, "id">;

  constructor() {
    super("coleta-terra", { chromeTransactionDurability: "strict" });
    this.version(1).stores({
      config: "chave",
      pesquisas: "id",
      formularios: "id, pesquisa_id, situacao",
      midias: "id, dono, situacao",
      relatorios: "id, pesquisa_id, situacao",
    });
  }
}

let instancia: BancoColeta | null = null;

export function banco(): BancoColeta {
  instancia ??= new BancoColeta();
  return instancia;
}

/** Apaga tudo o que o aplicativo de coleta guardou neste aparelho. */
export async function apagarTudo(): Promise<void> {
  const b = banco();
  b.close();
  await b.delete();
  instancia = null;
}

/** Pede ao navegador que não apague os dados por falta de espaço (W3C Storage Standard, seção 4.5). */
export async function pedirPersistencia(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
  } catch {
    return false;
  }
}

/** Espaço livre estimado, em bytes; null se o navegador não informar. */
export async function espacoLivre(): Promise<number | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e?.quota !== undefined && e.usage !== undefined ? e.quota - e.usage : null;
  } catch {
    return null;
  }
}

export async function lerConfig<T>(chave: string): Promise<T | undefined> {
  return (await banco().config.get(chave))?.valor as T | undefined;
}

export async function gravarConfig(chave: string, valor: unknown): Promise<void> {
  await banco().config.put({ chave, valor });
}

// ---------------------------------------------------------------------------------------- conteúdo cifrado

export const lugar = {
  pesquisa: (id: string) => `pesquisa:${id}`,
  formulario: (id: string) => `formulario:${id}`,
  relatorio: (id: string) => `relatorio:${id}`,
  midia: (id: string) => `midia:${id}`,
  bytes: (id: string) => `midia-bytes:${id}`,
  config: (chave: string) => `config:${chave}`,
};

export async function lerSecreto<T>(chave: CryptoKey, nome: string): Promise<T | undefined> {
  const c = await lerConfig<Cifrado>(nome);
  return c ? decifrar<T>(chave, c, lugar.config(nome)) : undefined;
}

export async function gravarSecreto(chave: CryptoKey, nome: string, valor: unknown): Promise<void> {
  await gravarConfig(nome, await cifrar(chave, valor, lugar.config(nome)));
}

export async function lerPacotes(chave: CryptoKey): Promise<PacoteLocal[]> {
  const todos = await banco().pesquisas.toArray();
  return Promise.all(todos.map((p) => decifrar<PacoteLocal>(chave, p.c, lugar.pesquisa(p.id))));
}

export async function gravarPacote(chave: CryptoKey, p: PacoteLocal): Promise<void> {
  await banco().pesquisas.put({ id: p.id, c: await cifrar(chave, p, lugar.pesquisa(p.id)) });
}

export const conteudo = (chave: CryptoKey, f: FormularioLocal) =>
  decifrar<ConteudoFormulario>(chave, f.c, lugar.formulario(f.id));

export async function gravarFormulario(
  chave: CryptoKey,
  f: Omit<FormularioLocal, "c" | "atualizado_em">,
  c: ConteudoFormulario,
): Promise<FormularioLocal> {
  const registro: FormularioLocal = { ...f, atualizado_em: Date.now(), c: await cifrar(chave, c, lugar.formulario(f.id)) };
  await banco().formularios.put(registro);
  return registro;
}

export async function guardarMidia(
  chave: CryptoKey,
  id: string,
  dono: string,
  dados: DadosMidia,
  bytes: ArrayBuffer,
): Promise<void> {
  await banco().midias.put({
    id,
    dono,
    situacao: "local",
    tamanho: bytes.byteLength,
    m: await cifrar(chave, dados, lugar.midia(id)),
    dados: await cifrarBytes(chave, bytes, lugar.bytes(id)),
  });
}

export const dadosMidia = (chave: CryptoKey, m: MidiaLocal) => decifrar<DadosMidia>(chave, m.m, lugar.midia(m.id));

export async function bytesMidia(chave: CryptoKey, m: MidiaLocal): Promise<ArrayBuffer | null> {
  return m.dados ? decifrarBytes(chave, m.dados, lugar.bytes(m.id)) : null;
}

export const conteudoRelatorio = (chave: CryptoKey, r: RelatorioLocal) =>
  decifrar<ConteudoRelatorio>(chave, r.c, lugar.relatorio(r.id));

// ------------------------------------------------------------------- consultas (repositório do banco local)
// As telas leem por aqui, sem conhecer tabelas nem índices.

export const formulariosLocais = (pesquisaId?: string) =>
  pesquisaId ? banco().formularios.where("pesquisa_id").equals(pesquisaId).toArray() : banco().formularios.toArray();

export const relatoriosLocais = (pesquisaId: string) => banco().relatorios.where("pesquisa_id").equals(pesquisaId).toArray();

export const formularioLocal = (id: string) => banco().formularios.get(id);

/** Quantos formulários e relatórios faltam enviar. Funciona com o aplicativo bloqueado. */
export async function contarPendentes(): Promise<number> {
  const b = banco();
  const [f, r] = await Promise.all([
    b.formularios.where("situacao").equals("pendente").count(),
    b.relatorios.where("situacao").equals("pendente").count(),
  ]);
  return f + r;
}

/** O que espera envio, por pesquisa: o aparelho informa à coordenação ao fim de cada sincronização (plano, seção 6.4). */
export async function pendentesPorPesquisa(): Promise<{ pesquisa_id: string; formularios: number; relatorios: number }[]> {
  const b = banco();
  const [formularios, relatorios] = await Promise.all([
    b.formularios.where("situacao").equals("pendente").toArray(),
    b.relatorios.where("situacao").equals("pendente").toArray(),
  ]);
  const por = new Map<string, { pesquisa_id: string; formularios: number; relatorios: number }>();
  const linha = (id: string) => por.get(id) ?? por.set(id, { pesquisa_id: id, formularios: 0, relatorios: 0 }).get(id)!;
  for (const f of formularios) linha(f.pesquisa_id).formularios++;
  for (const r of relatorios) linha(r.pesquisa_id).relatorios++;
  return [...por.values()];
}

/** Bytes dos arquivos que ainda vão ao servidor com os itens que esperam envio. Funciona com o aplicativo bloqueado. */
export async function bytesAEnviar(): Promise<number> {
  const b = banco();
  const [f, r] = await Promise.all([
    b.formularios.where("situacao").equals("pendente").primaryKeys(),
    b.relatorios.where("situacao").equals("pendente").primaryKeys(),
  ]);
  if (!f.length && !r.length) return 0;
  const midias = await b.midias
    .where("dono")
    .anyOf([...f, ...r])
    .filter((m) => m.situacao === "local")
    .toArray();
  return midias.reduce((soma, m) => soma + m.tamanho, 0);
}
