import { describe, expect, it } from "vitest";
import {
  deSimples,
  duplicarPergunta,
  iguais,
  incluirPergunta,
  moverPergunta,
  numeracao,
  operadoresPara,
  paraSimples,
  proximaVariavel,
  removerSecao,
  trocarTipo,
  vizinha,
} from "@/lib/formulario/construtor";
import { novaPergunta, type Formulario, type Pergunta } from "@/lib/formulario/esquema";

const p = (variavel: string, extra: Partial<Pergunta> = {}): Pergunta => ({
  ...novaPergunta(extra.tipo ?? "texto_curto", variavel),
  enunciado: variavel,
  ...extra,
});

const base = (): Formulario => ({
  titulo: "T",
  descricao: "",
  secoes: [
    { titulo: "A", perguntas: [p("q01"), p("q02", { tipo: "escolha_unica", opcoes: novaPergunta("escolha_unica").opcoes })] },
    { titulo: "B", perguntas: [p("", { tipo: "nota", variavel: "" }), p("q04")] },
  ],
});

const nomes = (f: Formulario) => f.secoes.map((s) => s.perguntas.map((x) => x.variavel || "nota"));

describe("construtor", () => {
  it("gera o próximo nome livre, sem repetir colunas da múltipla escolha", () => {
    expect(proximaVariavel(base())).toBe("q05");
    expect(proximaVariavel({ ...base(), secoes: [{ titulo: "", perguntas: [p("q01")] }] })).toBe("q02");
    const multipla = { ...base(), secoes: [{ titulo: "", perguntas: [p("q01", { tipo: "multipla_escolha", opcoes: [{ valor: 1, rotulo: "a" }] }), p("q01_1x")] }] };
    expect(proximaVariavel(multipla)).toBe("q03");
  });

  it("inclui depois da selecionada ou no fim, sem alterar o original", () => {
    const f = base();
    const [g, pos] = incluirPergunta(f, "inteiro", { s: 0, q: 0 });
    expect(pos).toEqual({ s: 0, q: 1 });
    expect(nomes(g)).toEqual([["q01", "q05", "q02"], ["nota", "q04"]]);
    expect(nomes(f)).toEqual([["q01", "q02"], ["nota", "q04"]]);
    const [h, fim] = incluirPergunta(f, "nota");
    expect(fim).toEqual({ s: 1, q: 2 });
    expect(h.secoes[1].perguntas[2].variavel).toBe("");
  });

  it("duplica com nome novo e cópia independente das opções", () => {
    const f = base();
    const [g, pos] = duplicarPergunta(f, { s: 0, q: 1 });
    const copia = g.secoes[pos.s].perguntas[pos.q];
    expect(copia.variavel).toBe("q05");
    copia.opcoes[0].rotulo = "mudou";
    expect(f.secoes[0].perguntas[1].opcoes[0].rotulo).toBe("Sim");
  });

  it("move entre seções e calcula vizinhas nas bordas", () => {
    const f = base();
    expect(vizinha(f, { s: 0, q: 0 }, -1)).toBeNull();
    expect(vizinha(f, { s: 0, q: 1 }, 1)).toEqual({ s: 1, q: 0 });
    expect(vizinha(f, { s: 1, q: 0 }, -1)).toEqual({ s: 0, q: 2 });
    expect(vizinha(f, { s: 1, q: 1 }, 1)).toBeNull();
    expect(nomes(moverPergunta(f, { s: 0, q: 0 }, { s: 1, q: 1 }))).toEqual([["q02"], ["nota", "q01", "q04"]]);
  });

  it("remover seção leva as perguntas para a vizinha; a última seção fica", () => {
    expect(nomes(removerSecao(base(), 1))).toEqual([["q01", "q02", "nota", "q04"]]);
    expect(nomes(removerSecao(base(), 0))).toEqual([["q01", "q02", "nota", "q04"]]);
    const uma = removerSecao(base(), 1);
    expect(removerSecao(uma, 0)).toBe(uma);
  });

  it("orientação que vira pergunta ganha variável; numeração ignora orientações", () => {
    const g = trocarTipo(base(), { s: 1, q: 0 }, "inteiro");
    expect(g.secoes[1].perguntas[0].variavel).toBe("q05");
    const numeros = numeracao(base());
    expect([...numeros.values()]).toEqual([1, 2, 3]);
  });
});

describe("condições no modo simples", () => {
  const anteriores = new Map<string, Pergunta>([
    ["q01", p("q01", { tipo: "escolha_unica" })],
    ["q02", p("q02", { tipo: "texto_curto" })],
    ["q03", p("q03", { tipo: "multipla_escolha" })],
  ]);

  it("ida e volta de listas com E ou OU", () => {
    const no = { e: [{ var: "q01", op: "=" as const, valor: 1 }, { var: "q02", op: "respondida" as const }] };
    const simples = paraSimples(no)!;
    expect(simples).toEqual({
      conectivo: "e",
      linhas: [
        { var: "q01", op: "=", valor: "1" },
        { var: "q02", op: "respondida", valor: "" },
      ],
    });
    expect(deSimples(simples, anteriores)).toEqual(no);
  });

  it("grupos dentro de grupos ficam para o modo texto", () => {
    expect(paraSimples({ ou: [{ e: [{ var: "a", op: "respondida" }] }, { var: "b", op: "respondida" }] })).toBeNull();
    expect(paraSimples(null)).toEqual({ conectivo: "e", linhas: [] });
  });

  it("número em pergunta numérica, texto em pergunta de texto; linhas incompletas não entram", () => {
    const no = deSimples(
      {
        conectivo: "ou",
        linhas: [
          { var: "q02", op: "=", valor: "12" },
          { var: "q01", op: "=", valor: "x" },
          { var: "", op: "=", valor: "1" },
        ],
      },
      anteriores,
    );
    expect(no).toEqual({ var: "q02", op: "=", valor: "12" });
    expect(deSimples({ conectivo: "e", linhas: [] }, anteriores)).toBeNull();
  });

  it("oferece só as comparações válidas para o tipo", () => {
    expect(operadoresPara(anteriores.get("q03"))).toEqual(["contem", "respondida"]);
    expect(operadoresPara(p("x", { tipo: "imagem" }))).toEqual(["respondida"]);
    expect(operadoresPara(p("x", { tipo: "inteiro" }))).toContain(">=");
  });
});

describe("igualdade estrutural", () => {
  it("ignora a ordem das chaves", () => {
    expect(iguais({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 })).toBe(true);
    expect(iguais({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(iguais([1, 2], [2, 1])).toBe(false);
    expect(iguais(Number.NaN, Number.NaN)).toBe(true);
  });
});
