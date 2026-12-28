// PIN de 6 dígitos para destravar o aplicativo no aparelho.
// O PIN nunca é guardado: guarda-se apenas um resumo derivado por PBKDF2-SHA-256 com sal aleatório.
// Observação: é uma trava de uso, não uma cifragem dos dados (ver plano, seção 6.3.6).

// 600 mil iterações: recomendação da OWASP para PBKDF2-HMAC-SHA-256 (Password Storage Cheat Sheet, 27/12/2026).
// O resumo guarda o próprio número de iterações; PINs criados com o valor antigo continuam válidos.
export const ITERACOES_PADRAO = 600_000;
export const TENTATIVAS_ANTES_DA_PAUSA = 5;
export const PAUSA_MS = 30_000;

export interface PinGuardado {
  sal: string;
  resumo: string;
  iteracoes: number;
}

export function pinValido(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function paraBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function deBase64Url(texto: string): Uint8Array<ArrayBuffer> {
  const normal = texto.replace(/-/g, "+").replace(/_/g, "/");
  const completo = normal + "=".repeat((4 - (normal.length % 4)) % 4);
  const bin = atob(completo);
  const arr = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

async function derivar(pin: string, sal: Uint8Array<ArrayBuffer>, iteracoes: number): Promise<Uint8Array> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes }, chave, 256);
  return new Uint8Array(bits);
}

function iguaisEmTempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}

export async function criarPin(pin: string, iteracoes = ITERACOES_PADRAO): Promise<PinGuardado> {
  if (!pinValido(pin)) throw new Error("O PIN deve ter exatamente 6 dígitos.");
  const sal = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const resumo = await derivar(pin, sal, iteracoes);
  return { sal: paraBase64Url(sal), resumo: paraBase64Url(resumo), iteracoes };
}

export async function conferirPin(pin: string, guardado: PinGuardado): Promise<boolean> {
  if (!pinValido(pin)) return false;
  const resumo = await derivar(pin, deBase64Url(guardado.sal), guardado.iteracoes);
  return iguaisEmTempoConstante(resumo, deBase64Url(guardado.resumo));
}
