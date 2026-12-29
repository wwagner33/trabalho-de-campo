// Condições "Exibir somente se". Implementação gêmea de backend/app/dominio/condicao.py.
// Regras em compartilhado/README.md; as duas implementações passam pelos casos de compartilhado/casos-condicoes.json.

export const OPERADORES = ["=", "!=", ">", ">=", "<", "<=", "contem"] as const;
export type Operador = (typeof OPERADORES)[number];
export type Valor = number | string;
export type Folha = { var: string; op: Operador; valor: Valor } | { var: string; op: "respondida" };
export type No = Folha | { e: No[] } | { ou: No[] };

const PALAVRAS: Record<string, string> = { e: "e", ou: "ou", contem: "contem", contém: "contem", respondida: "respondida" };
export const RESERVADAS = new Set(["e", "ou", "contem", "respondida"]);
export const VARIAVEL = /^[a-z][a-z0-9_]*$/;
const PALAVRA = /^[A-Za-zÀ-ÖØ-öø-ÿ_][A-Za-z0-9À-ÖØ-öø-ÿ_]*/;
const NUMERO = /^-?[0-9]+(\.[0-9]+)?/;
const OPERADOR = /^(!=|>=|<=|=|>|<)/;
const DEPOIS_DO_NUMERO = /^[A-Za-z0-9_.]/;
export const MAX_DIGITOS = 15;
/** Aninhamento máximo de parênteses (o servidor recusa árvores mais profundas que isso permitiria). */
export const MAX_PARENTESES = 10;

export class ErroCondicao extends Error {
  constructor(
    mensagem: string,
    public posicao = 0,
  ) {
    super(mensagem);
  }
}

type Token = { tipo: "par" | "op" | "txt" | "num" | "pal" | "var"; valor: Valor; pos: number };

// ------------------------------------------------------------------------------------------------- leitura

function tokenizar(texto: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    const resto = texto.slice(i);
    let m: RegExpExecArray | null;
    if (" \t\r\n".includes(c)) {
      i++;
    } else if (c === "(" || c === ")") {
      tokens.push({ tipo: "par", valor: c, pos: i });
      i++;
    } else if ((m = OPERADOR.exec(resto))) {
      tokens.push({ tipo: "op", valor: m[0], pos: i });
      i += m[0].length;
    } else if (c === '"') {
      let j = i + 1;
      let partes = "";
      while (j < texto.length && texto[j] !== '"') {
        if (texto[j] === "\\" && j + 1 < texto.length) {
          partes += texto[j + 1];
          j += 2;
        } else {
          partes += texto[j];
          j++;
        }
      }
      if (j >= texto.length) throw new ErroCondicao("Texto sem as aspas de fechamento.", i);
      tokens.push({ tipo: "txt", valor: partes, pos: i });
      i = j + 1;
    } else if ((m = NUMERO.exec(resto)) && !DEPOIS_DO_NUMERO.test(resto.slice(m[0].length))) {
      if ((m[0].match(/[0-9]/g) ?? []).length > MAX_DIGITOS) throw new ErroCondicao("Número com dígitos demais.", i);
      tokens.push({ tipo: "num", valor: Number(m[0]) + 0, pos: i }); // + 0 transforma -0 em 0
      i += m[0].length;
    } else if ((m = PALAVRA.exec(resto))) {
      const palavra = m[0];
      const chave = palavra.toLowerCase();
      if (Object.hasOwn(PALAVRAS, chave)) tokens.push({ tipo: "pal", valor: PALAVRAS[chave], pos: i });
      else if (VARIAVEL.test(palavra)) tokens.push({ tipo: "var", valor: palavra, pos: i });
      else
        throw new ErroCondicao(
          `Nome de variável inválido: ${palavra}. Use letras minúsculas sem acento, números e _.`,
          i,
        );
      i += palavra.length;
    } else {
      throw new ErroCondicao(`Caractere inesperado: ${c}`, i);
    }
  }
  return tokens;
}

function juntar(tipo: "e" | "ou", itens: No[]): No {
  if (itens.length === 1) return itens[0];
  const planos: No[] = [];
  for (const item of itens) {
    if (tipo in item) planos.push(...(item as Record<string, No[]>)[tipo]);
    else planos.push(item);
  }
  return (tipo === "e" ? { e: planos } : { ou: planos }) as No;
}

