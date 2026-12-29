// Operações do construtor gráfico: funções puras que devolvem um novo formulário (o original não muda).
import type { No, Operador, Valor } from "./condicao";
import {
  COM_OPCOES,
  colunas,
  LIMITES,
  mudarTipo,
  novaPergunta,
  perguntas,
  type Formulario,
  type Opcao,
  type Pergunta,
  type Tipo,
} from "./esquema";

/** Posição de uma pergunta: índices da seção e da pergunta, a partir de 0. */
export type Posicao = { s: number; q: number };

const copiar = (f: Formulario): Formulario => ({
  ...f,
  secoes: f.secoes.map((s) => ({ ...s, perguntas: [...s.perguntas] })),
});

export const totalPerguntas = (f: Formulario) => f.secoes.reduce((n, s) => n + s.perguntas.length, 0);

/** Próximo nome livre (q01, q02…), sem colidir com variáveis nem com as colunas da múltipla escolha. */
export function proximaVariavel(f: Formulario): string {
  const lista = [...perguntas(f)].map(([, , p]) => p);
  const usados = new Set(lista.flatMap((p) => [p.variavel, ...colunas(p)]));
  let n = lista.filter((p) => p.tipo !== "nota").length + 1;
  const nome = (i: number) => `q${String(i).padStart(2, "0")}`;
  while (usados.has(nome(n))) n++;
  return nome(n);
}

/** Número de cada pergunta com resposta, como no questionário impresso (1, 2, 3…). */
export function numeracao(f: Formulario): Map<Pergunta, number> {
  const numeros = new Map<Pergunta, number>();
  for (const [, , p] of perguntas(f)) if (p.tipo !== "nota") numeros.set(p, numeros.size + 1);
  return numeros;
}

export function incluirPergunta(f: Formulario, tipo: Tipo, depoisDe?: Posicao): [Formulario, Posicao] {
  if (totalPerguntas(f) >= LIMITES.perguntas) return [f, depoisDe ?? { s: 0, q: 0 }];
  const novo = copiar(f);
  if (!novo.secoes.length) novo.secoes.push({ titulo: "", perguntas: [] });
  const s = depoisDe ? depoisDe.s : novo.secoes.length - 1;
  const q = depoisDe ? depoisDe.q + 1 : novo.secoes[s].perguntas.length;
  novo.secoes[s].perguntas.splice(q, 0, novaPergunta(tipo, proximaVariavel(f)));
  return [novo, { s, q }];
}

export function duplicarPergunta(f: Formulario, pos: Posicao): [Formulario, Posicao] {
  if (totalPerguntas(f) >= LIMITES.perguntas) return [f, pos];
  const original = f.secoes[pos.s].perguntas[pos.q];
  const copia: Pergunta = {
    ...structuredClone(original),
    variavel: original.tipo === "nota" ? "" : proximaVariavel(f),
  };
  const novo = copiar(f);
  novo.secoes[pos.s].perguntas.splice(pos.q + 1, 0, copia);
  return [novo, { s: pos.s, q: pos.q + 1 }];
}

export function removerPergunta(f: Formulario, pos: Posicao): Formulario {
  const novo = copiar(f);
  novo.secoes[pos.s].perguntas.splice(pos.q, 1);
  return novo;
}

export function alterarPergunta(f: Formulario, pos: Posicao, mudancas: Partial<Pergunta>): Formulario {
  const novo = copiar(f);
  novo.secoes[pos.s].perguntas[pos.q] = { ...novo.secoes[pos.s].perguntas[pos.q], ...mudancas };
  return novo;
}

export function trocarTipo(f: Formulario, pos: Posicao, tipo: Tipo): Formulario {
  const novo = copiar(f);
  const atual = novo.secoes[pos.s].perguntas[pos.q];
  const trocada = mudarTipo(atual, tipo);
  // Uma orientação que vira pergunta precisa de nome de variável.
  if (atual.tipo === "nota" && tipo !== "nota") trocada.variavel = proximaVariavel(f);
  novo.secoes[pos.s].perguntas[pos.q] = trocada;
  return novo;
}

/** Leva a pergunta para outra posição; "para" é contado depois de retirá-la de onde estava. */
export function moverPergunta(f: Formulario, de: Posicao, para: Posicao): Formulario {
  const novo = copiar(f);
  const [p] = novo.secoes[de.s].perguntas.splice(de.q, 1);
  const destino = novo.secoes[para.s].perguntas;
  destino.splice(Math.min(Math.max(para.q, 0), destino.length), 0, p);
  return novo;
}

/** Posição vizinha para os botões Subir e Descer; atravessa as seções. null se já está no limite. */
export function vizinha(f: Formulario, pos: Posicao, sentido: -1 | 1): Posicao | null {
  const { s, q } = pos;
  if (sentido === -1) {
    if (q > 0) return { s, q: q - 1 };
    return s > 0 ? { s: s - 1, q: f.secoes[s - 1].perguntas.length } : null;
  }
  if (q < f.secoes[s].perguntas.length - 1) return { s, q: q + 1 };
  return s < f.secoes.length - 1 ? { s: s + 1, q: 0 } : null;
}

export function incluirSecao(f: Formulario, titulo = "Nova seção"): Formulario {
  if (f.secoes.length >= LIMITES.secoes) return f;
  return { ...f, secoes: [...f.secoes, { titulo, perguntas: [] }] };
}

