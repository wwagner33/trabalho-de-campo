import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  aceitas,
  formatar,
  gruposIniciais,
  guardarSessao,
  lerSessao,
  limparFiltros,
  pedidoDeRelatorio,
  textoAusentes,
  textoDoTeste,
  type Formato,
  type Item,
  type Resultado,
  type Variavel,
} from "@/lib/analise";

const CASOS = JSON.parse(readFileSync("../compartilhado/casos-numeros.json", "utf8"));
type Caso = { valor: number | string | null; formato: Formato; texto: string };

describe("números como no relatório em PDF (casos compartilhados)", () => {
  it.each((CASOS.casos as Caso[]).map((c) => [`${c.formato}=${c.valor}`, c] as const))("%s", (_, c) => {
    const valor = c.valor === "infinito" ? Infinity : c.valor;
    expect(formatar(valor, c.formato)).toBe(c.texto);
  });
});

const variavel = (nome: string, papel: Variavel["papel"], tipo = "inteiro", opcoes: Variavel["opcoes"] = []): Variavel => ({
  nome,
  origem: nome,
  enunciado: nome,
  tipo,
  mensuracao: null,
  papel,
  sensivel: "",
  tratamento: "",
  opcoes,
});

describe("textos dos resultados", () => {
  it("escreve o teste com graus de liberdade, valor-p e efeito", () => {
    expect(
      textoDoTeste({ nome: "t de Welch", simbolo: "t", estatistica: 2.1, gl: 57.25, p: 0.04, efeito: { nome: "d de Cohen", valor: 0.54 } }),
    ).toBe("t de Welch: t(57,2500) = 2,1000; p = 0,040; d de Cohen = 0,5400");
    expect(textoDoTeste({ nome: "ANOVA de um fator", simbolo: "F", estatistica: 12, gl: [3, 52], p: 0.00001, efeito: null })).toBe(
      "ANOVA de um fator: F(3, 52) = 12; p < 0,001",
    );
    expect(textoDoTeste({ nome: "Shapiro-Wilk", simbolo: "W", estatistica: 0.98, gl: null, p: null, efeito: null })).toBe(
      "Shapiro-Wilk: W = 0,9800",
    );
  });

  it("lista só as variáveis com ausentes", () => {
    expect(
      textoAusentes([
        { nome: "renda", nsa: 0, sr: 3 },
        { nome: "sexo", nsa: 0, sr: 0 },
      ]),
    ).toBe("renda: 0 não se aplica e 3 sem resposta");
  });
});

describe("escolhas da tela", () => {
  const lista = [
    variavel("idade", "ordinal", "faixa"),
    variavel("renda", "escalar", "decimal"),
    variavel("l1", "ordinal", "escala"),
    variavel("cpf", "outro", "codigo"),
    variavel("escolaridade", "ordinal", "escolha_unica", [1, 2, 3].map((v) => ({ valor: v, rotulo: `n${v}` }))),
  ];

  it("oferece só as variáveis que a técnica aceita", () => {
    expect(aceitas(lista, ["escalar"]).map((v) => v.nome)).toEqual(["renda"]);
    expect(aceitas(lista, ["ordinal", "escalar"], true).map((v) => v.nome)).toEqual(["l1"]);
    expect(aceitas(lista, ["nominal", "ordinal", "opcao", "escalar"]).map((v) => v.nome)).not.toContain("cpf");
  });

  it("começa com dois grupos nos testes de dois grupos e com todos nos demais", () => {
    expect(gruposIniciais(lista[4], true)).toEqual([1, 2]);
    expect(gruposIniciais(lista[4], false)).toEqual([1, 2, 3]);
    expect(gruposIniciais(undefined, true)).toEqual([]);
  });

  it("tira dos filtros o que está vazio e o subgrupo pela metade", () => {
    expect(limparFiltros({ municipio: 2303709, coletor: "", inicio: undefined, variavel: "sexo" })).toEqual({ municipio: 2303709 });
    expect(limparFiltros({ variavel: "sexo", valor: 1, fim: "2026-12-31" })).toEqual({ variavel: "sexo", valor: 1, fim: "2026-12-31" });
  });
});

describe("sessão e relatório", () => {
  const itens: Item[] = [
    {
      id: "a",
      tipo: "analise",
      filtros: { municipio: 1 },
      pedido: { tecnica: "descritiva", variaveis: ["renda"] },
      resultado: {} as Resultado,
      incluir: true,
    },
    {
      id: "b",
      tipo: "grafico",
      filtros: {},
      pedido: { tipo: "barras", variaveis: ["sexo"] },
      grafico: {
        titulo: "",
        descricao: "",
        tabela: { titulo: null, colunas: [], formatos: [], linhas: [] },
        svg: "",
        filtros: [],
        formularios: 0,
      },
      incluir: false,
    },
  ];

  it("manda ao servidor só os pedidos marcados, cada um com os próprios filtros", () => {
    expect(pedidoDeRelatorio(itens)).toEqual({
      itens: [{ filtros: { municipio: 1 }, analise: { tecnica: "descritiva", variaveis: ["renda"] } }],
    });
  });

  it("guarda e lê a sessão; sem espaço, avisa sem quebrar", () => {
    const memoria = new Map<string, string>();
    const armazenamento = { getItem: (k: string) => memoria.get(k) ?? null, setItem: (k: string, v: string) => void memoria.set(k, v) };
    expect(guardarSessao("p1", itens, armazenamento)).toBe(true);
    expect(lerSessao("p1", armazenamento)).toEqual(itens);
    expect(lerSessao("outra", armazenamento)).toEqual([]);
    memoria.set("tdc-analise-p2", "{quebrado");
    expect(lerSessao("p2", armazenamento)).toEqual([]);
    const cheio = {
      setItem: () => {
        throw new DOMException("cheio", "QuotaExceededError");
      },
    };
    expect(guardarSessao("p1", itens, cheio)).toBe(false);
  });
});
