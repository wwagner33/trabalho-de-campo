// Análise (plano, seção 6.5): tipos da API, regras puras da tela (testadas sem navegador) e a sessão de análise.
//
// Os números são formatados como no relatório em PDF (backend/app/analise/relatorio.py, função formatar): vírgula
// decimal, valor-p abaixo de 0,001 escrito "< 0,001" e percentuais com uma casa. Os dois lados leem os mesmos casos
// (compartilhado/casos-numeros.json).
//
// A sessão (resultados, gráficos e o que vai para o relatório) fica no sessionStorage da aba: some ao fechá-la e
// nunca vai para o servidor, que refaz os cálculos a partir dos pedidos quando gera o relatório (D52).

export type Papel = "escalar" | "ordinal" | "nominal" | "opcao" | "outro";
export type Formato = "texto" | "inteiro" | "decimal" | "percentual" | "p";

export interface Opcao {
  valor: number | string;
  rotulo: string;
}

export interface Variavel {
  nome: string;
  origem: string;
  enunciado: string;
  tipo: string;
  mensuracao: string | null;
  papel: Papel;
  sensivel: string;
  tratamento: string;
  opcoes: Opcao[];
}

export interface TecnicaDoCatalogo {
  chave: string;
  nome: string;
  descricao: string;
  papeis: Papel[];
  minimo: number;
  maximo: number;
  grupo: Papel[];
  dois_grupos: boolean | null;
  metodos: string[];
}

export interface Ausentes {
  nsa_numero: number;
  sr_numero: number;
  nsa_texto: string;
  sr_texto: string;
}

export interface Preparo {
  pesquisa: { id: string; nome: string; papel: string };
  formularios: number;
  versoes: number[];
  variaveis: Variavel[];
  coletores: { id: string; nome: string }[];
  municipios: { codigo: number; nome: string }[];
  tecnicas: TecnicaDoCatalogo[];
  graficos: TipoGrafico[];
  ausentes: Ausentes;
  pode_identificada: boolean;
}

export interface Filtros {
  municipio?: number;
  coletor?: string;
  inicio?: string;
  fim?: string;
  variavel?: string;
  valor?: number | string;
}

export interface Tabela {
  titulo: string | null;
  colunas: string[];
  formatos: Formato[];
  linhas: (string | number | null)[][];
  nota?: string | null;
}

export interface Teste {
  nome: string;
  simbolo: string;
  estatistica: number | null;
  gl: number | number[] | null;
  p: number | null;
  efeito: { nome: string; valor: number | null } | null;
}

export interface Resultado {
  tecnica: string;
  nome: string;
  titulo: string;
  metodo: string;
  n: number;
  ausentes: { nome: string; nsa: number; sr: number }[];
  estatisticas: { nome: string; valor: number | string | null; formato: Formato }[];
  tabelas: Tabela[];
  teste: Teste | null;
  avisos: string[];
  filtros: string[];
  formularios: number;
}

export interface PedidoAnalise {
  tecnica: string;
  variaveis: string[];
  grupo?: string;
  grupos?: number[];
  metodo?: "pearson" | "spearman" | "kendall";
}

export type TipoGrafico = "barras" | "setores" | "histograma" | "caixa" | "dispersao" | "linha" | "likert";

export interface PedidoGrafico {
  tipo: TipoGrafico;
  variaveis: string[];
  grupo?: string;
}

export interface GraficoPronto {
  titulo: string;
  descricao: string;
  tabela: Tabela;
  svg: string;
  filtros: string[];
  formularios: number;
}

export type Item =
  | { id: string; tipo: "analise"; filtros: Filtros; pedido: PedidoAnalise; resultado: Resultado; incluir: boolean }
  | { id: string; tipo: "grafico"; filtros: Filtros; pedido: PedidoGrafico; grafico: GraficoPronto; incluir: boolean };

/** O que cada gráfico pede, em linguagem simples (seção 6.5.3). */
export const GRAFICOS: Record<
  TipoGrafico,
  { nome: string; papeis: Papel[]; minimo: number; maximo: number; grupo: boolean; so_escala?: boolean }
> = {
  barras: { nome: "Gráfico de barras", papeis: ["nominal", "ordinal", "opcao", "escalar"], minimo: 1, maximo: 1, grupo: false },
  setores: { nome: "Gráfico de setores (pizza)", papeis: ["nominal", "ordinal", "opcao"], minimo: 1, maximo: 1, grupo: false },
  histograma: { nome: "Histograma", papeis: ["escalar"], minimo: 1, maximo: 1, grupo: false },
  caixa: { nome: "Diagrama de caixa", papeis: ["escalar", "ordinal"], minimo: 1, maximo: 1, grupo: true },
  dispersao: { nome: "Dispersão (dois números)", papeis: ["escalar", "ordinal"], minimo: 2, maximo: 2, grupo: false },
  linha: { nome: "Formulários por dia", papeis: [], minimo: 0, maximo: 0, grupo: false },
  likert: { nome: "Itens de escala (barras empilhadas)", papeis: ["ordinal", "escalar"], minimo: 1, maximo: 20, grupo: false, so_escala: true },
};

