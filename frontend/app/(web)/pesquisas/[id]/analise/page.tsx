"use client";

// Sessão de análise (plano, seção 6.5): filtros, análises e gráficos feitos no servidor sobre os dados
// pseudonimizados, "Ver script" e relatório em PDF com o que foi marcado. A sessão fica só nesta aba.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { CamposFiltros } from "@/components/web/analise/Filtros";
import { NovaAnalise, type Escolha } from "@/components/web/analise/NovaAnalise";
import { CartaoAnalise, CartaoGrafico } from "@/components/web/analise/Resultados";
import { Botao, Cartao, ESTILO_BOTAO, Erro, useAcao, useDados } from "@/components/web/ui";
import { api, baixar } from "@/lib/api";
import {
  MAX_ITENS_RELATORIO,
  guardarSessao,
  lerSessao,
  limparFiltros,
  pedidoDeRelatorio,
  type Filtros,
  type GraficoPronto,
  type Item,
  type Preparo,
  type Resultado,
} from "@/lib/analise";

export default function PaginaAnalise() {
  const { id } = useParams<{ id: string }>();
  const { dados: preparo, erro } = useDados<Preparo>(`/pesquisas/${id}/analise`);
  const [filtros, setFiltros] = useState<Filtros>({});
  // A tela só mostra os resultados depois de carregar os dados da pesquisa; antes disso, nada depende da sessão.
  const [itens, setItens] = useState<Item[]>(() => (typeof window === "undefined" ? [] : lerSessao(id)));
  const [semEspaco, setSemEspaco] = useState(false);
  const calculo = useAcao();
  const relatorio = useAcao();

  const mudar = (novos: Item[]) => {
    setItens(novos);
    setSemEspaco(!guardarSessao(id, novos));
  };

  if (!preparo) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;

  const pedir = (e: Escolha) =>
    calculo.executar(async () => {
      const f = limparFiltros(filtros);
      const novo: Item =
        e.tipo === "analise"
          ? {
              id: crypto.randomUUID(),
              tipo: "analise",
              filtros: f,
              pedido: e.pedido,
              resultado: await api<Resultado>(`/pesquisas/${id}/analises`, "POST", { pedido: e.pedido, filtros: f }),
              incluir: true,
            }
          : {
              id: crypto.randomUUID(),
              tipo: "grafico",
              filtros: f,
              pedido: e.pedido,
              grafico: await api<GraficoPronto>(`/pesquisas/${id}/graficos`, "POST", { pedido: e.pedido, filtros: f }),
              incluir: true,
            };
      mudar([novo, ...itens]);
    });
  const marcados = itens.filter((i) => i.incluir).length;

  return (
    <>
      <Link href={`/pesquisas/${id}`} className="font-semibold underline">
        ← Voltar à pesquisa
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Análise</h1>
        <p>{preparo.pesquisa.nome}</p>
        <p className="text-sm">
          {preparo.formularios} formulários recebidos. Dados pseudonimizados: CPF e outros identificadores viram códigos,
          ou são removidos ou agrupados em faixas, conforme o formulário. &quot;Não se aplica&quot; e &quot;Sem
          resposta&quot; ficam fora de cada cálculo.
        </p>
        <Link href={`/pesquisas/${id}/exportar`} className={`mt-3 ${ESTILO_BOTAO.secundario}`}>
          Exportar dados
        </Link>
      </div>

      <Cartao titulo="Filtros">
        <p className="mb-3 text-sm">Valem para as próximas análises. Cada resultado guarda os filtros com que foi feito.</p>
        <CamposFiltros preparo={preparo} filtros={filtros} aoMudar={setFiltros} />
      </Cartao>

      <Cartao titulo="Nova análise">
        <Erro>{calculo.erro}</Erro>
        <NovaAnalise preparo={preparo} ocupado={calculo.ocupado} aoPedir={pedir} />
      </Cartao>

      <Cartao titulo="Relatório em PDF">
        <p>
          {marcados === 0
            ? "Marque \"Incluir no relatório\" nos resultados que devem entrar."
            : `${marcados} ${marcados === 1 ? "resultado marcado" : "resultados marcados"}${marcados > MAX_ITENS_RELATORIO ? ` (vão os ${MAX_ITENS_RELATORIO} primeiros)` : ""}.`}
        </p>
        <Erro>{relatorio.erro}</Erro>
        <Botao
          className="mt-3"
          disabled={marcados === 0 || relatorio.ocupado}
          onClick={() => relatorio.executar(() => baixar(`/pesquisas/${id}/relatorios`, pedidoDeRelatorio(itens)))}
        >
          {relatorio.ocupado ? "Gerando o relatório…" : "Gerar relatório em PDF"}
        </Botao>
      </Cartao>

      {semEspaco && (
        <p role="status" className="rounded-cartao bg-sol p-3">
          A sessão ficou grande demais para ser guardada nesta aba: os resultados continuam na tela, mas somem se a página
          for recarregada. Remova os que não vai usar.
        </p>
      )}

      <section aria-label="Resultados" className="space-y-4">
        {itens.length === 0 && <p>Os resultados aparecem aqui, do mais novo para o mais antigo.</p>}
        {itens.map((item) => {
          const aoMudar = (novo: Item) => mudar(itens.map((i) => (i.id === item.id ? novo : i)));
          const aoRemover = () => mudar(itens.filter((i) => i.id !== item.id));
          return item.tipo === "analise" ? (
            <CartaoAnalise key={item.id} pesquisa={id} item={item} aoMudar={aoMudar} aoRemover={aoRemover} />
          ) : (
            <CartaoGrafico key={item.id} item={item} aoMudar={aoMudar} aoRemover={aoRemover} />
          );
        })}
      </section>
    </>
  );
}
