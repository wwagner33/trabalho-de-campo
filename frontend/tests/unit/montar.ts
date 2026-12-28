// Completa as perguntas parciais dos casos compartilhados, como montar() em backend/tests/test_formulario.py.
import { analisar } from "@/lib/formulario/condicao";
import { padraoMensuracao, type Formulario } from "@/lib/formulario/esquema";

export type Parcial = { titulo?: string; descricao?: string; secoes: { titulo?: string; perguntas: Record<string, unknown>[] }[] };

export const PADRAO = {
  variavel: "",
  enunciado: "",
  tipo: "texto_curto",
  ajuda: "",
  obrigatoria: false,
  opcoes: [],
  min: null,
  max: null,
  padrao: null,
  rotulo_min: null,
  rotulo_max: null,
  sensivel: null,
  se: null,
};

export function montar(f: Parcial): Formulario {
  return {
    titulo: f.titulo ?? "",
    descricao: f.descricao ?? "",
    secoes: f.secoes.map((s) => ({
      titulo: s.titulo ?? "",
      perguntas: s.perguntas.map((p) => ({
        ...PADRAO,
        mensuracao: padraoMensuracao((p.tipo as string) ?? "texto_curto"),
        ...p,
        se: p.se ? analisar(p.se as string) : null,
      })),
    })),
  } as Formulario;
}
