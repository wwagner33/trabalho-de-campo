import { describe, expect, it } from "vitest";
import { CORES, razaoContraste } from "@/lib/contraste";

// Pares de texto e fundo efetivamente usados na interface (WCAG 2.2 AA).
const TEXTO: [string, string, string][] = [
  ["texto principal no creme", CORES.terra900, CORES.creme],
  ["texto principal no branco", CORES.terra900, CORES.branco],
  ["branco no cabeçalho", CORES.branco, CORES.terra700],
  ["branco no botão primário", CORES.branco, CORES.terra600],
  ["texto escuro na faixa amarela", CORES.terra900, CORES.sol],
  ["texto escuro no laranja", CORES.terra900, CORES.laranja],
  ["sucesso no branco", CORES.verdeTexto, CORES.branco],
  ["atenção no branco", CORES.ambarTexto, CORES.branco],
  ["erro no branco", CORES.terra600, CORES.branco],
];

describe("contraste da paleta", () => {
  it.each(TEXTO)("%s atinge 4,5:1", (_n, a, b) => {
    expect(razaoContraste(a, b)).toBeGreaterThanOrEqual(4.5);
  });
  it("bordas de campos atingem 3:1 sobre o branco e o creme", () => {
    expect(razaoContraste(CORES.borda, CORES.branco)).toBeGreaterThanOrEqual(3);
    expect(razaoContraste(CORES.borda, CORES.creme)).toBeGreaterThanOrEqual(3);
  });
  it("reproduz o valor publicado no plano para lightBrown sobre branco", () => {
    expect(razaoContraste("#BF3B0C", "#FFFFFF")).toBeCloseTo(5.46, 2);
  });
});