export const METODOS = { pearson: "Pearson", spearman: "Spearman", kendall: "Kendall" } as const;

export const MAX_ITENS_RELATORIO = 30;

// ---------------------------------------------------------------------------------------------- formatação

const virgula = (texto: string) => texto.replace(".", ",");

/** Mesmas regras de relatorio.formatar no servidor. */
export function formatar(valor: number | string | null | undefined, formato: Formato): string {
  if (valor === null || valor === undefined || (typeof valor === "number" && !Number.isFinite(valor))) return "—";
  if (formato === "texto" || typeof valor === "string") return String(valor);
  if (formato === "inteiro") return String(Math.round(valor));
  if (formato === "percentual") return `${virgula(valor.toFixed(1))}%`;
  if (formato === "p") return valor < 0.001 ? "< 0,001" : virgula(valor.toFixed(3));
  if (Number.isInteger(valor) && Math.abs(valor) < 1e16) return String(valor);
  if (Math.abs(valor) < 1e16) return virgula(valor.toFixed(4));
  return virgula(valor.toExponential(5));
}

/** "t de Welch: t(57,3) = 2,1000; p = 0,040; d de Cohen = 0,5400". */
export function textoDoTeste(t: Teste): string {
  const gl = Array.isArray(t.gl)
    ? `(${t.gl.map((g) => formatar(g, "decimal")).join(", ")})`
    : t.gl === null
      ? ""
      : `(${formatar(t.gl, "decimal")})`;
  const partes = [`${t.nome}: ${t.simbolo}${gl} = ${formatar(t.estatistica, "decimal")}`];
  if (t.p !== null) {
    const p = formatar(t.p, "p");
    partes.push(p.startsWith("<") ? `p ${p}` : `p = ${p}`);
  }
  if (t.efeito) partes.push(`${t.efeito.nome} = ${formatar(t.efeito.valor, "decimal")}`);
  return partes.join("; ");
}

/** "12 não se aplica e 3 sem resposta" por variável, só onde houver. */
export function textoAusentes(ausentes: Resultado["ausentes"]): string {
  return ausentes
    .filter((a) => a.nsa || a.sr)
    .map((a) => `${a.nome}: ${a.nsa} não se aplica e ${a.sr} sem resposta`)
    .join("; ");
}

// --------------------------------------------------------------------------------------------- escolhas

/** Variáveis que a técnica ou o gráfico aceita. */
export function aceitas(variaveis: Variavel[], papeis: Papel[], soEscala = false): Variavel[] {
  return variaveis.filter((v) => papeis.includes(v.papel) && (!soEscala || v.tipo === "escala"));
}

/** Variáveis que separam grupos: categóricas com opções conhecidas. */
export function separamGrupos(variaveis: Variavel[], papeis: Papel[]): Variavel[] {
  return variaveis.filter((v) => papeis.includes(v.papel) && v.opcoes.length >= 2);
}

/** Valores de grupo para os testes de dois grupos: os dois primeiros, se a variável tiver mais de dois. */
export function gruposIniciais(v: Variavel | undefined, dois: boolean | null): number[] {
  if (!v) return [];
  const valores = v.opcoes.map((o) => Number(o.valor)).filter(Number.isFinite);
  return dois ? valores.slice(0, 2) : valores;
}

/** Filtros sem campos vazios, como a API espera. */
export function limparFiltros(f: Filtros): Filtros {
  const limpo: Filtros = {};
  for (const [chave, valor] of Object.entries(f) as [keyof Filtros, Filtros[keyof Filtros]][]) {
    if (valor !== undefined && valor !== "" && !(typeof valor === "number" && Number.isNaN(valor))) {
      (limpo as Record<string, unknown>)[chave] = valor;
    }
  }
  if (limpo.variavel === undefined || limpo.valor === undefined) {
    delete limpo.variavel;
    delete limpo.valor;
  }
  return limpo;
}

/** Corpo do pedido de relatório: os itens marcados, cada um com os próprios filtros. */
export function pedidoDeRelatorio(itens: Item[]) {
  return {
    itens: itens
      .filter((i) => i.incluir)
      .slice(0, MAX_ITENS_RELATORIO)
      .map((i) => (i.tipo === "analise" ? { filtros: i.filtros, analise: i.pedido } : { filtros: i.filtros, grafico: i.pedido })),
  };
}

// ------------------------------------------------------------------------------------------------ sessão

const chaveSessao = (pesquisa: string) => `tdc-analise-${pesquisa}`;

export function lerSessao(pesquisa: string, armazenamento: Pick<Storage, "getItem"> = sessionStorage): Item[] {
  try {
    const itens = JSON.parse(armazenamento.getItem(chaveSessao(pesquisa)) ?? "[]");
    return Array.isArray(itens) ? itens : [];
  } catch {
    return [];
  }
}

/** Guarda a sessão; se o espaço da aba acabar, avisa (devolve false) e a tela continua com o que tem na memória. */
export function guardarSessao(pesquisa: string, itens: Item[], armazenamento: Pick<Storage, "setItem"> = sessionStorage): boolean {
  try {
    armazenamento.setItem(chaveSessao(pesquisa), JSON.stringify(itens));
    return true;
  } catch {
    return false;
  }
}
