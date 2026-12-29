// Esquema do formulário: tipos, validação, saltos e dicionário. Gêmeo de backend/app/dominio/formulario.py;
// casos em compartilhado/casos-formulario.json. A forma canônica é feita pelo servidor (normalizar).
import {
  avaliar,
  folhas,
  formatar,
  formatarNumero,
  MAX_DIGITOS,
  RESERVADAS,
  respondida,
  type No,
  type Respostas,
} from "./condicao";

/** Dígitos do número escrito por extenso: acima de 15 ele não cabe nas condições nem no Markdown. */
function digitos(v: number): number {
  return (formatarNumero(v).match(/[0-9]/g) ?? []).length;
}

export const TIPOS = {
  texto_curto: "Texto curto",
  texto_longo: "Texto longo",
  inteiro: "Número inteiro",
  decimal: "Número decimal",
  escolha_unica: "Escolha única",
  multipla_escolha: "Múltipla escolha",
  escala: "Escala",
  data: "Data",
  hora: "Hora",
  imagem: "Foto",
  audio: "Áudio",
  video: "Vídeo",
  nota: "Orientação (sem resposta)",
} as const;
export type Tipo = keyof typeof TIPOS;
export type Mensuracao = "nominal" | "ordinal" | "escalar";
export type Sensivel = "hash" | "remover" | "generalizar";
export type Opcao = { valor: number; rotulo: string };
export type Pergunta = {
  variavel: string;
  enunciado: string;
  tipo: Tipo;
  ajuda: string;
  obrigatoria: boolean;
  opcoes: Opcao[];
  min: number | null;
  max: number | null;
  padrao: string | null;
  rotulo_min: string | null;
  rotulo_max: string | null;
  mensuracao: Mensuracao | null;
  sensivel: Sensivel | null;
  se: No | null;
};
export type Secao = { titulo: string; perguntas: Pergunta[] };
export type Formulario = { titulo: string; descricao: string; secoes: Secao[] };
export type Problema = {
  gravidade: "erro" | "aviso";
  codigo: string;
  secao: number | null;
  pergunta: number | null;
  mensagem: string;
};

/** Limites do formulário; o servidor recusa o que passar deles (backend/app/dominio/formulario.py). */
export const LIMITES = {
  perguntas: 500,
  secoes: 100,
  opcoes: 300,
  tamanhos: {
    titulo: 200,
    descricao: 4000,
    secao: 200,
    variavel: 64,
    enunciado: 1000,
    ajuda: 4000,
    rotulo: 300,
    padrao: 300,
  },
} as const;

export const COM_OPCOES = new Set<string>(["escolha_unica", "multipla_escolha"]);
export const MIDIA = new Set<string>(["imagem", "audio", "video"]);
const TEXTO = new Set<string>(["texto_curto", "texto_longo"]);
const NUMERICOS = new Set<string>(["inteiro", "decimal", "escala", "escolha_unica"]);
export const COM_LIMITES = new Set<string>(["inteiro", "decimal", "escala", "texto_curto", "texto_longo"]);
const LIMITE_INTEIRO = new Set<string>(["inteiro", "escala", "texto_curto", "texto_longo"]);
export const MENSURACAO: Partial<Record<Tipo, [Mensuracao, Mensuracao[]]>> = {
  escolha_unica: ["nominal", ["nominal", "ordinal"]],
  multipla_escolha: ["nominal", ["nominal"]],
  escala: ["ordinal", ["ordinal", "escalar"]],
  inteiro: ["escalar", ["escalar"]],
  decimal: ["escalar", ["escalar"]],
  data: ["escalar", ["escalar"]],
  hora: ["escalar", ["escalar"]],
};
export const SENSIVEL: Record<Sensivel, string> = {
  hash: "Pseudonimizar (hash)",
  remover: "Remover na exportação",
  generalizar: "Generalizar (faixas)",
};
const GENERALIZAVEIS = new Set<string>(["inteiro", "decimal", "data"]);
const NOME_VARIAVEL = /^[a-z][a-z0-9_]{0,31}$/;

