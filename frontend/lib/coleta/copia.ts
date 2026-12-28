// Cópia de segurança (D20). Gêmeo do leitor em backend/app/dominio/copia.py; o formato está descrito lá.
//
// "TDC1" | tamanho do cabeçalho (4 bytes) | cabeçalho (JSON) | conteúdo cifrado (AES-256-GCM)
// A chave do conteúdo vai no cabeçalho cifrada com a chave pública da pesquisa (RSA-OAEP, SHA-256): o aparelho
// escreve a cópia, mas não consegue lê-la; só o servidor, com a chave privada, a abre.
// Cada parte tem até 50 MB (limite por arquivo do Storage no plano gratuito). A primeira leva todos os formulários
// e relatórios; as mídias que não couberem vão nas partes seguintes, que devem ser importadas depois da primeira.
import { paraBase64Url } from "@/lib/pin";
import { aleatorios, novoId, sha256, type Bytes } from "./cifra";

export const TAMANHO_PARTE = 50 * 1024 * 1024;
const FOLGA = 256 * 1024; // cabeçalho, manifesto e etiqueta do GCM

export interface MidiaDaCopia {
  id: string;
  tamanho: number;
  ler: () => Promise<ArrayBuffer | null>;
}

export interface Origem {
  pesquisa_id: string;
  usuario_id: string;
  aparelho_id: string;
  chave_publica: string;
}

async function importarPublica(pem: string): Promise<CryptoKey> {
  const base64 = pem.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("spki", der, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
}

function numero(n: number): Bytes {
  const b = new Uint8Array(new ArrayBuffer(4));
  new DataView(b.buffer).setUint32(0, n);
  return b;
}

function juntar(partes: (Bytes | ArrayBuffer)[]): Bytes {
  const total = partes.reduce((s, p) => s + p.byteLength, 0);
  const saida = new Uint8Array(new ArrayBuffer(total));
  let i = 0;
  for (const p of partes) {
    saida.set(p instanceof Uint8Array ? p : new Uint8Array(p), i);
    i += p.byteLength;
  }
  return saida;
}

/** Uma parte: manifesto e mídias, cifrados. */
async function escreverParte(
  publica: CryptoKey,
  base: Record<string, unknown>,
  manifesto: Record<string, unknown>,
  midias: { id: string; dados: ArrayBuffer }[],
): Promise<Blob> {
  const itens: { id: string; inicio: number; tamanho: number }[] = [];
  let inicio = 0;
  for (const m of midias) {
    itens.push({ id: m.id, inicio, tamanho: m.dados.byteLength });
    inicio += m.dados.byteLength;
  }
  const texto = new TextEncoder().encode(JSON.stringify({ ...manifesto, midias: itens }));
  const claro = juntar([numero(texto.byteLength), texto, ...midias.map((m) => m.dados)]);
  const bruta = aleatorios(32);
  const chave = await crypto.subtle.importKey("raw", bruta, "AES-GCM", false, ["encrypt"]);
  const iv = aleatorios(12);
  const cabecalho = {
    ...base,
    formato: 1,
    chave: paraBase64Url(await crypto.subtle.encrypt({ name: "RSA-OAEP" }, publica, bruta)),
    iv: paraBase64Url(iv),
    sha256: await sha256(claro),
  };
  bruta.fill(0);
  const json = new TextEncoder().encode(JSON.stringify(cabecalho));
  const autenticados = juntar([new TextEncoder().encode("TDC1"), numero(json.byteLength), json]);
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: autenticados }, chave, claro);
  return new Blob([autenticados, cifrado], { type: "application/octet-stream" });
}

/**
 * Escreve a cópia de uma pesquisa. Devolve as partes, na ordem em que devem ser importadas.
 * Mídias cujos bytes já saíram do aparelho (enviadas e confirmadas) ficam de fora: o servidor já as tem.
 */
export async function escreverCopia(
  origem: Origem,
  manifesto: { envios: unknown[]; relatorios: unknown[] },
  midias: MidiaDaCopia[],
  agora = new Date(),
): Promise<Blob[]> {
  const publica = await importarPublica(origem.chave_publica);
  const json = new TextEncoder().encode(JSON.stringify(manifesto)).byteLength;
  // Distribui as mídias pelas partes sem passar do limite.
  const grupos: MidiaDaCopia[][] = [[]];
  let ocupado = json + FOLGA;
  for (const m of midias) {
    if (m.tamanho + FOLGA > TAMANHO_PARTE) continue; // não acontece: os limites por arquivo são menores
    if (ocupado + m.tamanho > TAMANHO_PARTE) {
      grupos.push([]);
      ocupado = FOLGA;
    }
    grupos[grupos.length - 1].push(m);
    ocupado += m.tamanho;
  }
  const copia = novoId();
  const partes: Blob[] = [];
  for (let i = 0; i < grupos.length; i++) {
    const lidas: { id: string; dados: ArrayBuffer }[] = [];
    for (const m of grupos[i]) {
      const dados = await m.ler();
      if (dados) lidas.push({ id: m.id, dados });
    }
    const base = {
      copia,
      parte: i + 1,
      partes: grupos.length,
      pesquisa_id: origem.pesquisa_id,
      usuario_id: origem.usuario_id,
      aparelho_id: origem.aparelho_id,
      criada_em: agora.toISOString(),
      formularios: manifesto.envios.length,
    };
    const conteudo = i === 0 ? manifesto : { envios: [], relatorios: [] };
    partes.push(await escreverParte(publica, base, conteudo, lidas));
  }
  return partes;
}

/** Nome do arquivo: pesquisa, data e parte, sem acentos nem espaços. */
export function nomeDaCopia(nomePesquisa: string, agora: Date, parte: number, partes: number): string {
  const simples = nomePesquisa
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40);
  const quando = agora.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return `copia-${simples || "pesquisa"}-${quando}${partes > 1 ? `-parte-${parte}-de-${partes}` : ""}.tdc`;
}
