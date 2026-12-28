"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Cabecalho } from "@/components/Cabecalho";
import { ControleTamanhoLetra } from "@/components/TamanhoLetra";
import { apagarDadosDeTeste, banco, gravarConfig, lerConfig, registrarEvento } from "@/lib/banco";
import { dataHora, estaInstalado, plataformaAtual, type Plataforma } from "@/lib/aparelho";
import { comprimirImagem, formatarBytes } from "@/lib/imagem";
import {
  contarConcluidos,
  META_FORMULARIOS,
  META_FOTOS,
  montarRelatorio,
  TESTES,
  type IdTeste,
  type Resultado,
  type Resultados,
  type Situacao,
} from "@/lib/testes-aparelho";
import { AvisoSemInternet } from "./AvisoSemInternet";
import { Botao, CartaoTeste } from "./CartaoTeste";
import { ConfigurarProtecao, type ConfigTrava } from "./Protecao";
import { Trava, type MetodoDesbloqueio } from "./Trava";

const VERSAO = "0.1.0 (Fase 0)";

interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface Marcador {
  ts: number;
  registros: number;
  fotos: number;
}

interface Contagens {
  registros: number;
  fotos: number;
  bytesFotos: number;
  bytesOriginais: number;
}

function assinarConexao(aviso: () => void) {
  window.addEventListener("online", aviso);
  window.addEventListener("offline", aviso);
  return () => {
    window.removeEventListener("online", aviso);
    window.removeEventListener("offline", aviso);
  };
}

function useConexao(): boolean {
  return useSyncExternalStore(assinarConexao, () => navigator.onLine, () => true);
}