export const padraoMensuracao = (tipo: string): Mensuracao | null => MENSURACAO[tipo as Tipo]?.[0] ?? null;

/** Tratamentos de dado sensível aceitos para o tipo. */
export function sensiveisDoTipo(tipo: Tipo): Sensivel[] {
  if (tipo === "nota") return [];
  if (MIDIA.has(tipo)) return ["remover"];
  return GENERALIZAVEIS.has(tipo) ? ["hash", "remover", "generalizar"] : ["hash", "remover"];
}

export function novaPergunta(tipo: Tipo = "texto_curto", variavel = ""): Pergunta {
  return {
    variavel: tipo === "nota" ? "" : variavel,
    enunciado: "",
    tipo,
    ajuda: "",
    obrigatoria: false,
    opcoes: COM_OPCOES.has(tipo)
      ? [
          { valor: 1, rotulo: "Sim" },
          { valor: 2, rotulo: "Não" },
        ]
      : [],
    min: tipo === "escala" ? 1 : null,
    max: tipo === "escala" ? 5 : null,
    padrao: null,
    rotulo_min: null,
    rotulo_max: null,
    mensuracao: padraoMensuracao(tipo),
    sensivel: null,
    se: null,
  };
}

/** Troca o tipo mantendo o que continua fazendo sentido. */
export function mudarTipo(p: Pergunta, tipo: Tipo): Pergunta {
  const nova = novaPergunta(tipo, p.variavel);
  return {
    ...nova,
    enunciado: p.enunciado,
    ajuda: p.ajuda,
    obrigatoria: tipo !== "nota" && p.obrigatoria,
    opcoes: COM_OPCOES.has(tipo) && p.opcoes.length ? p.opcoes : nova.opcoes,
    se: p.se,
    sensivel: p.sensivel && sensiveisDoTipo(tipo).includes(p.sensivel) ? p.sensivel : null,
    mensuracao: MENSURACAO[tipo]?.[1].includes(p.mensuracao as Mensuracao) ? p.mensuracao : nova.mensuracao,
  };
}

export function* perguntas(f: Formulario): Generator<[number, number, Pergunta]> {
  for (let s = 0; s < f.secoes.length; s++)
    for (let q = 0; q < f.secoes[s].perguntas.length; q++) yield [s + 1, q + 1, f.secoes[s].perguntas[q]];
}

const ehNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const ehInteiro = (x: unknown): x is number => ehNumero(x) && Number.isInteger(x);

export function colunas(p: Pergunta): string[] {
  if (p.tipo === "nota" || !p.variavel) return [];
  if (p.tipo === "multipla_escolha")
    return p.opcoes.filter((o) => ehInteiro(o.valor)).map((o) => `${p.variavel}_${o.valor}`);
  return [p.variavel];
}

/** Variáveis exibidas e as que recebem "Não se aplica" (regras em compartilhado/README.md). */
export function aplicarSaltos(f: Formulario, respostas: Respostas) {
  const efetivas: Respostas = {};
  const visiveis: string[] = [];
  const naoSeAplica: string[] = [];
  const exibidas = new Set<Pergunta>();
  for (const [, , p] of perguntas(f)) {
    const exibida = p.se === null || avaliar(p.se, efetivas);
    if (exibida) exibidas.add(p);
    if (p.tipo === "nota" || !p.variavel) continue;
    if (exibida) {
      visiveis.push(p.variavel);
      if (Object.hasOwn(respostas, p.variavel)) efetivas[p.variavel] = respostas[p.variavel];
    } else naoSeAplica.push(p.variavel);
  }
  return { visiveis, naoSeAplica, exibidas, efetivas };
}

// ------------------------------------------------------------------------------------------------ validação

function regexValida(padrao: string) {
  try {
    new RegExp(padrao, "u");
    return true;
  } catch {
    return false;
  }
}

