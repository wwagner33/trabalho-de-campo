// Sessão (Supabase Auth) e chamadas à API. O navegador nunca consulta o banco: tudo passa por /api/v1.
import { AuthClient } from "@supabase/auth-js";

type Contas = InstanceType<typeof AuthClient>;

export class ErroApi extends Error {
  constructor(
    message: string,
    public situacao: number,
  ) {
    super(message);
  }
}

async function ler(r: Response) {
  if (r.status === 204) return null;
  const corpo = await r.json().catch(() => null);
  if (!r.ok) {
    const detalhe = typeof corpo?.detail === "string" ? corpo.detail : "Algo não funcionou. Tente de novo.";
    throw new ErroApi(detalhe, r.status);
  }
  return corpo;
}

async function pedir(rota: string, opcoes: RequestInit) {
  const r = await fetch(`/api/v1${rota}`, { cache: "no-store", ...opcoes }).catch(() => {
    throw new ErroApi("Sem conexão com o serviço. Confira a internet e tente de novo.", 0);
  });
  return ler(r);
}

let cliente: Promise<Contas> | undefined;

/** Cliente do serviço de contas; endereço e chave pública vêm da API, para não depender do momento do build. */
export function contas(): Promise<Contas> {
  cliente ??= pedir("/configuracao-publica", {})
    .then(
      (c: { supabase_url: string; supabase_chave_publica: string }) =>
        new AuthClient({
          url: `${c.supabase_url}/auth/v1`,
          headers: { apikey: c.supabase_chave_publica },
          storageKey: "tdc-sessao",
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        }),
    )
    .catch((erro) => {
      cliente = undefined; // permite tentar de novo
      throw erro;
    });
  return cliente;
}

/** Chamada com a sessão da pessoa. */
export async function api<T>(rota: string, metodo = "GET", corpo?: unknown): Promise<T> {
  const { data } = await (await contas()).getSession();
  if (!data.session) throw new ErroApi("Entre para continuar.", 401);
  return pedir(rota, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(corpo === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  }) as Promise<T>;
}

/** Chamada sem sessão (links de uso único). */
export function apiAberta<T>(rota: string, corpo: unknown): Promise<T> {
  return pedir(rota, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  }) as Promise<T>;
}

export const mensagem = (erro: unknown) =>
  erro instanceof ErroApi ? erro.message : "Algo não funcionou. Tente de novo.";

export const enderecoAcesso = (codigo: string) => `${window.location.origin}/acesso#${codigo}`;
