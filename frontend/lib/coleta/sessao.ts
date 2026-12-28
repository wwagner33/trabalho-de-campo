// Trava do aplicativo de coleta: a chave de dados só existe na memória enquanto o aplicativo está desbloqueado.
// Bloqueia sozinho depois de 5 minutos sem uso, também quando o aplicativo volta do segundo plano.
import { useSyncExternalStore } from "react";
import { deBase64Url, paraBase64Url, pinValido } from "@/lib/pin";
import { criarBiometria, lerBiometria } from "./biometria";
import { aleatorios, chaveDaBiometria, chaveDoPin, desenvolver, envolver, gerarChaveDados, ITERACOES } from "./cifra";
import { gravarConfig, lerConfig, type Trava } from "./banco";

export const BLOQUEIO_MS = 5 * 60_000;
export const TENTATIVAS = 5;
export const PAUSA_MS = 30_000;

let chaveAtual: CryptoKey | null = null;
let ultimoUso = Date.now();
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((o) => o());

export function chave(): CryptoKey {
  if (!chaveAtual) throw new Error("Aplicativo bloqueado.");
  return chaveAtual;
}

export const desbloqueado = () => chaveAtual !== null;

function abrir(k: CryptoKey) {
  chaveAtual = k;
  ultimoUso = Date.now();
  avisar();
}

export function bloquear() {
  if (!chaveAtual) return;
  chaveAtual = null;
  avisar();
}

export function useDesbloqueado(): boolean {
  return useSyncExternalStore(
    (o) => {
      ouvintes.add(o);
      return () => ouvintes.delete(o);
    },
    desbloqueado,
    () => false,
  );
}

/** Liga o bloqueio automático; devolve a função que o desliga. */
export function vigiarUso(limite = BLOQUEIO_MS): () => void {
  const tocar = () => {
    if (Date.now() - ultimoUso > limite) bloquear();
    else ultimoUso = Date.now();
  };
  const conferir = () => {
    if (Date.now() - ultimoUso > limite) bloquear();
  };
  const eventos = ["pointerdown", "keydown", "input"] as const;
  eventos.forEach((e) => window.addEventListener(e, tocar, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", conferir);
  const relogio = window.setInterval(conferir, 15_000);
  return () => {
    eventos.forEach((e) => window.removeEventListener(e, tocar, { capture: true }));
    document.removeEventListener("visibilitychange", conferir);
    window.clearInterval(relogio);
  };
}

// --------------------------------------------------------------------------------------------- PIN e biometria

export const lerTrava = () => lerConfig<Trava>("trava");

/** Cria a chave de dados e a trava pelo PIN. A chave fica aberta: o aplicativo segue desbloqueado. */
export async function criarTrava(pin: string): Promise<Trava> {
  if (!pinValido(pin)) throw new Error("O PIN deve ter 6 números.");
  const sal = aleatorios(16);
  const dados = await gerarChaveDados();
  const trava: Trava = { sal: paraBase64Url(sal), iteracoes: ITERACOES, pin: await envolver(dados, await chaveDoPin(pin, sal)) };
  await gravarConfig("trava", trava);
  abrir(dados);
  return trava;
}

/** Acrescenta a digital ou o rosto. false se o aparelho não oferecer a extensão PRF. */
export async function ativarBiometria(): Promise<boolean> {
  const trava = await lerTrava();
  if (!trava) return false;
  const nova = await criarBiometria();
  if (!nova) return false;
  const envoltoria = await chaveDaBiometria(nova.segredo);
  trava.biometria = { credencialId: nova.credencialId, sal: nova.sal, chave: await envolver(chave(), envoltoria) };
  await gravarConfig("trava", trava);
  return true;
}

export async function desligarBiometria(): Promise<void> {
  const trava = await lerTrava();
  if (!trava) return;
  delete trava.biometria;
  await gravarConfig("trava", trava);
}

interface Tentativas {
  erros: number;
  pausa_ate: number;
}

export type ResultadoPin = { ok: true } | { ok: false; restantes: number; pausa_ate: number };

/** Confere o PIN abrindo a chave. As tentativas ficam gravadas: recarregar a página não zera a contagem. */
export async function desbloquearComPin(pin: string): Promise<ResultadoPin> {
  const trava = await lerTrava();
  const t = (await lerConfig<Tentativas>("tentativas")) ?? { erros: 0, pausa_ate: 0 };
  if (Date.now() < t.pausa_ate) return { ok: false, restantes: 0, pausa_ate: t.pausa_ate };
  const k = trava && pinValido(pin) ? await desenvolver(trava.pin, await chaveDoPin(pin, deBase64Url(trava.sal), trava.iteracoes)) : null;
  if (k) {
    await gravarConfig("tentativas", { erros: 0, pausa_ate: 0 });
    abrir(k);
    return { ok: true };
  }
  const erros = t.erros + 1;
  const pausa = erros >= TENTATIVAS;
  const novo = { erros: pausa ? 0 : erros, pausa_ate: pausa ? Date.now() + PAUSA_MS : 0 };
  await gravarConfig("tentativas", novo);
  return { ok: false, restantes: pausa ? 0 : TENTATIVAS - erros, pausa_ate: novo.pausa_ate };
}

export async function desbloquearComBiometria(): Promise<boolean> {
  const trava = await lerTrava();
  if (!trava?.biometria) return false;
  const segredo = await lerBiometria(trava.biometria.credencialId, trava.biometria.sal).catch(() => null);
  if (!segredo) return false;
  const k = await desenvolver(trava.biometria.chave, await chaveDaBiometria(segredo));
  if (k) abrir(k);
  return Boolean(k);
}

/** Troca o PIN mantendo a chave de dados (nada precisa ser cifrado de novo). */
export async function trocarPin(novo: string): Promise<void> {
  const trava = await lerTrava();
  if (!trava || !pinValido(novo)) throw new Error("O PIN deve ter 6 números.");
  const sal = aleatorios(16);
  trava.sal = paraBase64Url(sal);
  trava.iteracoes = ITERACOES;
  trava.pin = await envolver(chave(), await chaveDoPin(novo, sal));
  await gravarConfig("trava", trava);
}
