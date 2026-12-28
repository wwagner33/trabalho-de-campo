// Aplicativo de coleta: cifragem local, regras do período, montagem do envio e formato da cópia de segurança.
import { describe, expect, it } from "vitest";
import { aleatorios, chaveDoPin, cifrar, decifrar, desenvolver, envolver, gerarChaveDados, sha256 } from "@/lib/coleta/cifra";
import { escreverCopia, nomeDaCopia, TAMANHO_PARTE } from "@/lib/coleta/copia";
import {
  dentroDoPeriodo,
  dentroDoPrazoDeEnvio,
  dia,
  emLotes,
  midiasDasRespostas,
  montarEnvio,
  motivoParaNaoComecar,
  pedeCopia,
  problemaDoArquivo,
  somarDias,
  textoDaResposta,
} from "@/lib/coleta/regras";
import type { ConteudoFormulario, FormularioLocal, Pacote } from "@/lib/coleta/banco";
import { coalescer, emFila } from "@/lib/coleta/fila";
import { montar } from "./montar";

const ITERACOES_TESTE = 1000; // o aplicativo usa 220 mil; aqui só se confere o comportamento

describe("cifragem local", () => {
  it("o PIN certo abre a chave de dados e o errado não", async () => {
    const dados = await gerarChaveDados();
    const sal = aleatorios(16);
    const envolvida = await envolver(dados, await chaveDoPin("123456", sal, ITERACOES_TESTE));
    expect(await desenvolver(envolvida, await chaveDoPin("654321", sal, ITERACOES_TESTE))).toBeNull();
    const aberta = await desenvolver(envolvida, await chaveDoPin("123456", sal, ITERACOES_TESTE));
    expect(aberta).not.toBeNull();
    const c = await cifrar(dados, { nome: "Sítio Boa Vista" }, "formulario:1");
    expect(await decifrar(aberta!, c, "formulario:1")).toEqual({ nome: "Sítio Boa Vista" });
  });

  it("o conteúdo cifrado não traz o texto e fica preso ao seu lugar", async () => {
    const k = await gerarChaveDados();
    const c = await cifrar(k, { resposta: "Sítio Boa Vista" }, "formulario:a");
    expect(Buffer.from(c.dados).toString("utf8")).not.toContain("Boa Vista");
    await expect(decifrar(k, c, "formulario:b")).rejects.toThrow();
  });

  it("calcula o SHA-256 em hexadecimal", async () => {
    expect(await sha256(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

const PACOTE: Pacote = {
  id: "p1",
  nome: "Pesquisa de teste",
  descricao: "",
  inicio: "2026-12-01",
  fim: "2026-12-20",
  situacao: "em_coleta",
  papel: "campo",
  aceita_novos: true,
  envio_ate: "2026-12-27",
  versao: 1,
  formulario: montar({ secoes: [{ perguntas: [{ variavel: "q01", tipo: "inteiro" }] }] }),
  municipios: [{ codigo: 2303709, nome: "Caucaia" }],
  chave_publica: null,
  ajustes: { limite_pendentes: 100, lembrete_copia_formularios: 20, lembrete_copia_horas: 24 },
};
const em = (iso: string) => new Date(iso);

describe("período da pesquisa (P9)", () => {
  it("conta os dias no horário de Fortaleza", () => {
    expect(dia(em("2026-12-21T02:00:00Z"))).toBe("2026-12-20"); // 23 h do dia 20 em Fortaleza
    expect(somarDias("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("formulário novo só dentro do período", () => {
    expect(motivoParaNaoComecar(PACOTE, em("2026-11-30T15:00:00Z"))).toBe("A coleta começa em 01/12/2026.");
    expect(motivoParaNaoComecar(PACOTE, em("2026-12-10T15:00:00Z"))).toBeNull();
    expect(motivoParaNaoComecar(PACOTE, em("2026-12-21T15:00:00Z"))).toBe("A coleta terminou em 20/12/2026.");
    expect(motivoParaNaoComecar({ ...PACOTE, formulario: null, versao: null }, em("2026-12-10T15:00:00Z"))).toMatch(/não foi publicado/);
  });

  it("finalizar e retificar até o fim; enviar até 7 dias depois", () => {
    expect(dentroDoPeriodo(PACOTE, em("2026-12-21T02:59:00Z"))).toBe(true);
    expect(dentroDoPeriodo(PACOTE, em("2026-12-21T03:01:00Z"))).toBe(false);
    expect(dentroDoPrazoDeEnvio(PACOTE, em("2026-12-27T20:00:00Z"))).toBe(true);
    expect(dentroDoPrazoDeEnvio(PACOTE, em("2026-12-28T12:00:00Z"))).toBe(false);
  });
});

describe("arquivos", () => {
  it("recusa tipo e tamanho fora dos limites, como o servidor", () => {
    expect(problemaDoArquivo("imagem", "image/jpeg", 1000)).toBeNull();
    expect(problemaDoArquivo("imagem", "image/png", 1000)).toBe("A foto tem um tipo de arquivo que não é aceito.");
    expect(problemaDoArquivo("video", "video/mp4", 21 * 1024 * 1024)).toBe("O vídeo passa do limite de 20 MB.");
    expect(problemaDoArquivo("audio", "audio/webm;codecs=opus", 1000)).toBeNull();
    expect(problemaDoArquivo("documento", "application/zip", 1000)).toBe("O anexo tem um tipo de arquivo que não é aceito.");
  });
});

const COM_FOTO = montar({
  secoes: [
    {
      perguntas: [
        { variavel: "q01", tipo: "escolha_unica", opcoes: [{ valor: 1, rotulo: "Sim" }, { valor: 2, rotulo: "Não" }] },
        { variavel: "q02", tipo: "imagem", se: "q01 = 1" },
        { variavel: "q03", tipo: "multipla_escolha", opcoes: [{ valor: 1, rotulo: "A" }, { valor: 2, rotulo: "B" }] },
      ],
    },
  ],
});
const FOTO = "1f0c7a57-1d1b-4c3e-9a55-0d6f0d0f0e01";

describe("montagem do envio", () => {
  it("só declara as mídias citadas por perguntas exibidas", () => {
    expect([...midiasDasRespostas(COM_FOTO, { q01: 1, q02: FOTO }).keys()]).toEqual([FOTO]);
    expect(midiasDasRespostas(COM_FOTO, { q01: 2, q02: FOTO }).size).toBe(0);
  });

  it("leva todas as revisões e as mídias com tamanho e soma", () => {
    const f: FormularioLocal = {
      id: "f1",
      pesquisa_id: "p1",
      situacao: "pendente",
      editando: false,
      criado_em: 0,
      atualizado_em: 0,
      c: { iv: new Uint8Array(12), dados: new ArrayBuffer(0) },
    };
    const revisao = { base_id: null, comentario: "", municipio: 2303709, localidade: "", motivo: null };
    const c: ConteudoFormulario = {
      versao: 1,
      iniciada_em: "2026-12-10T12:00:00.000Z",
      finalizada_em: "2026-12-10T12:10:00.000Z",
      gps: null,
      revisoes: [
        { ...revisao, id: "r1", respostas: { q01: 1, q02: FOTO }, criada_em: "2026-12-10T12:10:00.000Z" },
        { ...revisao, id: "r2", base_id: "r1", motivo: "Corrigido", respostas: { q01: 2 }, criada_em: "2026-12-11T12:00:00.000Z" },
      ],
      recebidas: [],
      edicao: null,
    };
    const midias = new Map([[FOTO, { tamanho: 10, dados: { variavel: "q02", tipo: "imagem" as const, mime: "image/jpeg", nome: "f.jpg", sha256: "ab".repeat(32) } }]]);
    const envio = montarEnvio(f, c, COM_FOTO, midias);
    expect(envio.revisoes.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(envio.midias).toEqual([{ id: FOTO, variavel: "q02", tipo: "imagem", mime: "image/jpeg", tamanho: 10, sha256: "ab".repeat(32) }]);
  });

  it("escreve as respostas para rever", () => {
    const [q01, , q03] = COM_FOTO.secoes[0].perguntas;
    expect(textoDaResposta(q01, 1)).toBe("Sim");
    expect(textoDaResposta(q03, [1, 2])).toBe("A; B");
    expect(textoDaResposta(q03, [])).toBe("Sem resposta");
  });

  it("divide em lotes pelo número de itens e pelo tamanho", () => {
    expect(emLotes([1, 2, 3, 4, 5], 2).map((l) => l.length)).toEqual([2, 2, 1]);
    const grandes = ["a".repeat(600), "b".repeat(600), "c".repeat(600)];
    expect(emLotes(grandes, 50, 1300).map((l) => l.length)).toEqual([2, 1]);
  });
});

describe("lembrete de cópia de segurança (D20)", () => {
  const ajustes = { lembrete_copia_formularios: 3, lembrete_copia_horas: 24 };
  const agora = Date.parse("2026-12-27T12:00:00Z");
  it("lembra com muitos formulários fora da cópia ou com um esperando há muito tempo", () => {
    expect(pedeCopia([], ajustes, agora)).toBe(false);
    expect(pedeCopia([agora - 1000], ajustes, agora)).toBe(false);
    expect(pedeCopia([agora, agora, agora], ajustes, agora)).toBe(true);
    expect(pedeCopia([agora - 25 * 3_600_000], ajustes, agora)).toBe(true);
  });
});

// ----------------------------------------------------------------------------------- cópia de segurança

async function parDeChaves() {
  const par = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["encrypt", "decrypt"],
  );
  const spki = Buffer.from(await crypto.subtle.exportKey("spki", par.publicKey)).toString("base64");
  return { pem: `-----BEGIN PUBLIC KEY-----\n${spki.match(/.{1,64}/g)!.join("\n")}\n-----END PUBLIC KEY-----\n`, privada: par.privateKey };
}

const deB64 = (t: string) => Buffer.from(t.replace(/-/g, "+").replace(/_/g, "/"), "base64");

/** Leitor mínimo, como backend/app/dominio/copia.py: confere o formato que o aplicativo escreve. */
async function abrir(arquivo: Blob, privada: CryptoKey) {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("TDC1");
  const tamanho = new DataView(bytes.buffer).getUint32(4);
  const cabecalho = JSON.parse(new TextDecoder().decode(bytes.slice(8, 8 + tamanho)));
  const chave = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, privada, deB64(cabecalho.chave));
  const aes = await crypto.subtle.importKey("raw", chave, "AES-GCM", false, ["decrypt"]);
  const claro = new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(cabecalho.iv), additionalData: bytes.slice(0, 8 + tamanho) }, aes, bytes.slice(8 + tamanho)),
  );
  expect(await sha256(claro)).toBe(cabecalho.sha256);
  const m = new DataView(claro.buffer).getUint32(0);
  return { cabecalho, manifesto: JSON.parse(new TextDecoder().decode(claro.slice(4, 4 + m))), corpo: claro.slice(4 + m), bruto: bytes };
}

describe("cópia de segurança (TDC1)", () => {
  const origem = { pesquisa_id: "p1", usuario_id: "u1", aparelho_id: "a1" };

  it("só a chave privada da pesquisa abre a cópia", async () => {
    const { pem, privada } = await parDeChaves();
    const foto = new Uint8Array([1, 2, 3, 4, 5]);
    const [arquivo] = await escreverCopia(
      { ...origem, chave_publica: pem },
      { envios: [{ id: "f1", localidade: "Sítio Boa Vista" }], relatorios: [] },
      [{ id: "m1", tamanho: 5, ler: async () => foto.buffer }],
      em("2026-12-27T12:00:00Z"),
    );
    const { cabecalho, manifesto, corpo, bruto } = await abrir(arquivo, privada);
    expect(Buffer.from(bruto).toString("utf8")).not.toContain("Boa Vista");
    expect(cabecalho).toMatchObject({ formato: 1, parte: 1, partes: 1, pesquisa_id: "p1", usuario_id: "u1", aparelho_id: "a1", formularios: 1 });
    expect(manifesto.envios[0].localidade).toBe("Sítio Boa Vista");
    expect(manifesto.midias).toEqual([{ id: "m1", inicio: 0, tamanho: 5 }]);
    expect([...corpo.slice(0, 5)]).toEqual([1, 2, 3, 4, 5]);

    const outra = await parDeChaves();
    await expect(abrir(arquivo, outra.privada)).rejects.toThrow();
  });

  it("alterar o cabeçalho invalida a cópia", async () => {
    const { pem, privada } = await parDeChaves();
    const [arquivo] = await escreverCopia({ ...origem, chave_publica: pem }, { envios: [], relatorios: [] }, []);
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const texto = new TextDecoder().decode(bytes);
    const adulterado = new TextEncoder().encode(texto.replace('"usuario_id":"u1"', '"usuario_id":"u2"'));
    await expect(abrir(new Blob([adulterado]), privada)).rejects.toThrow();
  });

  it("divide em partes de até 50 MB; os formulários vão na primeira", async () => {
    const { pem, privada } = await parDeChaves();
    const grande = (n: number) => ({ id: `m${n}`, tamanho: 26 * 1024 * 1024, ler: async () => new ArrayBuffer(26 * 1024 * 1024) });
    const partes = await escreverCopia({ ...origem, chave_publica: pem }, { envios: [{ id: "f1" }], relatorios: [] }, [grande(1), grande(2)]);
    expect(partes).toHaveLength(2);
    for (const p of partes) expect(p.size).toBeLessThanOrEqual(TAMANHO_PARTE);
    const [um, dois] = [await abrir(partes[0], privada), await abrir(partes[1], privada)];
    expect([um.cabecalho.parte, dois.cabecalho.parte, dois.cabecalho.partes]).toEqual([1, 2, 2]);
    expect(um.cabecalho.copia).toBe(dois.cabecalho.copia);
    expect([um.manifesto.envios.length, dois.manifesto.envios.length]).toEqual([1, 0]);
    expect(dois.manifesto.midias.map((m: { id: string }) => m.id)).toEqual(["m2"]);
  }, 60_000);

  it("dá ao arquivo um nome simples", () => {
    expect(nomeDaCopia("Pesquisa Agrária — Caucaia", em("2026-12-27T15:04:00Z"), 1, 1)).toBe("copia-pesquisa-agraria-caucaia-202612271504.tdc");
    expect(nomeDaCopia("X", em("2026-12-27T15:04:00Z"), 2, 3)).toBe("copia-x-202612271504-parte-2-de-3.tdc");
  });
});

describe("gravação coalescida (o último vence)", () => {
  /** Ocupa a fila serial até a função devolvida ser chamada. */
  async function ocuparFila(): Promise<() => Promise<void>> {
    let soltar!: () => void;
    let comecou!: () => void;
    const inicio = new Promise<void>((r) => (comecou = r));
    const fim = emFila(() => {
      comecou();
      return new Promise<void>((r) => (soltar = r));
    });
    await inicio;
    return async () => {
      soltar();
      await fim;
    };
  }

  it("valores que chegam enquanto a gravação espera viram uma gravação só, com o mais recente", async () => {
    const liberar = await ocuparFila();
    const gravados: [string, number][] = [];
    const gravar = coalescer<number>(async (chave, valor) => void gravados.push([chave, valor]));
    const promessas = [1, 2, 3, 4, 5].map((v) => gravar("f1", v));
    const outra = gravar("f2", 9);
    expect(new Set(promessas).size).toBe(1);
    await liberar();
    await Promise.all([...promessas, outra]);
    expect(gravados).toEqual([
      ["f1", 5],
      ["f2", 9],
    ]);
  });

  it("um valor que chega durante a gravação entra numa gravação nova, depois dela", async () => {
    const gravados: number[] = [];
    let soltar!: () => void;
    let comecou!: () => void;
    const emCurso = new Promise<void>((r) => (comecou = r));
    const gravar = coalescer<number>(async (_, valor) => {
      if (valor === 1) {
        comecou();
        await new Promise<void>((r) => (soltar = r));
      }
      gravados.push(valor);
    });
    const primeira = gravar("f1", 1);
    await emCurso;
    const segunda = gravar("f1", 2);
    expect(segunda).not.toBe(primeira);
    soltar();
    await Promise.all([primeira, segunda]);
    expect(gravados).toEqual([1, 2]);
  });

  it("uma falha chega a todos os pedidos coalescidos e não trava a fila", async () => {
    const gravar = coalescer<number>(async (_, valor) => {
      if (valor === 2) throw new Error("sem espaço");
    });
    const liberar = await ocuparFila();
    const a = gravar("f1", 1);
    const b = gravar("f1", 2);
    await liberar();
    await expect(a).rejects.toThrow("sem espaço");
    await expect(b).rejects.toThrow("sem espaço");
    await expect(gravar("f1", 3)).resolves.toBeUndefined();
  });
});
