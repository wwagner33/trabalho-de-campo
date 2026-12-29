// Regras da coleta no aparelho: período da pesquisa (premissa P9), montagem do que vai ao servidor e lotes.
// As mesmas regras são conferidas de novo pelo servidor (backend/app/coleta.py); aqui elas evitam surpresas.
import type { Respostas } from "@/lib/formulario/condicao";
import { aplicarSaltos, MIDIA, perguntas, type Formulario, type Pergunta } from "@/lib/formulario/esquema";
import type { ConteudoFormulario, ConteudoRelatorio, DadosMidia, FormularioLocal, Pacote, RelatorioLocal } from "./banco";

export const FUSO = "America/Fortaleza";

const MB = 1024 * 1024;
/** Tipos e limites de arquivo. Gêmeos de backend/app/armazenamento.py (o Storage também os confere). */
export const MIMES = {
  imagem: ["image/jpeg"],
  audio: ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/aac"],
  video: ["video/webm", "video/mp4", "video/quicktime"],
  documento: ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"],
} as const;
export const LIMITES = { imagem: 10 * MB, audio: 10 * MB, video: 20 * MB, documento: 10 * MB } as const;
const NOMES = { imagem: "A foto", audio: "O áudio", video: "O vídeo", documento: "O anexo" } as const;

export const tipoBase = (mime: string) => mime.split(";")[0].trim().toLowerCase();

/** Motivo para recusar um arquivo, ou null. */
export function problemaDoArquivo(tipo: keyof typeof MIMES, mime: string, tamanho: number): string | null {
  if (!(MIMES[tipo] as readonly string[]).includes(tipoBase(mime))) return `${NOMES[tipo]} tem um tipo de arquivo que não é aceito.`;
  if (tamanho > LIMITES[tipo]) return `${NOMES[tipo]} passa do limite de ${LIMITES[tipo] / MB} MB.`;
  return null;
}
const formatoDia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });

/** Dia (AAAA-MM-DD) no horário de Fortaleza, como o servidor conta os prazos. */
export const dia = (t: Date | string | number = new Date()) => formatoDia.format(new Date(t));

export function somarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** Motivo para não começar um formulário novo, ou null. */
export function motivoParaNaoComecar(p: Pacote, agora = new Date()): string | null {
  if (!p.formulario || !p.versao) return "O formulário desta pesquisa ainda não foi publicado.";
  const hoje = dia(agora);
  if (p.situacao !== "em_coleta" && p.situacao !== "encerrada") return "Esta pesquisa não está recebendo formulários.";
  if (hoje < p.inicio) return `A coleta começa em ${dataBr(p.inicio)}.`;
  if (hoje > p.fim || p.situacao === "encerrada") return `A coleta terminou em ${dataBr(p.fim)}.`;
  return null;
}

/** Finalizar e retificar só até o último dia da pesquisa. */
export const dentroDoPeriodo = (p: Pacote, agora = new Date()) => dia(agora) <= p.fim;

/** Enviar, até 7 dias depois do fim. */
export const dentroDoPrazoDeEnvio = (p: Pacote, agora = new Date()) => dia(agora) <= p.envio_ate;

/** Mídias citadas pelas respostas das perguntas exibidas: identificador → [variável, tipo]. */
export function midiasDasRespostas(f: Formulario, respostas: Respostas): Map<string, [string, "imagem" | "audio" | "video"]> {
  const { efetivas } = aplicarSaltos(f, respostas);
  const achadas = new Map<string, [string, "imagem" | "audio" | "video"]>();
  for (const [, , p] of perguntas(f)) {
    const v = efetivas[p.variavel];
    if (MIDIA.has(p.tipo) && typeof v === "string") achadas.set(v, [p.variavel, p.tipo as "imagem" | "audio" | "video"]);
  }
  return achadas;
}