export function validar(f: Formulario): Problema[] {
  const problemas: Problema[] = [];
  const vistos = new Set<string>();
  const add = (gravidade: Problema["gravidade"], codigo: string, mensagem: string, s: number | null = null, q: number | null = null) => {
    const chave = `${codigo}|${s}|${q}`;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    problemas.push({ gravidade, codigo, secao: s, pergunta: q, mensagem });
  };

  if (!f.titulo.trim()) add("aviso", "titulo_vazio", "O formulário está sem título.");
  const todas = new Set<string>();
  for (const [, , p] of perguntas(f)) if (p.variavel) todas.add(p.variavel);
  const nomes = new Set<string>();
  const anteriores = new Map<string, Pergunta>();
  let comVariavel = 0;

  for (const [s, q, p] of perguntas(f)) {
    const tipo = p.tipo;
    if (!Object.hasOwn(TIPOS, tipo)) {
      add("erro", "tipo_invalido", `Tipo de pergunta desconhecido: ${tipo}.`, s, q);
      continue;
    }
    if (!p.enunciado.trim()) add("erro", "enunciado_vazio", "Escreva o enunciado da pergunta.", s, q);
    const variavel = p.variavel;
    let valida = false;
    if (tipo !== "nota") {
      if (!variavel) add("erro", "variavel_vazia", "Dê um nome à variável.", s, q);
      else if (!NOME_VARIAVEL.test(variavel))
        add(
          "erro",
          "variavel_invalida",
          `Nome de variável inválido: ${variavel}. Use até 32 letras minúsculas sem acento, números e _, começando por letra.`,
          s,
          q,
        );
      else if (RESERVADAS.has(variavel))
        add("erro", "variavel_reservada", `${variavel} é uma palavra reservada das condições.`, s, q);
      else {
        valida = true;
        const geradas = [variavel, ...colunas(p)];
        const repetida = geradas.find((c) => nomes.has(c));
        if (repetida) add("erro", "variavel_repetida", `Variável repetida: ${repetida}.`, s, q);
        geradas.forEach((c) => nomes.add(c));
      }
    }

    if (COM_OPCOES.has(tipo)) {
      const valores = p.opcoes.map((o) => o.valor);
      if (p.opcoes.length < 2) add("erro", "sem_opcoes", "Inclua pelo menos duas opções.", s, q);
      if (valores.some((v) => !(ehInteiro(v) && v >= 0 && v <= 9999)))
        add("erro", "opcao_valor_invalido", "O valor de cada opção deve ser um número inteiro de 0 a 9999.", s, q);
      if (p.opcoes.some((o) => !o.rotulo.trim())) add("erro", "opcao_sem_rotulo", "Toda opção precisa de um rótulo.", s, q);
      const numericos = valores.filter(ehNumero);
      if (new Set(numericos).size < numericos.length) add("erro", "opcao_repetida", "Há opções com o mesmo valor.", s, q);
    }

    if (COM_LIMITES.has(tipo)) {
      const limites = [p.min, p.max];
      const invalido = limites.some(
        (v) =>
          v !== null &&
          (!ehNumero(v) ||
            digitos(v) > MAX_DIGITOS ||
            (LIMITE_INTEIRO.has(tipo) && !ehInteiro(v)) ||
            (TEXTO.has(tipo) && v < 0)),
      );
      if (invalido) add("erro", "limite_invalido", "Mínimo e máximo devem ser números de até 15 dígitos (inteiros, exceto em decimal).", s, q);
      else if (tipo === "escala") {
        if (p.min === null || p.max === null || !(p.max - p.min >= 1 && p.max - p.min <= 10))
          add("erro", "escala_invalida", "A escala precisa de mínimo e máximo, com 2 a 11 pontos.", s, q);
      } else if (p.min !== null && p.max !== null && p.min > p.max)
        add("erro", "limites_invertidos", "O mínimo é maior que o máximo.", s, q);
    }

    if (p.padrao !== null && !regexValida(p.padrao))
      add("erro", "padrao_invalido", "O formato (expressão regular) não é válido.", s, q);

    const aceitas: (Mensuracao | null)[] = MENSURACAO[tipo]?.[1] ?? [null];
    if (!aceitas.includes(p.mensuracao)) add("erro", "mensuracao_invalida", "Nível de mensuração incompatível com o tipo.", s, q);

    const sensivel = p.sensivel as string | null;
    if (
      sensivel !== null &&
      (!Object.hasOwn(SENSIVEL, sensivel) ||
        tipo === "nota" ||
        (MIDIA.has(tipo) && sensivel !== "remover") ||
        (sensivel === "generalizar" && !GENERALIZAVEIS.has(tipo)))
    )
      add("erro", "sensivel_invalido", "Tratamento de dado sensível incompatível com o tipo.", s, q);

    if (p.se !== null) validarCondicao(p.se, anteriores, todas, add, s, q);

    if (tipo !== "nota") {
      comVariavel++;
      if (valida && !anteriores.has(variavel)) anteriores.set(variavel, p);
    }
  }
  if (!comVariavel) add("erro", "sem_perguntas", "O formulário ainda não tem perguntas.");
  return problemas;
}

