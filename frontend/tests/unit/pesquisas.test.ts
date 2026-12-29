import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { desenhar, type Malha } from "@/lib/mapa";
import { buscarMunicipios, dataBr, metaValida, somarMetas } from "@/lib/pesquisas";

const malha: Malha = JSON.parse(readFileSync("public/geo/municipios-ce.json", "utf8"));
const municipios = malha.features.map((f) => f.properties);
const nomes = (t: string) => buscarMunicipios(municipios, t).map((m) => m.nome);

describe("municípios", () => {
  it("a malha traz os 184 municípios, com nome e código do Ceará", () => {
    expect(new Set(municipios.map((m) => m.codigo)).size).toBe(184);
    expect(municipios.every((m) => m.nome && String(m.codigo).startsWith("23"))).toBe(true);
  });
  it("busca sem diferenciar acentos e maiúsculas", () => {
    expect(nomes("CRATEUS")).toEqual(["Crateús"]);
    expect(nomes("  ")).toHaveLength(184);
    expect(nomes("xyz")).toEqual([]);
  });
  it("mostra primeiro os nomes que começam pelo texto", () => {
    const achados = nomes("santa");
    expect(achados[0]).toMatch(/^Santa/);
  });
  it("desenha um contorno por município, dentro da área do mapa", () => {
    const { contornos, largura, altura } = desenhar(malha);
    expect(contornos).toHaveLength(184);
    const pontos = contornos.flatMap((c) => c.d.match(/-?[\d.]+ -?[\d.]+/g)!.map((p) => p.split(" ").map(Number)));
    expect(pontos.every(([x, y]) => x >= 0 && x <= largura && y >= 0 && y <= altura)).toBe(true);
  });
});

describe("metas e datas", () => {
  it("soma o exemplo da especificação", () => {
    expect(somarMetas([{ meta: 100 }, { meta: 50 }, { meta: 20 }])).toBe(170);
  });
  it("aceita só metas inteiras a partir de 1", () => {
    expect([0, -1, 1.5, NaN, 100_001].some(metaValida)).toBe(false);
    expect(metaValida(1)).toBe(true);
  });
  it("mostra a data sem mudar o dia por causa do fuso", () => {
    expect(dataBr("2026-12-01")).toBe("01/12/2026");
  });
});
