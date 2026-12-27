// Banco local do aparelho (IndexedDB, via Dexie).
// Na Fase 0 ele guarda apenas dados de teste do aplicativo de prova.
import Dexie, { type EntityTable } from "dexie";

export interface RegistroTeste {
  id?: number;
  criadoEm: number;
  municipio: string;
  respostas: Record<string, unknown>;
}

export interface FotoTeste {
  id?: number;
  criadoEm: number;
  nome: string;
  tipo: string;
  bytesOriginal: number;
  largura: number;
  altura: number;
  // ArrayBuffer em vez de Blob: armazenamento mais confiável no Safari (iOS).
  dados: ArrayBuffer;
}

export interface Evento {
  id?: number;
  tipo: string;
  ts: number;
  detalhes?: Record<string, unknown>;
}

export interface ItemConfig {
  chave: string;
  valor: unknown;
}

class BancoColeta extends Dexie {
  registros!: EntityTable<RegistroTeste, "id">;
  fotos!: EntityTable<FotoTeste, "id">;
  eventos!: EntityTable<Evento, "id">;
  config!: EntityTable<ItemConfig, "chave">;

  constructor() {
    super("trabalho-de-campo");
    this.version(1).stores({
      registros: "++id, criadoEm",
      fotos: "++id, criadoEm",
      eventos: "++id, tipo, ts",
      config: "chave",
    });
  }
}

let instancia: BancoColeta | null = null;

export function banco(): BancoColeta {
  if (!instancia) instancia = new BancoColeta();
  return instancia;
}

export async function lerConfig<T>(chave: string, padrao: T): Promise<T> {
  const item = await banco().config.get(chave);
  return item === undefined ? padrao : (item.valor as T);
}

export async function gravarConfig(chave: string, valor: unknown): Promise<void> {
  await banco().config.put({ chave, valor });
}

export async function registrarEvento(tipo: string, detalhes?: Record<string, unknown>): Promise<void> {
  await banco().eventos.add({ tipo, ts: Date.now(), detalhes });
}

export async function apagarDadosDeTeste(): Promise<void> {
  const b = banco();
  await b.transaction("rw", [b.registros, b.fotos, b.eventos, b.config], async () => {
    await b.registros.clear();
    await b.fotos.clear();
    await b.eventos.clear();
    await b.config.clear();
  });
}
