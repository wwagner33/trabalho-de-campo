import { describe, expect, it } from "vitest";
import {
  CLASSES,
  classeDoPercentual,
  diaCurto,
  diaLongo,
  formularios,
  hora,
  marcasDoEixo,
  numero,
  percentual,
  quando,
} from "@/lib/monitoramento";

describe("classes do mapa", () => {
  it("município sem envio fica sem classe, mesmo com meta zero", () => {
    expect(classeDoPercentual(0, 0)).toBeNull();
    expect(classeDoPercentual(0, 120)).toBeNull();
  });

  it("separa as faixas pelo limite inferior incluído", () => {
    expect(classeDoPercentual(1, 0.5)).toBe(0);
    expect(classeDoPercentual(1, 24.9)).toBe(0);
    expect(classeDoPercentual(1, 25)).toBe(1);
    expect(classeDoPercentual(1, 74.9)).toBe(2);
    expect(classeDoPercentual(1, 99.9)).toBe(3);
    expect(classeDoPercentual(1, 100)).toBe(4);
    // A meta pode ser ultrapassada: a última faixa não tem teto.
    expect(classeDoPercentual(30, 150)).toBe(4);
  });

  it("escala de um só tom, do mais claro ao mais escuro", () => {
    const luz = CLASSES.map(({ cor }) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    });
    expect(luz).toEqual([...luz].sort((a, b) => b - a));
    expect(new Set(CLASSES.map((c) => c.rotulo)).size).toBe(CLASSES.length);
  });
});

describe("marcas do eixo", () => {
  it("usa passos redondos e cobre o máximo", () => {
    expect(marcasDoEixo(0)).toEqual([0, 1]);
    expect(marcasDoEixo(3)).toEqual([0, 1, 2, 3]);
    expect(marcasDoEixo(17)).toEqual([0, 5, 10, 15, 20]);
    expect(marcasDoEixo(100)).toEqual([0, 50, 100]);
    expect(marcasDoEixo(170)).toEqual([0, 50, 100, 150, 200]);
    for (const maximo of [1, 7, 42, 99, 333, 5_000]) {
      const marcas = marcasDoEixo(maximo);
      expect(marcas[0]).toBe(0);
      expect(marcas.at(-1)).toBeGreaterThanOrEqual(maximo);
      expect(marcas.length).toBeLessThanOrEqual(7);
      expect(marcas.every(Number.isInteger)).toBe(true);
    }
  });
});

describe("textos", () => {
  it("números e percentuais em português", () => {
    expect(numero(1234)).toBe("1.234");
    expect(percentual(90)).toBe("90%");
    expect(percentual(33.333)).toBe("33,3%");
    expect(formularios(1)).toBe("1 formulário");
    expect(formularios(0)).toBe("0 formulários");
    expect(formularios(1500)).toBe("1.500 formulários");
  });

  it("datas no fuso de Fortaleza", () => {
    expect(diaCurto("2026-12-07")).toBe("07/12");
    expect(diaLongo("2026-12-07")).toBe("07/12/2026");
    // 02:30 em UTC ainda é o dia anterior em Fortaleza (UTC−3).
    expect(quando("2026-12-28T02:30:00Z")).toBe("27/12/2026, 23:30");
    expect(hora("2026-12-28T12:00:05Z")).toBe("09:00:05");
  });
});
