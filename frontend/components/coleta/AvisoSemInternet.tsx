"use client";

import { useEffect, useRef } from "react";

/**
 * Aviso que aparece toda vez que o aplicativo abre ou fica sem internet (decisão D21).
 * Explica, em linguagem simples, como não perder os formulários guardados no aparelho.
 * Enquanto durar a falta de internet, uma faixa permite reabrir as orientações.
 */
export function AvisoSemInternet({
  online,
  pendentes,
  teste = false,
}: {
  online: boolean;
  /** Formulários e relatórios guardados que ainda não foram enviados. */
  pendentes?: number;
  /** Aplicativo de teste da Fase 0, que não envia nada. */
  teste?: boolean;
}) {
  const guardados =
    pendentes === undefined || pendentes === 0
      ? null
      : pendentes === 1
        ? "Há 1 item guardado neste aparelho esperando envio."
        : `Há ${pendentes} itens guardados neste aparelho esperando envio.`;
  const janela = useRef<HTMLDialogElement>(null);

  // Abre ao montar sem internet e a cada passagem de "com" para "sem" internet.
  useEffect(() => {
    const d = janela.current;
    if (!d) return;
    if (!online && !d.open) d.showModal();
    if (online && d.open) d.close();
  }, [online]);

  return (
    <>
      {!online && (
        <div className="rounded-cartao border-2 border-sol bg-sol/25 p-3" role="note">
          <p className="font-bold text-terra-900">Sem internet. Os dados ficam guardados neste aparelho.</p>
          {guardados && <p className="text-terra-900">{guardados}</p>}
          <button type="button" onClick={() => janela.current?.showModal()} className="mt-1 min-h-11 font-bold underline">
            Como não perder os dados
          </button>
        </div>
      )}

      <dialog
        ref={janela}
        aria-labelledby="aviso-sem-internet-titulo"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-cartao bg-creme p-0 text-terra-900 shadow-xl backdrop:bg-terra-900/70"
      >
        <div className="h-2 rounded-t-cartao bg-sol" />
        <div className="space-y-4 p-5">
          <h2 id="aviso-sem-internet-titulo" className="text-2xl font-bold">
            Você está sem internet
          </h2>
          <p className="text-lg">Pode continuar o trabalho. Tudo o que você coletar fica guardado neste aparelho.</p>
          {guardados && <p className="rounded-xl bg-white p-3 text-lg font-bold">{guardados}</p>}
          <div>
            <p className="text-lg font-bold">Para não perder os dados:</p>
            <ol className="mt-2 space-y-3">
              <Passo numero={1} titulo="Não limpe os dados do navegador">
                Nem o histórico, nem os dados do site. Isso apaga os formulários guardados.
              </Passo>
              <Passo numero={2} titulo="Não desinstale o aplicativo">
                Espere todos os formulários serem enviados.
              </Passo>
              <Passo numero={3} titulo="Salve uma cópia de segurança">
                Sempre que puder, no botão “Cópia de segurança”.
              </Passo>
              <Passo numero={4} titulo="Quando a internet voltar, abra o aplicativo">
                Os formulários são enviados para a coordenação.
              </Passo>
            </ol>
          </div>
          {teste && (
            <p className="rounded-xl bg-white p-3 text-sm">
              Versão de teste: a cópia de segurança e o envio ficam no aplicativo de coleta.
            </p>
          )}
          <form method="dialog">
            <button
              type="submit"
              autoFocus
              className="min-h-12 w-full rounded-cartao bg-terra-600 px-5 text-lg font-bold text-white hover:bg-terra-700"
            >
              Entendi
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}

function Passo({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-terra-700 font-bold text-white"
      >
        {numero}
      </span>
      <span>
        <span className="block font-bold">{titulo}</span>
        <span className="block">{children}</span>
      </span>
    </li>
  );
}
