// Tipos e textos da gestão de pesquisas.
export type Papel = "coordenador" | "pesquisador" | "campo";
export type Perfil = "administrador" | "pesquisador" | "campo";
export type Situacao = "rascunho" | "em_coleta" | "encerrada" | "arquivada";
export type Municipio = { codigo: number; nome: string };
export type Meta = Municipio & { meta: number };
export type Dados = { nome: string; descricao: string; inicio: string; fim: string };
export type Membro = { id: string; nome: string; email: string; situacao: string; papel: Papel };
export type Pesquisa = Dados & {
  id: string;
  situacao: Situacao;
  papel: Papel;
  editavel: boolean;
  municipios: Meta[];
  meta_total: number;
  equipe: Membro[] | null;
  chave_publica: string | null;
  formulario: { versao: number | null; tem_rascunho: boolean };
  ajustes: Ajustes;
  /** Formulários recebidos: todos (coordenação e pesquisa) ou só os próprios (equipe de campo). */
  envios: number;
};
export type Ajustes = {
  limite_pendentes: number;
  lembrete_copia_formularios: number;
  lembrete_copia_horas: number;
  cota_video_mb: number;
};

export const PAPEIS: Record<Papel, string> = {
  coordenador: "Coordenação",
  pesquisador: "Pesquisa",
  campo: "Equipe de campo",
};
export const PERFIS: Record<Perfil, string> = {
  administrador: "Administração",
  pesquisador: "Pesquisador(a)",
  campo: "Equipe de campo",
};
export const SITUACOES: Record<Situacao, string> = {
  rascunho: "Rascunho",
  em_coleta: "Em coleta",
  encerrada: "Encerrada",
  arquivada: "Arquivada",
};

export const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Municípios cujo nome contém o texto, sem diferenciar acentos; os que começam por ele vêm antes. */
export function buscarMunicipios<T extends Municipio>(lista: T[], texto: string): T[] {
  const t = semAcento(texto);
  if (!t) return lista;
  const achados = lista.filter((m) => semAcento(m.nome).includes(t));
  return achados.sort((a, b) => Number(semAcento(b.nome).startsWith(t)) - Number(semAcento(a.nome).startsWith(t)));
}

export const somarMetas = (metas: { meta: number }[]) => metas.reduce((s, m) => s + (m.meta || 0), 0);

export const metaValida = (n: number) => Number.isInteger(n) && n >= 1 && n <= 100_000;

/** "2026-12-27" → "27/12/2026", sem passar por fuso horário. */
export const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
