// Chamadas do aplicativo de coleta: sessão da pessoa e, juntos, o identificador e o segredo do aparelho.
import { api, apiAberta, configuracaoPublica, ErroApi } from "@/lib/api";

export interface Aparelho {
  id: string;
  segredo: string;
  nome: string;
  usuario_id: string;
}

export const DESLIGADO = "Este aparelho foi desligado da plataforma. Fale com a coordenação.";

/** O aparelho foi revogado; apagar diz se a coordenação pediu para apagar os dados guardados nele. */
export class AparelhoDesligado extends Error {
  constructor(public apagar: boolean) {
    super(DESLIGADO);
  }
}

export async function situacaoDoAparelho(a: Aparelho): Promise<{ revogado: boolean; apagar: boolean } | null> {
  return apiAberta<{ revogado: boolean; apagar: boolean }>("/coleta/aparelho/situacao", { id: a.id, segredo: a.segredo }).catch(
    () => null,
  );
}

export async function apiColeta<T>(a: Aparelho, rota: string, metodo = "GET", corpo?: unknown): Promise<T> {
  try {
    return await api<T>(rota, metodo, corpo, { "X-Aparelho": `${a.id}.${a.segredo}` });
  } catch (e) {
    // Aparelho revogado: o servidor encerra também a sessão (401). A situação diz se é preciso apagar os dados.
    if (e instanceof ErroApi && (e.situacao === 410 || e.situacao === 401)) {
      const s = await situacaoDoAparelho(a);
      if (s?.revogado) throw new AparelhoDesligado(s.apagar);
    }
    throw e;
  }
}

let publica: Promise<string> | undefined;

/** Envio direto ao Storage pela URL assinada de uso único (a API só autoriza; plano, seção 5.3). */
export async function enviarAoStorage(url: string, dados: ArrayBuffer, mime: string): Promise<void> {
  publica ??= configuracaoPublica()
    .then((c) => c.supabase_chave_publica)
    .catch((e) => {
      publica = undefined;
      throw e;
    });
  const supabase_chave_publica = await publica;
  const r = await fetch(url, {
    method: "PUT",
    body: new Blob([dados], { type: mime }),
    headers: { "Content-Type": mime, apikey: supabase_chave_publica },
  }).catch(() => {
    throw new ErroApi("Sem conexão com o serviço. Confira a internet e tente de novo.", 0);
  });
  // 409: o arquivo já está lá (um envio anterior chegou, mas a resposta se perdeu). A confirmação confere.
  if (!r.ok && r.status !== 409) throw new ErroApi("O arquivo não foi aceito. Tente de novo.", r.status);
}