function validarCondicao(
  no: No,
  anteriores: Map<string, Pergunta>,
  todas: Set<string>,
  add: (g: Problema["gravidade"], c: string, m: string, s: number, q: number) => void,
  s: number,
  q: number,
) {
  for (const folha of folhas(no)) {
    const ref = anteriores.get(folha.var);
    if (!ref) {
      if (todas.has(folha.var))
        add("erro", "condicao_variavel_posterior", `A condição só pode citar perguntas anteriores (${folha.var}).`, s, q);
      else add("erro", "condicao_variavel_inexistente", `A condição cita uma variável que não existe: ${folha.var}.`, s, q);
      continue;
    }
    if (folha.op === "respondida") continue;
    const tipo = ref.tipo;
    const permitido =
      tipo === "multipla_escolha" ? folha.op === "contem" : TEXTO.has(tipo) ? true : folha.op !== "contem" && !MIDIA.has(tipo);
    if (!permitido) {
      add("erro", "condicao_operador_invalido", `Operador ${folha.op} não serve para a pergunta ${folha.var}.`, s, q);
      continue;
    }
    const numerico = NUMERICOS.has(tipo) || tipo === "multipla_escolha";
    if (numerico !== ehNumero(folha.valor))
      add("erro", "condicao_tipo_valor", `O valor comparado com ${folha.var} deve ser ${numerico ? "um número" : "um texto"}.`, s, q);
    else if (COM_OPCOES.has(tipo) && !ref.opcoes.some((o) => o.valor === folha.valor))
      add("aviso", "condicao_opcao_inexistente", `${folha.var} não tem opção com o valor ${folha.valor}.`, s, q);
  }
}

// --------------------------------------------------------------------------------------------- dicionário

export type LinhaDicionario = {
  variavel: string;
  origem: string;
  enunciado: string;
  tipo: Tipo;
  mensuracao: Mensuracao | null;
  obrigatoria: boolean;
  condicao: string;
  sensivel: string;
  valores: string;
};

/** Colunas da versão anterior que somem na nova (renomear também conta): o construtor avisa (seção 6.2.6). */
export function variaveisRemovidas(antiga: Formulario, nova: Formulario): string[] {
  const novas = new Set([...perguntas(nova)].flatMap(([, , p]) => colunas(p)));
  return [...perguntas(antiga)].flatMap(([, , p]) => colunas(p)).filter((c) => !novas.has(c));
}

export function dicionario(f: Formulario): LinhaDicionario[] {
  const linhas: LinhaDicionario[] = [];
  for (const [, , p] of perguntas(f)) {
    if (p.tipo === "nota" || !p.variavel) continue;
    const base = {
      enunciado: p.enunciado,
      tipo: p.tipo,
      mensuracao: p.mensuracao,
      obrigatoria: p.obrigatoria,
      condicao: p.se ? formatar(p.se) : "",
      sensivel: p.sensivel ?? "",
    };
    if (p.tipo === "multipla_escolha") {
      const cols = colunas(p);
      p.opcoes.forEach((o, i) => {
        if (i < cols.length) linhas.push({ ...base, variavel: cols[i], origem: p.variavel, valores: `1 = ${o.rotulo}; 0 = não` });
      });
    } else
      linhas.push({
        ...base,
        variavel: p.variavel,
        origem: p.variavel,
        valores: p.opcoes.map((o) => `${o.valor} = ${o.rotulo}`).join("; "),
      });
  }
  return linhas;
}

