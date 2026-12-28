"use client";

// Aparelhos habilitados para a coleta. Desligar um aparelho impede que ele envie e encerra a sessão nele;
// com "apagar os dados", o aplicativo apaga o que guardou na próxima vez que se conectar.
import { api } from "@/lib/api";
import { Botao, Erro, useAcao, useDados } from "./ui";

interface Aparelho {
  id: string;
  nome: string;
  plataforma: string;
  habilitado_em: string;
  ultimo_contato: string | null;
  ultima_sincronizacao: string | null;
  revogado_em: string | null;
  apagar_dados: boolean;
}

const quando = (t: string | null) =>
  t ? new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" }) : "nunca";

export function Aparelhos({ rota, dono }: { rota: string; dono?: string }) {
  const { dados, erro, recarregar } = useDados<Aparelho[]>(rota);
  const { ocupado, erro: erroAcao, executar } = useAcao();
  const desligar = (a: Aparelho, apagar: boolean) => {
    const pergunta = apagar
      ? `Desligar "${a.nome}" e apagar os dados guardados nele? Formulários ainda não enviados serão perdidos, a menos que haja cópia de segurança.`
      : `Desligar "${a.nome}"? Ele não poderá mais enviar formulários.`;
    if (!window.confirm(pergunta)) return;
    void executar(() => api(`/coleta/dispositivos/${a.id}?apagar=${apagar}`, "DELETE")).then(recarregar);
  };
  if (!dados) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  if (!dados.length) return <p>{dono ? `${dono} ainda não habilitou aparelhos.` : "Nenhum aparelho habilitado."}</p>;
  return (
    <div className="space-y-3">
      <Erro>{erroAcao}</Erro>
      <ul className="divide-y divide-borda/40" aria-label={dono ? `Aparelhos de ${dono}` : "Meus aparelhos"}>
        {dados.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-semibold">{a.nome}</p>
              <p className="text-sm">
                Habilitado em {quando(a.habilitado_em)} · último envio: {quando(a.ultima_sincronizacao)}
              </p>
              {a.revogado_em && (
                <p className="text-sm font-semibold text-terra-600">
                  ✖ Desligado em {quando(a.revogado_em)}
                  {a.apagar_dados && " · dados apagados ao se conectar"}
                </p>
              )}
            </div>
            {!a.revogado_em && (
              <>
                <Botao tipo="secundario" disabled={ocupado} onClick={() => desligar(a, false)}>
                  Desligar
                </Botao>
                <Botao tipo="secundario" disabled={ocupado} onClick={() => desligar(a, true)}>
                  Desligar e apagar os dados
                </Botao>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
