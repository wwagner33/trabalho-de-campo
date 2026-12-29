import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aplicarSaltos, conferirResposta, conferirRespostas, type Pergunta } from "@/lib/formulario/esquema";
import { montar, type Parcial } from "./montar";

// Os mesmos casos do Python (backend/tests/test_respostas.py).
const CASOS = JSON.parse(readFileSync("../compartilhado/casos-respostas.json", "utf8"));
type Caso = { pergunta: Record<string, unknown>; valor?: unknown; repetir?: [string, number]; erro: string | null };

const valor = (c: Caso) => (c.repetir ? c.repetir[0].repeat(c.repetir[1]) : c.valor);
const pergunta = (parcial: Record<string, unknown>) =>
  montar({ secoes: [{ perguntas: [{ variavel: "q01", ...parcial }] }] }).secoes[0].perguntas[0] as Pergunta;

describe("conferência de uma resposta (casos compartilhados)", () => {
  it.each((CASOS.perguntas as Caso[]).map((c) => [`${c.pergunta.tipo}=${String(valor(c)).slice(0, 24)}`, c] as const))(
    "%s",
    (_, caso) => {
      expect(conferirResposta(pergunta(caso.pergunta), valor(caso))).toBe(caso.erro);
    },
  );
});

describe("conferência do formulário inteiro (casos compartilhados)", () => {
  const f = montar(CASOS.formularios.formulario as Parcial);
  it.each(
    (CASOS.formularios.casos as { respostas: Record<string, unknown>; erros: object; efetivas: object }[]).map(
      (c) => [JSON.stringify(c.respostas), c] as const,
    ),
  )("%s", (_, caso) => {
    expect(conferirRespostas(f, caso.respostas)).toEqual(caso.erros);
    expect(aplicarSaltos(f, caso.respostas).efetivas).toEqual(caso.efetivas);
  });
});
