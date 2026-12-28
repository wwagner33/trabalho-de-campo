// Monitoramento da coleta (plano, seção 6.4): tipos da API e regras puras do painel, testadas sem navegador.
//
// Cores (ADR 0009): o mapa usa uma escala ordinal de um só tom (azul, passos 250 a 650 da paleta de referência
// de visualização), validada para o fundo branco dos cartões: luminosidade monótona, passos visíveis e o tom mais
// claro com contraste de 2,06:1. As colunas usam o azul 450 (4,13:1). Sinal de qualidade usa a cor de estado
// "sério", sempre com o símbolo ⚠ e o nome do sinal, nunca só a cor.

export interface Progresso {
  recebidos: number;
  meta: number;
  percentual: number;
}

export interface MunicipioDoPainel extends Progresso {
  codigo: number;
  nome: string;
}

export interface Coletor {
  id: string;
  nome: string;
  papel: string;
  enviados: number;
  ultima_sincronizacao: string | null;
  pendentes: number;
  pendentes_em: string | null;
}

export interface Dia {
  dia: string;
  formularios: number;
  acumulado: number;
}

export interface SinalDoPainel {
  chave: string;
  rotulo: string;
  formularios: number;
}

export interface Painel {
  pesquisa: { id: string; nome: string; papel: string; todos: boolean };
  atualizado_em: string;
  municipio: number | null;
  geral: Progresso;
  municipios: MunicipioDoPainel[];
  coletores: Coletor[];
  evolucao: Dia[];
  sinais: SinalDoPainel[];
}

export interface PropriedadesDoPonto {
  coletor: string;
  quando: string;
  municipio: string;
  situacao: "Recebido" | "Retificado";
  precisao_m: number | null;
  sinais: string[];
}

export interface Ponto {
  type: "Feature";
  id: string;
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: PropriedadesDoPonto;
}

export interface Pontos {
  type: "FeatureCollection";
  features: Ponto[];
}

// ---------------------------------------------------------------------------------------------- cores

/** Classes do mapa pelo percentual da meta; "nenhum envio" fica sem preenchimento, só com o contorno. */
export const CLASSES = [
  { ate: 25, cor: "#84b9f3", rotulo: "Até 24%" },
  { ate: 50, cor: "#519ced", rotulo: "25% a 49%" },
  { ate: 75, cor: "#257de0", rotulo: "50% a 74%" },
  { ate: 100, cor: "#1b64be", rotulo: "75% a 99%" },
  { ate: Infinity, cor: "#0f4a96", rotulo: "100% ou mais" },
] as const;

export const COR = {
  coluna: "#257de0",
  trilha: "#cce3fd", // passo 100 do mesmo azul: a parte da meta que falta
  ponto: "#191919",
  sinal: "#f18a59",
  contorno: "#666666",
  grade: "#e7e7e7",
  eixo: "#c2c2c2",
  textoSecundario: "#666666",
} as const;

/** Índice da classe em CLASSES, ou null quando o município ainda não recebeu nenhum formulário. */
export function classeDoPercentual(recebidos: number, percentual: number): number | null {
  if (recebidos <= 0) return null;
  return CLASSES.findIndex((c) => percentual < c.ate);
}

// --------------------------------------------------------------------------------------------- números

const inteiro = new Intl.NumberFormat("pt-BR");
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export const numero = (n: number) => inteiro.format(n);
export const percentual = (p: number) => `${decimal.format(p)}%`;

/** "1 formulário", "2 formulários". */
export const formularios = (n: number) => `${numero(n)} ${n === 1 ? "formulário" : "formulários"}`;

/** Marcas do eixo vertical em números redondos (1, 2 ou 5 vezes uma potência de 10), de 0 até cobrir o máximo. */
export function marcasDoEixo(maximo: number, alvo = 4): number[] {
  if (maximo <= 0) return [0, 1];
  const bruto = maximo / alvo;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 5, 10].map((m) => m * potencia).find((p) => p >= bruto)!;
  const passoInteiro = Math.max(1, Math.round(passo));
  const marcas = [];
  for (let v = 0; v < maximo + passoInteiro; v += passoInteiro) marcas.push(v);
  return marcas;
}

const FUSO = "America/Fortaleza";

/** "27/12" para o eixo; o dia vem da API em AAAA-MM-DD, já no fuso de Fortaleza. */
export const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const diaLongo = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export const quando = (t: string) =>
  new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: FUSO });

export const hora = (t: string) => new Date(t).toLocaleTimeString("pt-BR", { timeZone: FUSO });