// ------------------------------------------------------------------------------------- conferência das respostas

/** Teto de caracteres de uma resposta de texto, mesmo sem máximo na pergunta. */
export const LIMITE_TEXTO = { texto_curto: 1000, texto_longo: 20000 } as const;
const NOME_MIDIA = { imagem: "a foto", audio: "o áudio", video: "o vídeo" } as const;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DESCONHECIDA = "Esta pergunta não existe nesta versão do formulário.";

export function dataValida(v: unknown): boolean {
  const m = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (ano < 1 || mes < 1 || mes > 12 || dia < 1) return false;
  const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  return dia <= [31, bissexto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
}

/** Mensagem de erro de uma resposta exibida, ou null. Gêmea de backend/app/dominio/respostas.py. */
export function conferirResposta(p: Pergunta, v: unknown): string | null {
  if (!respondida(v)) return p.obrigatoria ? "Resposta obrigatória." : null;
  switch (p.tipo) {
    case "inteiro":
    case "decimal":
    case "escala": {
      if (!ehNumero(v)) return "Digite um número.";
      if (p.tipo !== "decimal" && !Number.isInteger(v)) return "Digite um número inteiro.";
      const min = p.min ?? (p.tipo === "escala" ? 1 : null);
      const max = p.max ?? (p.tipo === "escala" ? 5 : null);
      if (min !== null && v < min) return `O menor valor aceito é ${formatarNumero(min)}.`;
      if (max !== null && v > max) return `O maior valor aceito é ${formatarNumero(max)}.`;
      return null;
    }
    case "texto_curto":
    case "texto_longo": {
      if (typeof v !== "string") return "Escreva um texto.";
      const n = Array.from(v).length;
      const teto = Math.min(p.max ?? Infinity, LIMITE_TEXTO[p.tipo]);
      if (p.min !== null && n < p.min) return `Escreva pelo menos ${formatarNumero(p.min)} caracteres.`;
      if (n > teto) return `Escreva no máximo ${formatarNumero(teto)} caracteres.`;
      if (p.padrao && regexValida(p.padrao) && !new RegExp(`^(?:${p.padrao})$`, "u").test(v))
        return "A resposta não está no formato pedido.";
      return null;
    }
    case "escolha_unica":
      return ehNumero(v) && p.opcoes.some((o) => o.valor === v) ? null : "Escolha uma das opções.";
    case "multipla_escolha":
      return Array.isArray(v) &&
        v.every((x) => ehNumero(x) && p.opcoes.some((o) => o.valor === x)) &&
        new Set(v).size === v.length
        ? null
        : "Escolha entre as opções.";
    case "data":
      return dataValida(v) ? null : "Informe uma data válida.";
    case "hora":
      return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? null : "Informe uma hora válida.";
    case "imagem":
    case "audio":
    case "video":
      return typeof v === "string" && UUID.test(v) ? null : `Anexe ${NOME_MIDIA[p.tipo]} de novo.`;
    default:
      return null;
  }
}

/** Erros por variável: perguntas inexistentes e respostas inválidas das perguntas exibidas. */
export function conferirRespostas(f: Formulario, respostas: Respostas): Record<string, string> {
  const conhecidas = new Set([...perguntas(f)].map(([, , p]) => p.variavel).filter(Boolean));
  const erros: Record<string, string> = {};
  for (const k of Object.keys(respostas)) if (!conhecidas.has(k)) erros[k] = DESCONHECIDA;
  const { exibidas } = aplicarSaltos(f, respostas);
  for (const [, , p] of perguntas(f)) {
    if (p.tipo === "nota" || !p.variavel || !exibidas.has(p)) continue;
    const erro = conferirResposta(p, respostas[p.variavel]);
    if (erro) erros[p.variavel] = erro;
  }
  return erros;
}
