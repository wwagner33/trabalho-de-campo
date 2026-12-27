import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analisar, avaliar, ErroCondicao, formatar, formatarNumero } from "@/lib/formulario/condicao";

// Os mesmos casos do Python (backend/tests/test_condicao.py).
const CASOS = JSON.parse(readFileSync("../compartilhado/casos-condicoes.json", "utf8"));

describe("avaliação (casos compartilhados)", () => {
  it.each(CASOS.avaliacao as [string, boolean, Record<string, unknown>?][])("%s", (texto, esperado, mudancas) => {
    expect(avaliar(analisar(texto), { ...CASOS.respostas, ...(mudancas ?? {}) })).toBe(esperado);
  });
});

describe("análise e forma canônica (casos compartilhados)", () => {
  it.each(CASOS.analise as { texto: string; canonico: string; arvore: unknown }[])("$texto", (caso) => {
    const arvore = analisar(caso.texto);
    expect(arvore).toEqual(caso.arvore);
    expect(formatar(arvore)).toBe(caso.canonico);
    expect(analisar(formatar(arvore))).toEqual(arvore);
  });
});

describe("erros (casos compartilhados)", () => {
  it.each(CASOS.erros as string[])("%j", (texto) => {
    expect(() => analisar(texto)).toThrow(ErroCondicao);
  });
});

describe("números", () => {
  it.each([
    [1e-7, "0.0000001"],
    [1.5e-10, "0.00000000015"],
    [1e21, "1000000000000000000000"],
    [-2.5, "-2.5"],
    [123456789.125, "123456789.125"],
  ])("%d é escrito como %s, sem notação científica", (n, texto) => {
    expect(formatarNumero(n)).toBe(texto);
  });
});