/** Resposta como texto, para rever o formulário. */
export function textoDaResposta(p: Pergunta, v: unknown): string {
  if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return "Sem resposta";
  const rotulo = (n: unknown) => p.opcoes.find((o) => o.valor === n)?.rotulo ?? String(n);
  switch (p.tipo) {
    case "escolha_unica":
      return rotulo(v);
    case "multipla_escolha":
      return Array.isArray(v) ? v.map(rotulo).join("; ") : String(v);
    case "imagem":
      return "Foto anexada";
    case "audio":
      return "Áudio anexado";
    case "video":
      return "Vídeo anexado";
    case "data":
      return typeof v === "string" ? dataBr(v) : String(v);
    case "decimal":
      return typeof v === "number" ? v.toLocaleString("pt-BR") : String(v);
    default:
      return String(v);
  }
}

export interface MidiaConhecida {
  tamanho: number;
  dados: DadosMidia;
}

/** O formulário no formato do servidor (POST /coleta/sincronizar e cópia de segurança). */
export function montarEnvio(f: FormularioLocal, c: ConteudoFormulario, definicao: Formulario, midias: Map<string, MidiaConhecida>) {
  const citadas = new Map<string, [string, string]>();
  for (const r of c.revisoes) for (const [id, v] of midiasDasRespostas(definicao, r.respostas)) citadas.set(id, v);
  return {
    id: f.id,
    pesquisa_id: f.pesquisa_id,
    versao: c.versao,
    iniciada_em: c.iniciada_em,
    finalizada_em: c.finalizada_em ?? c.revisoes[0]?.criada_em,
    gps: c.gps,
    revisoes: c.revisoes.map((r) => ({
      id: r.id,
      base_id: r.base_id,
      respostas: r.respostas,
      comentario: r.comentario,
      municipio: r.municipio,
      localidade: r.localidade,
      motivo: r.motivo,
      criada_em: r.criada_em,
    })),
    midias: [...citadas.keys()]
      .filter((id) => midias.has(id))
      .map((id) => {
        const m = midias.get(id)!;
        return { id, variavel: m.dados.variavel, tipo: m.dados.tipo, mime: m.dados.mime, tamanho: m.tamanho, sha256: m.dados.sha256 };
      }),
  };
}

export type EnvioApi = ReturnType<typeof montarEnvio>;

export function montarRelatorio(r: RelatorioLocal, c: ConteudoRelatorio, sha256Anexo?: string) {
  return {
    id: r.id,
    pesquisa_id: r.pesquisa_id,
    titulo: c.titulo,
    texto: c.texto,
    escrito_em: r.escrito_em,
    anexo: c.anexo && sha256Anexo ? { ...c.anexo, sha256: sha256Anexo } : null,
  };
}

export type RelatorioApi = ReturnType<typeof montarRelatorio>;

/**
 * Divide em lotes pelo número de itens e pelo tamanho em JSON: a Vercel recusa pedidos acima de 4,5 MB
 * (Vercel, "Functions limitations", corpo da requisição).
 */
export function emLotes<T>(itens: T[], maxItens: number, maxBytes = 3_500_000): T[][] {
  const lotes: T[][] = [];
  let atual: T[] = [];
  let tamanho = 0;
  for (const item of itens) {
    const n = new TextEncoder().encode(JSON.stringify(item)).length;
    if (atual.length && (atual.length >= maxItens || tamanho + n > maxBytes)) {
      lotes.push(atual);
      atual = [];
      tamanho = 0;
    }
    atual.push(item);
    tamanho += n;
  }
  if (atual.length) lotes.push(atual);
  return lotes;
}

/**
 * Lembrete de cópia de segurança (D20). Recebe quando foi guardado cada formulário ainda não enviado que ficou de
 * fora da última cópia; lembra se são muitos ou se o mais antigo espera há muito tempo.
 */
export function pedeCopia(
  foraDaCopia: number[],
  ajustes: { lembrete_copia_formularios: number; lembrete_copia_horas: number },
  agora = Date.now(),
): boolean {
  if (!foraDaCopia.length) return false;
  return (
    foraDaCopia.length >= ajustes.lembrete_copia_formularios ||
    agora - Math.min(...foraDaCopia) >= ajustes.lembrete_copia_horas * 3_600_000
  );
}