/** Texto -> árvore. Lança ErroCondicao com a posição do problema. */
export function analisar(texto: string): No {
  const tokens = tokenizar(texto);
  if (!tokens.length) throw new ErroCondicao("A condição está vazia.", 0);
  let i = 0;
  let profundidade = 0;
  const olhar = () => tokens[i];
  const posicao = () => (tokens[i] ? tokens[i].pos : texto.length);
  const palavra = (nome: string) => {
    if (tokens[i]?.tipo === "pal" && tokens[i].valor === nome) {
      i++;
      return true;
    }
    return false;
  };
  const valor = (): Valor => {
    const t = olhar();
    if (!t || (t.tipo !== "num" && t.tipo !== "txt"))
      throw new ErroCondicao("Era esperado um número ou um texto entre aspas.", posicao());
    i++;
    return t.valor;
  };
  const fator = (): No => {
    const t = olhar();
    if (t?.tipo === "par" && t.valor === "(") {
      if (++profundidade > MAX_PARENTESES)
        throw new ErroCondicao(`Parênteses demais: use até ${MAX_PARENTESES} níveis.`, posicao());
      i++;
      const no = ou();
      if (!(olhar()?.tipo === "par" && olhar().valor === ")"))
        throw new ErroCondicao("Falta fechar o parêntese.", posicao());
      i++;
      profundidade--;
      return no;
    }
    if (!t || t.tipo !== "var") throw new ErroCondicao("Era esperado o nome de uma variável.", posicao());
    i++;
    const variavel = t.valor as string;
    if (palavra("respondida")) return { var: variavel, op: "respondida" };
    if (palavra("contem")) return { var: variavel, op: "contem", valor: valor() };
    const op = olhar();
    if (!op || op.tipo !== "op")
      throw new ErroCondicao("Era esperado um operador (=, !=, >, >=, <, <=, contem ou respondida).", posicao());
    i++;
    return { var: variavel, op: op.valor as Operador, valor: valor() };
  };
  const e = (): No => {
    const itens = [fator()];
    while (palavra("e")) itens.push(fator());
    return juntar("e", itens);
  };
  const ou = (): No => {
    const itens = [e()];
    while (palavra("ou")) itens.push(e());
    return juntar("ou", itens);
  };
  const no = ou();
  if (olhar()) throw new ErroCondicao("Há texto sobrando depois da condição.", posicao());
  return no;
}

// ------------------------------------------------------------------------------------------------- escrita

/** Escrita decimal sem notação científica, igual à do Python. */
export function formatarNumero(n: number): string {
  if (Number.isInteger(n)) return BigInt(n).toString();
  const s = String(n);
  const m = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  if (!m) return s;
  const [, sinal, inteira, fracao = "", exp] = m;
  const digitos = inteira + fracao;
  const ponto = inteira.length + Number(exp);
  if (ponto <= 0) return `${sinal}0.${"0".repeat(-ponto)}${digitos}`;
  if (ponto >= digitos.length) return sinal + digitos + "0".repeat(ponto - digitos.length);
  return `${sinal}${digitos.slice(0, ponto)}.${digitos.slice(ponto)}`;
}

const formatarValor = (v: Valor) =>
  typeof v === "string" ? `"${v.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"` : formatarNumero(v);

/** Árvore -> texto canônico. */
export function formatar(no: No, dentro?: "e" | "ou"): string {
  if ("e" in no) return no.e.map((i) => formatar(i, "e")).join(" e ");
  if ("ou" in no) {
    const texto = no.ou.map((i) => formatar(i, "ou")).join(" ou ");
    return dentro === "e" ? `(${texto})` : texto;
  }
  if (no.op === "respondida") return `${no.var} respondida`;
  return `${no.var} ${no.op} ${formatarValor(no.valor)}`;
}

export function folhas(no: No): Folha[] {
  if ("e" in no) return no.e.flatMap(folhas);
  if ("ou" in no) return no.ou.flatMap(folhas);
  return [no];
}

// ------------------------------------------------------------------------------------------------ avaliação

const ehNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export const respondida = (v: unknown) =>
  v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);

function igual(a: unknown, b: unknown) {
  if (ehNumero(a) && ehNumero(b)) return a === b;
  if (typeof a === "string" && typeof b === "string") return a === b;
  return false;
}

/** Ordem por código Unicode, como no Python (o JavaScript compara unidades UTF-16). */
function compararTexto(a: string, b: string) {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d) return Math.sign(d);
  }
  return Math.sign(x.length - y.length);
}

function ordem(a: unknown, b: unknown): number | null {
  if (ehNumero(a) && ehNumero(b)) return Math.sign(a - b);
  if (typeof a === "string" && typeof b === "string") return compararTexto(a, b);
  return null;
}

export type Respostas = Record<string, unknown>;

export function avaliar(no: No, respostas: Respostas): boolean {
  if ("e" in no) return no.e.every((i) => avaliar(i, respostas));
  if ("ou" in no) return no.ou.some((i) => avaliar(i, respostas));
  const v = Object.hasOwn(respostas, no.var) ? respostas[no.var] : undefined;
  if (!respondida(v)) return false;
  if (no.op === "respondida") return true;
  const c = no.valor;
  if (Array.isArray(v)) return no.op === "contem" && v.some((x) => igual(x, c));
  if (no.op === "contem") return typeof v === "string" && typeof c === "string" && v.includes(c);
  if (no.op === "=") return igual(v, c);
  if (no.op === "!=") return !igual(v, c);
  const o = ordem(v, c);
  if (o === null) return false;
  return { ">": o > 0, ">=": o >= 0, "<": o < 0, "<=": o <= 0 }[no.op];
}
