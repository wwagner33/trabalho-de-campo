// Desbloqueio por biometria do próprio aparelho (digital ou rosto), via WebAuthn.
// Sem rede, a prova não é conferida por um servidor: funciona como trava de uso (plano, seção 6.3.6).
import { deBase64Url, paraBase64Url } from "./pin";

export async function biometriaDisponivel(): Promise<boolean> {
  try {
    if (typeof window === "undefined" || !window.PublicKeyCredential) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Bit UV (usuário verificado) do campo de flags dos dados do autenticador (byte 32). */
export function usuarioVerificado(dadosAutenticador: ArrayBuffer | Uint8Array): boolean {
  const bytes = dadosAutenticador instanceof Uint8Array ? dadosAutenticador : new Uint8Array(dadosAutenticador);
  if (bytes.length < 33) return false;
  return (bytes[32] & 0x04) !== 0;
}

function aleatorio(tamanho: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(new ArrayBuffer(tamanho)));
}

export async function criarCredencial(): Promise<string> {
  const credencial = (await navigator.credentials.create({
    publicKey: {
      challenge: aleatorio(32),
      rp: { name: "Trabalho de Campo", id: window.location.hostname },
      user: { id: aleatorio(16), name: "coletor", displayName: "Coletor de campo" },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      attestation: "none",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!credencial) throw new Error("O aparelho não criou a credencial.");
  return paraBase64Url(credencial.rawId);
}

export async function conferirBiometria(idCredencial: string): Promise<boolean> {
  const resposta = (await navigator.credentials.get({
    publicKey: {
      challenge: aleatorio(32),
      rpId: window.location.hostname,
      allowCredentials: [{ type: "public-key", id: deBase64Url(idCredencial) }],
      userVerification: "required",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!resposta) return false;
  const assinatura = resposta.response as AuthenticatorAssertionResponse;
  return usuarioVerificado(assinatura.authenticatorData);
}
