// Cifragem dos dados guardados no aparelho (decisão D22; ADR 0008).
//
// Uma chave de dados (AES-256-GCM) cifra formulários, fotos e relatórios. Ela nunca é gravada às claras:
// fica "envolvida" (cifrada) por uma chave derivada do PIN (PBKDF2-HMAC-SHA-512) e, se o aparelho oferecer a extensão
// PRF do WebAuthn, também por uma chave derivada da digital ou do rosto (HKDF-SHA-256). Sem o PIN ou a biometria,
// o conteúdo do IndexedDB é ilegível. PIN errado não abre a chave: a etiqueta de autenticação do GCM não confere.
// Limite conhecido: um PIN de 6 números tem 1 milhão de combinações; quem copiar o banco do aparelho pode testá-las
// todas fora dele. A biometria (segredo de 256 bits) não tem esse limite (ADR 0008).
import { deBase64Url, paraBase64Url } from "@/lib/pin";

/** Iterações do PBKDF2-HMAC-SHA-512 recomendadas pela OWASP (Password Storage Cheat Sheet, conferido em 27/12/2026). */
export const ITERACOES = 220_000;

export type Bytes = Uint8Array<ArrayBuffer>;

/** Chave de dados envolvida, como fica gravada: vetor de inicialização e bytes cifrados, em base64url. */
export interface Envolvida {
  iv: string;
  dados: string;
}

export interface Cifrado {
  iv: Bytes;
  dados: ArrayBuffer;
}

const texto = new TextEncoder();
const leitor = new TextDecoder();

export function aleatorios(n: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));
}

export const novoId = () => crypto.randomUUID();

export async function sha256(dados: ArrayBuffer | Bytes): Promise<string> {
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", dados));
  return Array.from(resumo, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Chave de dados nova. Exportável só para poder ser envolvida de novo (troca de PIN, ativação da biometria). */
export function gerarChaveDados(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

export async function chaveDoPin(pin: string, sal: Bytes, iteracoes = ITERACOES): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", texto.encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-512", salt: sal, iterations: iteracoes },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}

/** Chave derivada do segredo que o autenticador devolve pela extensão PRF (32 bytes). */
export async function chaveDaBiometria(segredo: ArrayBuffer): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", segredo, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: texto.encode("coleta-terra/chave-de-dados") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}

export async function envolver(chave: CryptoKey, envoltoria: CryptoKey): Promise<Envolvida> {
  const iv = aleatorios(12);
  const dados = await crypto.subtle.wrapKey("raw", chave, envoltoria, { name: "AES-GCM", iv });
  return { iv: paraBase64Url(iv), dados: paraBase64Url(dados) };
}

/** A chave de dados, ou null se a envoltória não for a certa (PIN errado, outra digital). */
export async function desenvolver(envolvida: Envolvida, envoltoria: CryptoKey): Promise<CryptoKey | null> {
  try {
    return await crypto.subtle.unwrapKey(
      "raw",
      deBase64Url(envolvida.dados),
      envoltoria,
      { name: "AES-GCM", iv: deBase64Url(envolvida.iv) },
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"],
    );
  } catch {
    return null;
  }
}

/**
 * Os dados autenticados prendem cada conteúdo ao seu lugar (tabela e identificador):
 * trocar o conteúdo cifrado de um registro pelo de outro faz a leitura falhar.
 */
export async function cifrarBytes(chave: CryptoKey, dados: ArrayBuffer | Bytes, lugar: string): Promise<Cifrado> {
  const iv = aleatorios(12);
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: texto.encode(lugar) }, chave, dados);
  return { iv, dados: cifrado };
}

export function decifrarBytes(chave: CryptoKey, c: Cifrado, lugar: string): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: c.iv, additionalData: texto.encode(lugar) }, chave, c.dados);
}

export function cifrar(chave: CryptoKey, valor: unknown, lugar: string): Promise<Cifrado> {
  return cifrarBytes(chave, texto.encode(JSON.stringify(valor)), lugar);
}

export async function decifrar<T>(chave: CryptoKey, c: Cifrado, lugar: string): Promise<T> {
  return JSON.parse(leitor.decode(await decifrarBytes(chave, c, lugar))) as T;
}
