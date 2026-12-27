// Roteiro do teste do aparelho (Fase 0) e montagem do relatório que o coletor compartilha.

export type Situacao = "pendente" | "ok" | "atencao" | "falha";

export interface Resultado {
  situacao: Situacao;
  quando: number;
  detalhe: string;
}

export type Resultados = Partial<Record<IdTeste, Resultado>>;

export type IdTeste =
  | "instalado"
  | "sem_rede"
  | "formularios"
  | "fotos"
  | "gps"
  | "desbloqueio"
  | "reinicio"
  | "armazenamento";

export interface DefinicaoTeste {
  id: IdTeste;
  titulo: string;
  instrucao: string;
}

export const TESTES: DefinicaoTeste[] = [
  { id: "instalado", titulo: "Instalado na tela inicial", instrucao: "Abra o aplicativo pelo ícone da tela inicial." },
  { id: "sem_rede", titulo: "Abre sem internet", instrucao: "Ative o modo avião, feche o aplicativo e abra de novo." },
  { id: "formularios", titulo: "Guarda 100 formulários", instrucao: "Toque no botão para gravar 100 formulários de teste." },
  { id: "fotos", titulo: "Guarda 10 fotos", instrucao: "Toque em Escolher da galeria e marque 10 fotos de uma vez, ou tire as fotos. Elas ficam só neste aparelho." },
  { id: "gps", titulo: "Localização sem internet", instrucao: "Em modo avião e ao ar livre, toque em Obter localização." },
  { id: "desbloqueio", titulo: "Desbloqueio sem internet", instrucao: "Em modo avião, bloqueie e desbloqueie o aplicativo." },
  { id: "reinicio", titulo: "Dados após reiniciar", instrucao: "Marque, reinicie o aparelho e depois confira." },
  { id: "armazenamento", titulo: "Armazenamento protegido", instrucao: "Toque para pedir ao aparelho que não apague os dados." },
];

export const META_FORMULARIOS = 100;
export const META_FOTOS = 10;

export function contarConcluidos(resultados: Resultados): number {
  return TESTES.filter((t) => resultados[t.id]?.situacao === "ok").length;
}

const ROTULO: Record<Situacao, string> = {
  pendente: "PENDENTE",
  ok: "OK",
  atencao: "ATENÇÃO",
  falha: "FALHOU",
};

export interface DadosRelatorio {
  geradoEm: number;
  userAgent: string;
  plataforma: string;
  instalado: boolean;
  resultados: Resultados;
  versao: string;
}

export function montarRelatorio(d: DadosRelatorio): string {
  const data = new Date(d.geradoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const linhas = [
    "Teste do aparelho — Plataforma Trabalho de Campo (Fase 0)",
    `Data: ${data}`,
    `Versão do aplicativo: ${d.versao}`,
    `Plataforma: ${d.plataforma} · Aberto pela tela inicial: ${d.instalado ? "sim" : "não"}`,
    `Navegador: ${d.userAgent}`,
    `Concluídos: ${contarConcluidos(d.resultados)} de ${TESTES.length}`,
    "",
  ];
  TESTES.forEach((t, i) => {
    const r = d.resultados[t.id];
    const situacao = ROTULO[r?.situacao ?? "pendente"];
    linhas.push(`${i + 1}. ${t.titulo}: ${situacao}${r?.detalhe ? ` — ${r.detalhe}` : ""}`);
  });
  return linhas.join("\n");
}
