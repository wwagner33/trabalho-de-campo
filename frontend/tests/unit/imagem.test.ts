import { describe, expect, it } from "vitest";
import { dimensoesReduzidas, formatarBytes } from "@/lib/imagem";

describe("redução de imagem", () => {
  it("mantém imagens pequenas", () => {
    expect(dimensoesReduzidas(1600, 1200)).toEqual({ largura: 1600, altura: 1200 });
  });
  it("limita o lado maior a 2.000 px preservando a proporção", () => {
    expect(dimensoesReduzidas(4000, 3000)).toEqual({ largura: 2000, altura: 1500 });
    expect(dimensoesReduzidas(3000, 4000)).toEqual({ largura: 1500, altura: 2000 });
  });
  it("formata tamanhos em português", () => {
    expect(formatarBytes(512)).toBe("512 B");
    expect(formatarBytes(1536 * 1024)).toBe("1,5 MB");
  });
});
