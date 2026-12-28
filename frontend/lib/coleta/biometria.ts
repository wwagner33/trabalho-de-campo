// Digital ou rosto como chave (WebAuthn com a extensão PRF; W3C Web Authentication, nível 3, seção 10.1.4).
// O autenticador devolve um segredo de 32 bytes, sempre o mesmo para a mesma credencial e o mesmo sal, e só depois
// de verificar a pessoa. Desse segredo sai a chave que envolve a chave de dados (cifra.ts). Sem a extensão, a
// biometria não é oferecida: uma biometria que só "destrava a tela" não protegeria os dados cifrados.
import { deBase64Url, paraBase64Url } from "@/lib/pin";
import { biometriaDisponivel } from "@/lib/webauthn";
import { aleatorios, type Bytes } from "./cifra";

type ComPrf = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } } };

export { biometriaDisponivel };

function segredo(credencial: PublicKeyCredential): ArrayBuffer | null {
  const resultado = credencial.getClientExtensionResults() as ComPrf;
  return resultado.prf?.results?.first ?? null;
}

function pedirSegredo(credencialId: string, sal: Bytes) {
  return navigator.credentials.get({
    publicKey: {
      challenge: aleatorios(32),
      rpId: window.location.hostname,
      allowCredentials: [{ type: "public-key", id: deBase64Url(credencialId) }],
      userVerification: "required",
      timeout: 60_000,
      extensions: { prf: { eval: { first: sal } } } as AuthenticationExtensionsClientInputs,
    },
  }) as Promise<PublicKeyCredential | null>;
}

/** Cria a credencial e obtém o segredo. null se o aparelho não oferecer PRF. */
export async function criarBiometria(): Promise<{ credencialId: string; sal: string; segredo: ArrayBuffer } | null> {
  const sal = aleatorios(32);
  const credencial = (await navigator.credentials.create({
    publicKey: {
      challenge: aleatorios(32),
      rp: { name: "Coleta Terra", id: window.location.hostname },
      user: { id: aleatorios(16), name: "coletor", displayName: "Equipe de campo" },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
      attestation: "none",
      timeout: 60_000,
      extensions: { prf: { eval: { first: sal } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!credencial) return null;
  const credencialId = paraBase64Url(credencial.rawId);
  const resultado = (credencial.getClientExtensionResults() as ComPrf).prf;
  if (!resultado?.enabled && !resultado?.results?.first) return null;
  // Alguns autenticadores só devolvem o segredo na primeira conferência, não na criação.
  const primeiro = segredo(credencial) ?? (await pedirSegredo(credencialId, sal).then((c) => (c ? segredo(c) : null)));
  return primeiro ? { credencialId, sal: paraBase64Url(sal), segredo: primeiro } : null;
}

export async function lerBiometria(credencialId: string, sal: string): Promise<ArrayBuffer | null> {
  const credencial = await pedirSegredo(credencialId, deBase64Url(sal));
  return credencial ? segredo(credencial) : null;
}
