import { describe, expect, it } from "vitest";
import { contarConcluidos, montarRelatorio, TESTES } from "@/lib/testes-aparelho";

describe("relatório do teste do aparelho", () => {
  it("lista todos os testes, com situação e detalhe", () => {
    const texto = montarRelatorio({
      geradoEm: Date.UTC(2026, 11, 27, 15, 0),
      userAgent: "UA de teste",
      plataforma: "android",
      instalado: true,
      versao: "0.1.0",
      resultados: { formularios: { situacao: "ok", quando: 0, detalhe: "100 gravados" } },
    });
    expect(texto).toContain("Concluídos: 1 de 8");
    expect(texto).toContain("3. Guarda 100 formulários: OK — 100 gravados");
    expect(texto).toContain("1. Instalado na tela inicial: PENDENTE");
    expect(texto.split("\n").filter((l) => /^\d\./.test(l))).toHaveLength(TESTES.length);
  });
  it("conta apenas os testes concluídos", () => {
    expect(contarConcluidos({ gps: { situacao: "atencao", quando: 0, detalhe: "" } })).toBe(0);
  });
});
