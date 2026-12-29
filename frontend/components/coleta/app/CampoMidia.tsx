"use client";

// Foto (comprimida no aparelho), áudio (gravado no próprio aplicativo) e vídeo (até 20 MB), guardados cifrados.
import { useEffect, useRef, useState } from "react";
import { comprimirImagem, formatarBytes } from "@/lib/imagem";
import { guardarArquivo, urlDoArquivo } from "@/lib/coleta/acoes";
import { LIMITES, problemaDoArquivo, tipoBase } from "@/lib/coleta/regras";
import { chave } from "@/lib/coleta/sessao";
import type { Pergunta } from "@/lib/formulario/esquema";
import { Alerta, Botao } from "./ui";

type Tipo = "imagem" | "audio" | "video";

async function comoEsta(arquivo: File, nome: string, tipo: Tipo) {
  if (arquivo.size > LIMITES[tipo])
    throw new Error(`${nome} tem ${formatarBytes(arquivo.size)} e passa do limite de ${formatarBytes(LIMITES[tipo])}. Grave um mais curto.`);
  return { dados: await arquivo.arrayBuffer(), mime: arquivo.type };
}

/** Estratégia de preparo por tipo: a foto é reduzida no aparelho; áudio e vídeo vão como estão, dentro do limite. */
const PREPARO: Record<Tipo, (arquivo: File) => Promise<{ dados: ArrayBuffer; mime: string }>> = {
  imagem: async (arquivo) => {
    const foto = await comprimirImagem(arquivo);
    return { dados: foto.dados, mime: foto.tipo };
  },
  audio: (arquivo) => comoEsta(arquivo, "O áudio", "audio"),
  video: (arquivo) => comoEsta(arquivo, "O vídeo", "video"),
};

function Previa({ id, tipo }: { id: string; tipo: Tipo }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let endereco: string | undefined;
    let ativo = true;
    void urlDoArquivo(chave(), id).then((r) => {
      endereco = r?.url;
      if (ativo) setUrl(r?.url);
      else if (endereco) URL.revokeObjectURL(endereco);
    });
    return () => {
      ativo = false;
      if (endereco) URL.revokeObjectURL(endereco);
    };
  }, [id]);
  if (!url) return <p className="font-bold">✔ Arquivo guardado neste aparelho (já enviado ou sem prévia).</p>;
  if (tipo === "imagem")
    // eslint-disable-next-line @next/next/no-img-element -- imagem local, decifrada na hora
    return <img src={url} alt="Foto registrada" className="max-h-72 rounded-lg border-2 border-borda" />;
  if (tipo === "audio") return <audio controls src={url} className="w-full" aria-label="Áudio registrado" />;
  return <video controls src={url} className="max-h-72 w-full rounded-lg" aria-label="Vídeo registrado" />;
}

function GravarAudio({ aoGravar }: { aoGravar: (b: Blob) => void }) {
  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [erro, setErro] = useState("");
  const gravador = useRef<MediaRecorder | null>(null);
  const relogio = useRef<number>(0);

  useEffect(() => () => window.clearInterval(relogio.current), []);

  async function comecar() {
    setErro("");
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
      const g = new MediaRecorder(fluxo, tipo ? { mimeType: tipo, audioBitsPerSecond: 32_000 } : undefined);
      const partes: Blob[] = [];
      g.ondataavailable = (e) => e.data.size && partes.push(e.data);
      g.onstop = () => {
        fluxo.getTracks().forEach((t) => t.stop());
        window.clearInterval(relogio.current);
        setGravando(false);
        aoGravar(new Blob(partes, { type: tipoBase(g.mimeType || "audio/webm") }));
      };
      g.start(1000);
      gravador.current = g;
      setSegundos(0);
      setGravando(true);
      relogio.current = window.setInterval(() => setSegundos((s) => s + 1), 1000);
    } catch {
      setErro("Não foi possível usar o microfone. Confira a permissão do aparelho.");
    }
  }

  return (
    <div className="space-y-2">
      {gravando ? (
        <>
          <p role="status" className="text-lg font-bold">
            ● Gravando: {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, "0")}
          </p>
          <Botao onClick={() => gravador.current?.stop()}>Parar a gravação</Botao>
        </>
      ) : (
        <Botao onClick={comecar}>Gravar áudio</Botao>
      )}
      <Alerta>{erro}</Alerta>
    </div>
  );
}

export function CampoMidia({
  formularioId,
  pergunta,
  valor,
  aoMudar,
}: {
  formularioId: string;
  pergunta: Pergunta;
  valor: unknown;
  aoMudar: (v: unknown) => void;
}) {
  const tipo = pergunta.tipo as Tipo;
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

  async function guardar(dados: ArrayBuffer, mime: string, nome: string) {
    const problema = problemaDoArquivo(tipo, mime, dados.byteLength);
    if (problema) throw new Error(problema);
    const id = await guardarArquivo(chave(), formularioId, { variavel: pergunta.variavel, tipo, mime: tipoBase(mime), nome }, dados);
    aoMudar(id);
  }

  async function aoEscolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro("");
    setOcupado(true);
    try {
      const { dados, mime } = await PREPARO[tipo](arquivo);
      await guardar(dados, mime, arquivo.name);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível guardar o arquivo.");
    } finally {
      setOcupado(false);
      if (camera.current) camera.current.value = "";
      if (galeria.current) galeria.current.value = "";
    }
  }

  const aceita = tipo === "imagem" ? "image/*" : tipo === "audio" ? "audio/*" : "video/*";
  const tem = typeof valor === "string";

  return (
    <div className="mt-3 space-y-3">
      {tem && <Previa id={valor as string} tipo={tipo} />}
      {ocupado && <p role="status">Guardando…</p>}
      <div className="flex flex-wrap gap-2">
        {tipo === "audio" ? (
          <GravarAudio
            aoGravar={(b) => {
              setOcupado(true);
              void b
                .arrayBuffer()
                .then((d) => guardar(d, b.type, "audio"))
                .catch((e: Error) => setErro(e.message))
                .finally(() => setOcupado(false));
            }}
          />
        ) : (
          <Botao onClick={() => camera.current?.click()} disabled={ocupado}>
            {tem ? "Trocar" : tipo === "imagem" ? "Tirar foto" : "Gravar vídeo"}
          </Botao>
        )}
        <Botao variante="secundario" onClick={() => galeria.current?.click()} disabled={ocupado}>
          Escolher arquivo
        </Botao>
        {tem && (
          <Botao variante="secundario" onClick={() => aoMudar(undefined)}>
            Remover
          </Botao>
        )}
      </div>
      <input
        ref={camera}
        type="file"
        accept={aceita}
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void aoEscolher(e.target.files?.[0])}
      />
      <input
        ref={galeria}
        type="file"
        accept={aceita}
        className="sr-only"
        tabIndex={-1}
        aria-label={`Escolher arquivo: ${pergunta.enunciado}`}
        onChange={(e) => void aoEscolher(e.target.files?.[0])}
      />
      <Alerta>{erro}</Alerta>
      <p className="text-sm">
        {tipo === "imagem" ? "A foto é reduzida neste aparelho antes de ser guardada." : `Limite: ${formatarBytes(LIMITES[tipo])}.`}
      </p>
    </div>
  );
}
