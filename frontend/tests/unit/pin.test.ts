import { describe, expect, it } from "vitest";
import { conferirPin, criarPin, deBase64Url, paraBase64Url, pinValido } from "@/lib/pin";

describe("PIN", () => {
  it("aceita apenas 6 dígitos", () => {
    expect(pinValido("123456")).toBe(true);
    expect(pinValido("12345")).toBe(false);
    expect(pinValido("12345a")).toBe(false);
    expect(pinValido("1234567")).toBe(false);
  });

  it("confere o PIN correto e recusa o incorreto, sem guardar o PIN", async () => {
    const guardado = await criarPin("246810", 1_000);
    expect(JSON.stringify(guardado)).not.toContain("246810");
    expect(await conferirPin("246810", guardado)).toBe(true);
    expect(await conferirPin("246811", guardado)).toBe(false);
  });

  it("gera sal diferente a cada criação", async () => {
    const a = await criarPin("111111", 1_000);
    const b = await criarPin("111111", 1_000);
    expect(a.sal).not.toBe(b.sal);
    expect(a.resumo).not.toBe(b.resumo);
  });

  it("converte base64url nos dois sentidos", () => {
    const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255]);
    expect(Array.from(deBase64Url(paraBase64Url(bytes)))).toEqual(Array.from(bytes));
  });
});
