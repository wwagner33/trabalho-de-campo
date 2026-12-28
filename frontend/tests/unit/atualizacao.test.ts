import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agendarConsultas, ConsultaUnica, INTERVALO_MS, type Aba } from "@/lib/atualizacao";

class AbaFalsa extends EventTarget implements Aba {
  visibilityState: DocumentVisibilityState = "visible";
  mudar(estado: DocumentVisibilityState) {
    this.visibilityState = estado;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

describe("agenda das consultas", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("consulta a cada 30 segundos com a aba visível", () => {
    const consultar = vi.fn();
    const desligar = agendarConsultas(consultar, INTERVALO_MS, new AbaFalsa());
    vi.advanceTimersByTime(29_999);
    expect(consultar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(consultar).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(consultar).toHaveBeenCalledTimes(3);
    desligar();
    vi.advanceTimersByTime(60_000);
    expect(consultar).toHaveBeenCalledTimes(3);
  });

  it("para com a aba escondida e consulta na hora ao voltar", () => {
    const consultar = vi.fn();
    const aba = new AbaFalsa();
    agendarConsultas(consultar, INTERVALO_MS, aba);
    aba.mudar("hidden");
    vi.advanceTimersByTime(10 * 60_000);
    expect(consultar).not.toHaveBeenCalled();
    aba.mudar("visible");
    expect(consultar).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(INTERVALO_MS);
    expect(consultar).toHaveBeenCalledTimes(2);
  });

  it("aberta já escondida, só consulta quando ficar visível", () => {
    const consultar = vi.fn();
    const aba = new AbaFalsa();
    aba.visibilityState = "hidden";
    agendarConsultas(consultar, INTERVALO_MS, aba);
    vi.advanceTimersByTime(5 * 60_000);
    expect(consultar).not.toHaveBeenCalled();
  });
});

function adiada<T>() {
  let resolver!: (v: T) => void;
  let rejeitar!: (e: unknown) => void;
  const promessa = new Promise<T>((r, j) => {
    resolver = r;
    rejeitar = j;
  });
  return { promessa, resolver, rejeitar };
}

describe("consulta única", () => {
  it("não sobrepõe consultas e avisa quando está ocupada", async () => {
    const pedido = adiada<number>();
    const carregar = vi.fn(() => pedido.promessa);
    const ouvintes = { dados: vi.fn(), erro: vi.fn(), ocupado: vi.fn() };
    const c = new ConsultaUnica(carregar, ouvintes);
    const a = c.consultar();
    const b = c.consultar();
    expect(a).toBe(b);
    expect(carregar).toHaveBeenCalledTimes(1);
    pedido.resolver(7);
    await a;
    expect(ouvintes.dados).toHaveBeenCalledWith(7);
    expect(ouvintes.ocupado.mock.calls).toEqual([[true], [false]]);
    await c.consultar();
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it("ao trocar o que se consulta, descarta a resposta antiga e não perde a nova", async () => {
    const antiga = adiada<string>();
    const nova = adiada<string>();
    const ouvintes = { dados: vi.fn(), erro: vi.fn(), ocupado: vi.fn() };
    const c = new ConsultaUnica(() => antiga.promessa, ouvintes);
    const primeira = c.consultar();
    const carregarNova = vi.fn(() => nova.promessa);
    const segunda = c.trocar(carregarNova);
    // A antiga termina depois da troca: a resposta dela não aparece e ela não desmarca a nova.
    antiga.resolver("Todos os municípios");
    await primeira;
    expect(ouvintes.dados).not.toHaveBeenCalled();
    expect(c.consultar()).toBe(segunda);
    expect(carregarNova).toHaveBeenCalledTimes(1);
    nova.resolver("Caucaia");
    await segunda;
    expect(ouvintes.dados.mock.calls).toEqual([["Caucaia"]]);
    expect(ouvintes.ocupado.mock.calls.at(-1)).toEqual([false]);
  });

  it("um erro de uma consulta abandonada não aparece", async () => {
    const antiga = adiada<string>();
    const ouvintes = { dados: vi.fn(), erro: vi.fn(), ocupado: vi.fn() };
    const c = new ConsultaUnica(() => antiga.promessa, ouvintes);
    const primeira = c.consultar();
    const segunda = c.trocar(() => Promise.resolve("ok"));
    antiga.rejeitar(new Error("Sem conexão"));
    await Promise.all([primeira, segunda]);
    expect(ouvintes.erro).not.toHaveBeenCalled();
    expect(ouvintes.dados).toHaveBeenCalledWith("ok");
    // Já a consulta atual que falha avisa.
    const falha = new ConsultaUnica(() => Promise.reject(new Error("Sem conexão")), ouvintes);
    await falha.consultar();
    expect(ouvintes.erro).toHaveBeenCalledTimes(1);
  });
});
