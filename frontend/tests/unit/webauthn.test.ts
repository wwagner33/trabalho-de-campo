import { describe, expect, it } from "vitest";
import { usuarioVerificado } from "@/lib/webauthn";

describe("flags do autenticador", () => {
  const dados = (flags: number) => {
    const b = new Uint8Array(37);
    b[32] = flags;
    return b;
  };
  it("reconhece o bit de usuário verificado (UV)", () => {
    expect(usuarioVerificado(dados(0x05))).toBe(true);
    expect(usuarioVerificado(dados(0x01))).toBe(false);
  });
  it("recusa dados curtos demais", () => {
    expect(usuarioVerificado(new Uint8Array(10))).toBe(false);
  });
});