function mensagem(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function contar(): Promise<Contagens> {
  const b = banco();
  const fotos = await b.fotos.toArray();
  return {
    registros: await b.registros.count(),
    fotos: fotos.length,
    bytesFotos: fotos.reduce((s, f) => s + (f.dados?.byteLength ?? 0), 0),
    bytesOriginais: fotos.reduce((s, f) => s + f.bytesOriginal, 0),
  };
}

export default function AppColeta() {
  const online = useConexao();
  const [carregado, setCarregado] = useState(false);
  const [erroFatal, setErroFatal] = useState("");
  const [trava, setTrava] = useState<ConfigTrava | null>(null);
  const [desbloqueado, setDesbloqueado] = useState(false);
  const blocoProtecao = useRef<HTMLDivElement>(null);
  const [configurando, setConfigurando] = useState(false);
  const [resultados, setResultados] = useState<Resultados>({});
  const [contagens, setContagens] = useState<Contagens>({ registros: 0, fotos: 0, bytesFotos: 0, bytesOriginais: 0 });
  const [miniaturas, setMiniaturas] = useState<string[]>([]);
  const [marcador, setMarcador] = useState<Marcador | null>(null);
  const [instalado, setInstalado] = useState(false);
  const [plataforma, setPlataforma] = useState<Plataforma>("outro");
  const [ocupado, setOcupado] = useState<IdTeste | null>(null);
  const [eventoInstalacao, setEventoInstalacao] = useState<EventoInstalacao | null>(null);
  const [aviso, setAviso] = useState("");
  const [textoRelatorio, setTextoRelatorio] = useState("");

  const resultadosRef = useRef<Resultados>({});
  const urlsRef = useRef<string[]>([]);
  const entradaCamera = useRef<HTMLInputElement>(null);
  const entradaGaleria = useRef<HTMLInputElement>(null);

  const salvar = useCallback(async (id: IdTeste, situacao: Situacao, detalhe: string) => {
    const novo: Resultados = { ...resultadosRef.current, [id]: { situacao, detalhe, quando: Date.now() } satisfies Resultado };
    resultadosRef.current = novo;
    setResultados(novo);
    await gravarConfig("resultados", novo);
  }, []);

  const atualizarFotos = useCallback(async () => {
    const c = await contar();
    setContagens(c);
    const ultimas = await banco().fotos.orderBy("criadoEm").reverse().limit(META_FOTOS).toArray();
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = ultimas.map((f) => URL.createObjectURL(new Blob([f.dados], { type: f.tipo })));
    setMiniaturas(urlsRef.current);
    return c;
  }, []);

  // Abertura: lê o estado guardado e registra automaticamente os testes 1 e 2.
  useEffect(() => {
    let cancelado = false;
    (async () => {
      const [t, r, m] = await Promise.all([
        lerConfig<ConfigTrava | null>("trava", null),
        lerConfig<Resultados>("resultados", {}),
        lerConfig<Marcador | null>("marcador_reinicio", null),
      ]);
      const inst = estaInstalado();
      const novo: Resultados = { ...r };
      if (inst) novo.instalado = { situacao: "ok", quando: Date.now(), detalhe: "Aberto pelo ícone da tela inicial." };
      if (!navigator.onLine) {
        novo.sem_rede = {
          situacao: "ok",
          quando: Date.now(),
          detalhe: `Aberto sem internet ${inst ? "pelo ícone da tela inicial" : "no navegador"}.`,
        };
        await registrarEvento("abertura_sem_rede", { instalado: inst, controlado: Boolean(navigator.serviceWorker?.controller) });
      }
      await gravarConfig("resultados", novo);
      if (cancelado) return;
      resultadosRef.current = novo;
      setResultados(novo);
      setTrava(t);
      setMarcador(m);
      setInstalado(inst);
      setPlataforma(plataformaAtual());
      await atualizarFotos();
      if (!cancelado) setCarregado(true);
    })().catch((e) => {
      if (!cancelado) setErroFatal(mensagem(e));
    });
    return () => {
      cancelado = true;
    };
  }, [atualizarFotos]);

  useEffect(() => {
    const aoOferecer = (e: Event) => {
      e.preventDefault();
      setEventoInstalacao(e as EventoInstalacao);
    };
    window.addEventListener("beforeinstallprompt", aoOferecer);
    return () => window.removeEventListener("beforeinstallprompt", aoOferecer);
  }, []);

  useEffect(() => () => urlsRef.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function instalar() {
    if (!eventoInstalacao) return;
    await eventoInstalacao.prompt();
    await eventoInstalacao.userChoice;
    setEventoInstalacao(null);
  }

  async function aoDesbloquear(metodo: MetodoDesbloqueio) {
    setDesbloqueado(true);
    const nome = metodo === "biometria" ? "digital ou rosto" : "PIN";
    if (!navigator.onLine) await salvar("desbloqueio", "ok", `Desbloqueado com ${nome}, sem internet.`);
    else if (resultadosRef.current.desbloqueio?.situacao !== "ok")
      await salvar("desbloqueio", "atencao", `Desbloqueado com ${nome}, mas com internet. Repita em modo avião.`);
  }

  async function guardarPin(config: ConfigTrava) {
    await gravarConfig("trava", config);
    setTrava(config);
    setDesbloqueado(true);
  }

  // O formulário do PIN fica no alto da tela; o cartão 6 leva a pessoa até ele.
  function abrirProtecao() {
    setConfigurando(true);
    requestAnimationFrame(() => blocoProtecao.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function aoProteger(config: ConfigTrava) {
    await gravarConfig("trava", config);
    setTrava(config);
    setDesbloqueado(true);
    setConfigurando(false);
    setAviso(config.credencialId ? "Proteção ativada com PIN e digital ou rosto." : "Proteção ativada com PIN.");
  }

  async function recomecar() {
    await apagarDadosDeTeste();
    resultadosRef.current = {};
    setResultados({});
    setTrava(null);
    setMarcador(null);
    setDesbloqueado(false);
    setAviso("");
    setTextoRelatorio("");
    await atualizarFotos();
  }

  async function testarFormularios() {
    setOcupado("formularios");
    try {
      const t0 = performance.now();
      const municipios = ["Caucaia", "Brejo Santo", "Maranguape"];
      const novos = Array.from({ length: META_FORMULARIOS }, (_, i) => ({
        criadoEm: Date.now(),
        municipio: municipios[i % municipios.length],
        respostas: { q01: `Pessoa fictícia ${i + 1}`, q03: 18 + (i % 60), q10: i % 2 === 0 ? 1 : 2, q13: [1, 3], q14: (i % 5) + 1 },
      }));
      const ids = await banco().registros.bulkAdd(novos, { allKeys: true });
      const lidos = await banco().registros.bulkGet(ids);
      const conferidos = lidos.filter((r, i) => r?.respostas.q01 === novos[i].respostas.q01).length;
      const ms = Math.round(performance.now() - t0);
      const c = await atualizarFotos();
      if (conferidos === META_FORMULARIOS)
        await salvar("formularios", "ok", `${META_FORMULARIOS} formulários gravados e conferidos em ${ms} ms. Total no aparelho: ${c.registros}.`);
      else await salvar("formularios", "falha", `Só ${conferidos} de ${META_FORMULARIOS} formulários foram conferidos.`);
    } catch (e) {
      await salvar("formularios", "falha", `Erro ao gravar: ${mensagem(e)}`);
    } finally {
      setOcupado(null);
    }
  }

  async function adicionarFotos(lista: FileList | null) {
    if (!lista?.length) return;
    setOcupado("fotos");
    let erros = 0;
    for (const arquivo of Array.from(lista)) {
      try {
        const img = await comprimirImagem(arquivo);
        await banco().fotos.add({
          criadoEm: Date.now(),
          nome: arquivo.name,
          tipo: img.tipo,
          bytesOriginal: arquivo.size,
          largura: img.largura,
          altura: img.altura,
          dados: img.dados,
        });
      } catch {
        erros++;
      }
    }
    try {
      const c = await atualizarFotos();
      let maiorLado = 0;
      await banco().fotos.each((f) => {
        maiorLado = Math.max(maiorLado, f.largura, f.altura);
      });
      const resumo = `${c.fotos} de ${META_FOTOS} fotos guardadas (${formatarBytes(c.bytesFotos)}; originais com ${formatarBytes(c.bytesOriginais)}; maior lado ${maiorLado} px).`;
      const problema = erros ? ` ${erros} foto(s) não puderam ser guardadas.` : "";
      await salvar("fotos", c.fotos >= META_FOTOS && !erros ? "ok" : erros ? "atencao" : "pendente", resumo + problema);
    } finally {
      setOcupado(null);
      if (entradaCamera.current) entradaCamera.current.value = "";
      if (entradaGaleria.current) entradaGaleria.current.value = "";
    }
  }

  function obterLocalizacao() {
    if (!("geolocation" in navigator)) {
      void salvar("gps", "falha", "Este aparelho não oferece localização.");
      return;
    }
    setOcupado("gps");
    const semRede = !navigator.onLine;
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const { latitude, longitude, accuracy } = p.coords;
        const texto = `Latitude ${latitude.toFixed(5)}, longitude ${longitude.toFixed(5)}, precisão de ${Math.round(accuracy)} m`;
        if (semRede) await salvar("gps", "ok", `${texto}. Obtida sem internet.`);
        else await salvar("gps", "atencao", `${texto}. Obtida com internet: repita em modo avião.`);
        setOcupado(null);
      },
      async (erro) => {
        const texto =
          erro.code === erro.PERMISSION_DENIED
            ? "A permissão de localização foi negada. Libere a localização para este aplicativo nas configurações do aparelho."
            : erro.code === erro.TIMEOUT
              ? "O GPS demorou demais. Vá para um local aberto e tente de novo."
              : "A localização não está disponível agora. Tente de novo em um local aberto.";
        await salvar("gps", "falha", texto);
        setOcupado(null);
      },
      { enableHighAccuracy: true, timeout: 120_000, maximumAge: 0 },
    );
  }

  async function marcarReinicio() {
    const c = await contar();
    const m: Marcador = { ts: Date.now(), registros: c.registros, fotos: c.fotos };
    await gravarConfig("marcador_reinicio", m);
    setMarcador(m);
    await salvar("reinicio", "atencao", `Marcado em ${dataHora(m.ts)} com ${m.registros} formulários e ${m.fotos} fotos. Agora reinicie o aparelho e abra o aplicativo.`);
  }

  async function conferirReinicio() {
    if (!marcador) return;
    const c = await contar();
    if (c.registros >= marcador.registros && c.fotos >= marcador.fotos)
      await salvar("reinicio", "ok", `Depois de reiniciar, continuam guardados ${c.registros} formulários e ${c.fotos} fotos.`);
    else await salvar("reinicio", "falha", `Faltam dados: antes ${marcador.registros} formulários e ${marcador.fotos} fotos; agora ${c.registros} e ${c.fotos}.`);
  }

  async function verificarArmazenamento() {
    setOcupado("armazenamento");
    try {
      if (!navigator.storage?.persist) {
        await salvar("armazenamento", "atencao", "Este navegador não informa se os dados estão protegidos.");
        return;
      }
      const protegido = (await navigator.storage.persisted()) || (await navigator.storage.persist());
      const est = await navigator.storage.estimate();
      const espaco = ` Em uso: ${formatarBytes(est.usage ?? 0)} de ${formatarBytes(est.quota ?? 0)}.`;
      if (protegido) await salvar("armazenamento", "ok", `O aparelho confirmou que não apagará os dados sozinho.${espaco}`);
      else if (plataforma === "ios" && instalado)
        await salvar("armazenamento", "ok", `No iPhone/iPad, abrir pelo ícone da tela inicial já protege os dados.${espaco}`);
      else await salvar("armazenamento", "atencao", `O aparelho não confirmou a proteção. Instale o aplicativo e tente de novo.${espaco}`);
    } catch (e) {
      await salvar("armazenamento", "falha", `Erro ao verificar: ${mensagem(e)}`);
    } finally {
      setOcupado(null);
    }
  }

  async function compartilhar() {
    setAviso("");
    const texto = montarRelatorio({ geradoEm: Date.now(), userAgent: navigator.userAgent, plataforma, instalado, resultados, versao: VERSAO });
    if (navigator.share) {
      try {
        await navigator.share({ title: "Teste do aparelho", text: texto });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(texto);
      setAviso("Resultado copiado. Cole em uma mensagem para enviar.");
    } catch {
      setTextoRelatorio(texto);
    }
  }

  async function apagar() {
    if (window.confirm("Apagar a proteção, os formulários e as fotos de teste deste aparelho?")) {
      await recomecar();
      setAviso("Dados de teste apagados.");
    }
  }

  if (erroFatal)
    return (
      <>
        <Cabecalho titulo="Coleta em campo" />
        <main className="mx-auto max-w-3xl px-4 py-8">
          <h1 className="text-2xl font-bold">Não foi possível abrir os dados do aparelho</h1>
          <p className="mt-2">Detalhe técnico: {erroFatal}</p>
        </main>
      </>
    );

  if (!carregado)
    return (
      <>
        <Cabecalho titulo="Coleta em campo" />
        <main className="mx-auto max-w-3xl px-4 py-8" aria-busy="true">
          <p className="text-lg">Abrindo…</p>
        </main>
      </>
    );

  if (trava && !desbloqueado) return <Trava config={trava} aoDesbloquear={aoDesbloquear} aoEsquecer={recomecar} />;

  const concluidos = contarConcluidos(resultados);

  function acoes(id: IdTeste): React.ReactNode {
    switch (id) {
      case "instalado":
        return eventoInstalacao && !instalado ? <Botao onClick={instalar}>Instalar o aplicativo</Botao> : null;
      case "formularios":
        return (
          <Botao onClick={testarFormularios} disabled={ocupado === "formularios"}>
            {ocupado === "formularios" ? "Gravando…" : "Guardar 100 formulários"}
          </Botao>
        );
      case "fotos":
        return (
          <>
            <Botao onClick={() => entradaCamera.current?.click()} disabled={ocupado === "fotos"}>Tirar foto</Botao>
            <Botao variante="secundario" onClick={() => entradaGaleria.current?.click()} disabled={ocupado === "fotos"}>
              Escolher da galeria
            </Botao>
            <input ref={entradaCamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => adicionarFotos(e.target.files)} />
            <input ref={entradaGaleria} type="file" accept="image/*" multiple hidden onChange={(e) => adicionarFotos(e.target.files)} />
            {ocupado === "fotos" && <p role="status" className="w-full">Guardando fotos…</p>}
            {miniaturas.length > 0 && (
              <div className="grid w-full grid-cols-5 gap-1" aria-label={`${contagens.fotos} fotos guardadas`}>
                {miniaturas.map((u, i) => (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura local (blob:), sem otimização de imagem
                  <img key={u} src={u} alt={`Foto de teste ${i + 1}`} className="aspect-square w-full rounded-md object-cover" />
                ))}
              </div>
            )}
          </>
        );
      case "gps":
        return (
          <Botao onClick={obterLocalizacao} disabled={ocupado === "gps"}>
            {ocupado === "gps" ? "Buscando o sinal do GPS…" : "Obter localização"}
          </Botao>
        );
      case "desbloqueio":
        return trava ? (
          <Botao
            onClick={() => {
              setConfigurando(false);
              setDesbloqueado(false);
            }}
          >
            Bloquear agora
          </Botao>
        ) : (
          <Botao variante="secundario" onClick={abrirProtecao}>Proteger o aplicativo primeiro</Botao>
        );
      case "reinicio":
        return (
          <>
            <Botao onClick={marcarReinicio}>Marcar antes de reiniciar</Botao>
            {marcador && (
              <Botao variante="secundario" onClick={conferirReinicio}>Já reiniciei: conferir</Botao>
            )}
          </>
        );
      case "armazenamento":
        return (
          <Botao onClick={verificarArmazenamento} disabled={ocupado === "armazenamento"}>Verificar armazenamento</Botao>
        );
      default:
        return null;
    }
  }

  return (
    <>
      <Cabecalho titulo="Coleta em campo" subtitulo="Teste do aparelho · Fase 0" direita={<SeloConexao online={online} />} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold">Use somente dados fictícios.</p>
          <ControleTamanhoLetra />
        </div>

        <p className="text-lg">
          Nesta fase, o aplicativo é esta <strong>tela de teste</strong>: cada cartão, de 1 a 8, confere uma função que a coleta vai
          usar no campo.
        </p>

        <AvisoSemInternet online={online} teste />

        {aviso && (
          <p role="status" className="rounded-cartao bg-verde/15 p-3 font-bold text-verde-texto">
            {aviso}
          </p>
        )}

        {(!instalado || !trava || configurando) && (
          <section aria-labelledby="antes" className="space-y-3">
            <h2 id="antes" className="text-xl font-bold">Antes de ir a campo</h2>
            {!instalado && <Instalacao plataforma={plataforma} podeInstalar={Boolean(eventoInstalacao)} aoInstalar={instalar} />}
            {(!trava || configurando) && (
              <div ref={blocoProtecao} className="scroll-mt-4 rounded-cartao bg-white p-4 shadow-sm">
                {configurando ? (
                  <ConfigurarProtecao aoGuardarPin={guardarPin} aoConcluir={aoProteger} aoCancelar={() => setConfigurando(false)} />
                ) : (
                  <div className="space-y-2">
                    <p className="text-lg font-bold">Proteja o aplicativo</p>
                    <p>Crie um PIN e, se quiser, use a digital ou o rosto para abrir.</p>
                    <Botao onClick={() => setConfigurando(true)}>Proteger o aplicativo</Botao>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        <section aria-labelledby="teste">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="teste" className="text-xl font-bold">Teste do aparelho</h2>
            <p className="font-bold" aria-live="polite">
              {concluidos} de {TESTES.length} concluídos
            </p>
          </div>
          <div
            className="mt-2 h-3 rounded-full bg-terra-900/10"
            role="progressbar"
            aria-label="Progresso do teste do aparelho"
            aria-valuemin={0}
            aria-valuemax={TESTES.length}
            aria-valuenow={concluidos}
          >
            <div className="h-3 rounded-full bg-verde" style={{ width: `${(concluidos / TESTES.length) * 100}%` }} />
          </div>
          <ol className="mt-4 space-y-3">
            {TESTES.map((t, i) => (
              <CartaoTeste key={t.id} numero={i + 1} titulo={t.titulo} instrucao={t.instrucao} resultado={resultados[t.id]}>
                {acoes(t.id)}
              </CartaoTeste>
            ))}
          </ol>
        </section>

        <section aria-labelledby="enviar" className="space-y-3 rounded-cartao bg-white p-4 shadow-sm">
          <h2 id="enviar" className="text-xl font-bold">Enviar o resultado</h2>
          <p>Ao terminar, compartilhe o resultado com a coordenação (por WhatsApp ou e-mail).</p>
          <Botao onClick={compartilhar}>Compartilhar resultado</Botao>
          {textoRelatorio && (
            <label className="block">
              <span className="rotulo block font-bold">Copie o texto abaixo:</span>
              <textarea readOnly value={textoRelatorio} rows={12} className="mt-1 w-full rounded-xl border-2 border-borda p-2 text-sm" />
            </label>
          )}
        </section>

        <button type="button" onClick={apagar} className="min-h-11 text-base underline">
          Apagar os dados de teste deste aparelho
        </button>
      </main>
    </>
  );
}

function SeloConexao({ online }: { online: boolean }) {
  return (
    <span
      role="status"
      className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${online ? "bg-white text-verde-texto" : "bg-sol text-terra-900"}`}
    >
      {online ? "● Com internet" : "○ Sem internet"}
    </span>
  );
}

function Instalacao({ plataforma, podeInstalar, aoInstalar }: { plataforma: Plataforma; podeInstalar: boolean; aoInstalar: () => void }) {
  return (
    <div className="space-y-2 rounded-cartao bg-white p-4 shadow-sm">
      <p className="text-lg font-bold">Instale o aplicativo</p>
      {plataforma === "ios" ? (
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            No Safari, toque em <strong>Compartilhar</strong> (quadrado com uma seta para cima).
          </li>
          <li>
            Toque em <strong>Adicionar à Tela de Início</strong>.
          </li>
          <li>Abra o aplicativo pelo novo ícone e faça os testes por ele.</li>
        </ol>
      ) : podeInstalar ? (
        <>
          <p>
            O ícone <strong>Coleta Terra</strong> aparece na tela inicial ou na lista de aplicativos (deslize a tela inicial para cima).
          </p>
          <Botao onClick={aoInstalar}>Instalar o aplicativo</Botao>
        </>
      ) : (
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            No Chrome, toque no menu <strong>⋮</strong> (três pontos).
          </li>
          <li>
            Toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
          </li>
          <li>
            Procure o ícone <strong>Coleta Terra</strong> na tela inicial ou na lista de aplicativos (deslize a tela inicial para cima)
            e faça os testes por ele.
          </li>
        </ol>
      )}
    </div>
  );
}
