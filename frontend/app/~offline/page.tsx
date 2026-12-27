import Link from "next/link";
import { CabecalhoComLetra } from "@/components/Cabecalho";

export const metadata = { title: "Sem internet" };

export default function SemInternet() {
  return (
    <>
      <CabecalhoComLetra titulo="Trabalho de Campo" subtitulo="Sem internet" />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Você está sem internet</h1>
        <p className="mt-2 text-lg">Esta página precisa de conexão. A coleta em campo funciona sem internet.</p>
        <p className="mt-2 text-lg">
          Os formulários já coletados continuam guardados neste aparelho. <strong>Não limpe os dados do navegador.</strong>
        </p>
        <Link
          href="/coleta"
          className="mt-6 inline-flex min-h-12 items-center rounded-cartao bg-terra-600 px-5 text-lg font-bold text-white"
        >
          Abrir a coleta em campo
        </Link>
      </main>
    </>
  );
}
