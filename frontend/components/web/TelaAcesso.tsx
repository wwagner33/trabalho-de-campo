import { Cabecalho } from "@/components/Cabecalho";
import { ControleTamanhoLetra } from "@/components/TamanhoLetra";

/** Moldura das telas abertas antes da entrada. */
export function TelaAcesso({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <Cabecalho
        titulo="Trabalho de Campo"
        subtitulo="Projeto Cientista Chefe Terra"
        direita={<ControleTamanhoLetra claro />}
      />
      <main className="mx-auto max-w-md px-4 py-8">
        <div className="space-y-4 rounded-cartao bg-white p-5 shadow-sm">
          <h1 className="text-2xl font-bold">{titulo}</h1>
          {children}
        </div>
      </main>
    </>
  );
}
