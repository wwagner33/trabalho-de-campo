import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analisar } from "@/lib/formulario/condicao";
import {
  aplicarSaltos,
  conferirRespostas,
  dicionario,
  LIMITES,
  mudarTipo,
  novaPergunta,
  padraoMensuracao,
  validar,
  variaveisRemovidas,
  type Formulario,
} from "@/lib/formulario/esquema";

// Os mesmos casos do Python (backend/tests/test_formulario.py).
const CASOS = JSON.parse(readFileSync("../compartilhado/casos-formulario.json", "utf8"));
type Parcial = { titulo?: string; descricao?: string; secoes: { titulo?: string; perguntas: Record<string, unknown>[] }[] };

const PADRAO = {
  variavel: "",
  enunciado: "",
  tipo: "texto_curto",
  ajuda: "",
  obrigatoria: false,
  opcoes: [],
  min: null,
  max: null,
  padrao: null,
  rotulo_min: null,
  rotulo_max: null,
  sensivel: null,
  se: null,
};

function montar(f: Parcial): Formulario {
  return {
    titulo: f.titulo ?? "",
    descricao: f.descricao ?? "",
    secoes: f.secoes.map((s) => ({
      titulo: s.titulo ?? "",
      perguntas: s.perguntas.map((p) => ({
        ...PADRAO,
        mensuracao: padraoMensuracao((p.tipo as string) ?? "texto_curto"),
        ...p,
        se: p.se ? analisar(p.se as string) : null,
      })),
    })),
  } as Formulario;
}

const ordenar = (l: unknown[]) => l.map((x) => JSON.stringify(x)).sort();

describe("validação (casos compartilhados)", () => {
  it.each(CASOS.validacao as { nome: string; formulario: Parcial; problemas: unknown[] }[])("$nome", (caso) => {
    const obtidos = validar(montar(caso.formulario)).map((p) => [p.gravidade, p.codigo, p.secao, p.pergunta]);
    expect(ordenar(obtidos)).toEqual(ordenar(caso.problemas));
  });
});

describe("saltos (casos compartilhados)", () => {
  it.each(CASOS.saltos.casos as { respostas: Record<string, unknown>; visiveis: string[]; nao_se_aplica: string[] }[])(
    "$respostas",
    (caso) => {
      const r = aplicarSaltos(montar(CASOS.saltos.formulario), caso.respostas);
      expect([r.visiveis, r.naoSeAplica]).toEqual([caso.visiveis, caso.nao_se_aplica]);
    },
  );
});

it("dicionário (caso compartilhado)", () => {
  const linhas = dicionario(montar(CASOS.dicionario.formulario)).map(({ variavel, origem, valores, condicao }) => ({
    variavel,
    origem,
    valores,
    condicao,
  }));
  expect(linhas).toEqual(CASOS.dicionario.linhas);
});

describe("construção", () => {
  it("pergunta nova de cada tipo já nasce válida, exceto pelo enunciado", () => {
    for (const tipo of ["texto_curto", "inteiro", "escolha_unica", "multipla_escolha", "escala", "data", "imagem", "nota"] as const) {
      const p = { ...novaPergunta(tipo, "v1"), enunciado: "Enunciado" };
      const f = { titulo: "T", descricao: "", secoes: [{ titulo: "", perguntas: [p, { ...novaPergunta("texto_curto", "v2"), enunciado: "x" }] }] };
      expect(validar(f), tipo).toEqual([]);
    }
  });
  it("mudar o tipo preserva enunciado e condição e descarta o que não serve", () => {
    const p = { ...novaPergunta("escolha_unica", "q1"), enunciado: "E", sensivel: "hash" as const, se: analisar("q0 = 1") };
    const nova = mudarTipo(p, "imagem");
    expect([nova.enunciado, nova.se, nova.opcoes, nova.sensivel, nova.mensuracao]).toEqual(["E", p.se, [], null, null]);
  });
});

describe("conferência das respostas", () => {
  const f = montar({
    titulo: "T",
    secoes: [
      {
        perguntas: [
          { variavel: "q10", enunciado: "x", tipo: "escolha_unica", obrigatoria: true, opcoes: [{ valor: 1, rotulo: "Sim" }, { valor: 2, rotulo: "Não" }] },
          { variavel: "q11", enunciado: "x", tipo: "inteiro", obrigatoria: true, min: 1900, max: 2027, se: "q10 = 1" },
          { variavel: "q02", enunciado: "x", padrao: "\\d{11}" },
          { variavel: "q05", enunciado: "x", tipo: "texto_longo", max: 5 },
        ],
      },
    ],
  });
  it("pergunta obrigatória escondida pelo salto não é cobrada", () => {
    expect(conferirRespostas(f, { q10: 2 })).toEqual({});
    expect(conferirRespostas(f, { q10: 1 })).toEqual({ q11: "Resposta obrigatória." });
  });
  it("limites, formato e tamanho", () => {
    expect(conferirRespostas(f, { q10: 1, q11: 1800, q02: "123", q05: "abcdef" })).toEqual({
      q11: "O menor valor aceito é 1900.",
      q02: "A resposta não está no formato pedido.",
      q05: "Escreva no máximo 5 caracteres.",
    });
    expect(conferirRespostas(f, { q10: 3, q02: "12345678901" })).toEqual({ q10: "Escolha uma das opções." });
  });
});

describe("limites", () => {
  it("são os mesmos do servidor", () => {
    expect(LIMITES).toEqual(CASOS.limites);
  });
});

describe("variáveis removidas", () => {
  it("segue os casos compartilhados", () => {
    const { antiga, nova, esperado } = CASOS.removidas;
    expect(variaveisRemovidas(montar(antiga), montar(nova))).toEqual(esperado);
    expect(variaveisRemovidas(montar(nova), montar(nova))).toEqual([]);
  });
});