export function renomearSecao(f: Formulario, s: number, titulo: string): Formulario {
  const novo = copiar(f);
  novo.secoes[s] = { ...novo.secoes[s], titulo };
  return novo;
}

/** Remove a seção; as perguntas dela passam para a seção anterior (ou para a seguinte, se for a primeira). */
export function removerSecao(f: Formulario, s: number): Formulario {
  if (f.secoes.length <= 1) return f;
  const novo = copiar(f);
  const [removida] = novo.secoes.splice(s, 1);
  if (s > 0) novo.secoes[s - 1].perguntas.push(...removida.perguntas);
  else novo.secoes[0].perguntas.unshift(...removida.perguntas);
  return novo;
}

export function moverSecao(f: Formulario, s: number, sentido: -1 | 1): Formulario {
  const alvo = s + sentido;
  if (alvo < 0 || alvo >= f.secoes.length) return f;
  const novo = copiar(f);
  [novo.secoes[s], novo.secoes[alvo]] = [novo.secoes[alvo], novo.secoes[s]];
  return novo;
}

// --------------------------------------------------------------------------------------------------- opções

export function novaOpcao(opcoes: Opcao[]): Opcao {
  const maior = opcoes.reduce((m, o) => (Number.isInteger(o.valor) ? Math.max(m, o.valor) : m), 0);
  return { valor: maior + 1, rotulo: "" };
}

export function moverItem<T>(lista: T[], i: number, sentido: -1 | 1): T[] {
  const alvo = i + sentido;
  if (alvo < 0 || alvo >= lista.length) return lista;
  const nova = [...lista];
  [nova[i], nova[alvo]] = [nova[alvo], nova[i]];
  return nova;
}

// ---------------------------------------------------------------------------------- condições no modo simples

/** Uma linha do editor simples: o valor fica como texto, como foi digitado ou escolhido. */
export type LinhaCondicao = { var: string; op: Operador | "respondida"; valor: string };
export type CondicaoSimples = { conectivo: "e" | "ou"; linhas: LinhaCondicao[] };

/** Condição que cabe no editor simples (uma lista de comparações ligadas só por E ou só por OU); senão, null. */
export function paraSimples(no: No | null): CondicaoSimples | null {
  if (no === null) return { conectivo: "e", linhas: [] };
  const conectivo = "e" in no ? "e" : "ou" in no ? "ou" : null;
  const itens = conectivo === "e" && "e" in no ? no.e : conectivo === "ou" && "ou" in no ? no.ou : [no];
  const linhas: LinhaCondicao[] = [];
  for (const item of itens) {
    if ("e" in item || "ou" in item) return null;
    linhas.push({ var: item.var, op: item.op, valor: item.op === "respondida" ? "" : String(item.valor) });
  }
  return { conectivo: conectivo ?? "e", linhas };
}

/** Comparações que fazem sentido para o tipo da pergunta citada (as mesmas regras da validação). */
export function operadoresPara(p: Pergunta | undefined): (Operador | "respondida")[] {
  if (!p) return ["=", "!=", "respondida"];
  if (p.tipo === "multipla_escolha") return ["contem", "respondida"];
  if (p.tipo === "texto_curto" || p.tipo === "texto_longo") return ["=", "!=", "contem", "respondida"];
  if (p.tipo === "imagem" || p.tipo === "audio" || p.tipo === "video") return ["respondida"];
  if (p.tipo === "escolha_unica") return ["=", "!=", "respondida"];
  return ["=", "!=", ">", ">=", "<", "<=", "respondida"];
}

const NUMERICA = new Set<string>(["inteiro", "decimal", "escala", "escolha_unica", "multipla_escolha"]);

/** Monta a condição a partir das linhas; linhas incompletas são ignoradas. */
export function deSimples(c: CondicaoSimples, anteriores: Map<string, Pergunta>): No | null {
  const folhas: No[] = [];
  for (const l of c.linhas) {
    if (!l.var) continue;
    if (l.op === "respondida") {
      folhas.push({ var: l.var, op: "respondida" });
      continue;
    }
    const p = anteriores.get(l.var);
    const numerica = p ? NUMERICA.has(p.tipo) : /^-?\d+(\.\d+)?$/.test(l.valor);
    const texto = l.valor.trim();
    if (numerica && !/^-?\d+(\.\d+)?$/.test(texto)) continue;
    const valor: Valor = numerica ? Number(texto) : l.valor;
    folhas.push({ var: l.var, op: l.op, valor });
  }
  if (!folhas.length) return null;
  return folhas.length === 1 ? folhas[0] : c.conectivo === "e" ? { e: folhas } : { ou: folhas };
}

export const NOMES_OPERADORES: Record<Operador | "respondida", string> = {
  "=": "for igual a",
  "!=": "for diferente de",
  ">": "for maior que",
  ">=": "for maior ou igual a",
  "<": "for menor que",
  "<=": "for menor ou igual a",
  contem: "incluir",
  respondida: "tiver resposta",
};

export const temOpcoes = (p: Pergunta | undefined) => !!p && COM_OPCOES.has(p.tipo);

/** Igualdade estrutural, sem depender da ordem das chaves (o banco devolve o JSON com outra ordem). */
export function iguais(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => iguais(x, b[i]));
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return (
    ka.length === kb.length &&
    ka.every((k) => Object.hasOwn(b, k) && iguais((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  );
}
