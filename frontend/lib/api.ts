// Sessão (Supabase Auth) e chamadas à API. O navegador nunca consulta o banco: tudo passa por /api/v1.
// O cliente do serviço de contas é carregado só quando usado (carga tardia; FOWLER, 2002): fica fora da primeira
// carga da coleta, que precisa abrir rápido em rede móvel (plano, seção 8.4). O service worker guarda o pedaço
// separado como os demais, e ele continua disponível sem internet.
import type { AuthClient } from "@supabase/auth-js";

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

export type ConfiguracaoPublica = { supabase_url: string; supabase_chave_publica: string };

/** Endereço do Supabase e chave pública (publicável), lidos da API. */
export const configuracaoPublica = (): Promise<ConfiguracaoPublica> => pedir("/configuracao-publica", {});

/** Cliente do serviço de contas; endereço e chave pública vêm da API, para não depender do momento do build. */
export function contas(): Promise<Contas> {
  cliente ??= Promise.all([configuracaoPublica(), import("@supabase/auth-js")])
    .then(([c, { AuthClient }]) => {
      const novo = new AuthClient({
        url: `${c.supabase_url}/auth/v1`,
        headers: { apikey: c.supabase_chave_publica },
        storageKey: "tdc-sessao",
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      });
      // Observador (GAMMA et al., 1994): ao sair por qualquer caminho (botão, troca de senha, renovação recusada), a
      // aba esquece as análises guardadas nela (ASVS 5.0, 14.3.1). A sessão do serviço de contas o próprio cliente apaga.
      novo.onAuthStateChange((evento) => {
        if (evento === "SIGNED_OUT") sessionStorage.clear();
      });
      return novo;
    })
    .catch((erro) => {
      cliente = undefined; // permite tentar de novo
      throw erro;
    });
  return cliente;
}

async function token(): Promise<string> {
  const { data } = await (await contas()).getSession();
  if (!data.session) throw new ErroApi("Entre para continuar.", 401);
  return data.session.access_token;
}

/** Chamada com a sessão da pessoa. */
export async function api<T>(rota: string, metodo = "GET", corpo?: unknown, cabecalhos: Record<string, string> = {}): Promise<T> {
  return pedir(rota, {
    method: metodo,
    headers: {
      ...cabecalhos,
      Authorization: `Bearer ${await token()}`,
      ...(corpo === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  }) as Promise<T>;
}

/**
 * Baixa um arquivo da API (com a sessão) e o entrega ao navegador com o nome indicado pelo servidor. Com corpo, o
 * pedido é um POST em JSON (exportação e relatório da análise).
 */
export async function baixar(rota: string, corpo?: unknown): Promise<void> {
  const r = await fetch(`/api/v1${rota}`, {
    cache: "no-store",
    method: corpo === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${await token()}`,
      ...(corpo === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  }).catch(() => {
    throw new ErroApi("Sem conexão com o serviço. Confira a internet e tente de novo.", 0);
  });
  if (!r.ok) await ler(r);
  const nome = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "arquivo";
  const endereco = URL.createObjectURL(await r.blob());
  const link = Object.assign(document.createElement("a"), { href: endereco, download: nome });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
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
