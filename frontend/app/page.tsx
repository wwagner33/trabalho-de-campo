import Link from "next/link";
import { Cabecalho } from "@/components/Cabecalho";
import { ControleTamanhoLetra } from "@/components/TamanhoLetra";
import { StatusServico } from "@/components/StatusServico";

export default function Inicio() {
  return (
    <>
      <Cabecalho titulo="Trabalho de Campo" subtitulo="Projeto Cientista Chefe Terra" />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <div className="mb-4 flex justify-end">
          <ControleTamanhoLetra />
        </div>
        <h1 className="text-2xl font-bold">Pesquisas de campo do começo ao fim</h1>
        <p className="mt-2 text-lg">
          Crie a pesquisa, monte o formulário, colete em campo, mesmo sem internet, e acompanhe os resultados.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Link
            href="/coleta"
            className="block rounded-cartao bg-terra-600 p-5 text-white shadow-md hover:bg-terra-700"
          >
            <span className="block text-xl font-bold">Coleta em campo →</span>
            <span className="mt-1 block">Para celular ou tablet. Funciona sem internet.</span>
          </Link>
          <div className="rounded-cartao border-2 border-dashed border-borda bg-white p-5" aria-disabled="true">
            <span className="block text-xl font-bold">Gestão e análise</span>
            <span className="mt-1 block">Pesquisas, formulários, mapa e estatísticas. Disponível a partir da Fase 1.</span>
          </div>
        </div>

        <section className="mt-8 rounded-cartao bg-white p-4" aria-labelledby="situacao">
          <h2 id="situacao" className="text-base font-bold">Situação do protótipo</h2>
          <div className="mt-2">
            <StatusServico />
          </div>
          <p className="mt-1 text-sm">Fase 0 — fundação e provas de conceito. Use apenas dados fictícios.</p>
        </section>
      </main>
      <footer className="mx-auto max-w-3xl px-4 pb-8 text-sm">
        Projeto Cientista Chefe Terra · IDACE · UFC · FUNCAP
      </footer>
    </>
  );
}
