"use client";

// Aplicativo de coleta (Fase 3): funciona sem internet e envia quando há conexão.
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Cabecalho } from "@/components/Cabecalho";
import { ControleTamanhoLetra } from "@/components/TamanhoLetra";
import { AvisoSemInternet } from "../AvisoSemInternet";
import { Entrar } from "@/components/web/Entrar";
import { contarPendentes, lerConfig, lerSecreto, pedirPersistencia } from "@/lib/coleta/banco";
import type { Aparelho } from "@/lib/coleta/rede";
import { bloquear, chave, lerTrava, useDesbloqueado, vigiarUso } from "@/lib/coleta/sessao";
import { CriarPin, Desbloquear, Habilitar } from "./Acesso";
import { ContextoColeta, type Coleta as ContextoApp, type Sincronia, type TelaApp } from "./contexto";
import { Tela } from "./ui";

// Carga tardia (FOWLER, 2002): as telas de depois do desbloqueio e a sincronização ficam fora da primeira carga,
// que precisa abrir rápido em rede móvel (plano, seção 8.4). O service worker guarda todos os pedaços na
// instalação, então eles continuam disponíveis sem internet.
const abrindo = () => (
  <Tela titulo="Abrindo…">
    <p role="status">Abrindo…</p>
  </Tela>
);
const Inicio = dynamic(() => import("./Inicio").then((m) => m.Inicio), { loading: abrindo });
const Preencher = dynamic(() => import("./Preencher").then((m) => m.Preencher), { loading: abrindo });
const Formularios = dynamic(() => import("./Formularios").then((m) => m.Formularios), { loading: abrindo });
const Detalhe = dynamic(() => import("./Formularios").then((m) => m.Detalhe), { loading: abrindo });
const Relatorios = dynamic(() => import("./Relatorios").then((m) => m.Relatorios), { loading: abrindo });
const Copia = dynamic(() => import("./Copia").then((m) => m.Copia), { loading: abrindo });
const Mais = dynamic(() => import("./Mais").then((m) => m.Mais), { loading: abrindo });
const sincronizarAgora: (typeof import("@/lib/coleta/sincronizar"))["sincronizar"] = (...a) =>
  import("@/lib/coleta/sincronizar").then((m) => m.sincronizar(...a));

const INTERVALO_SINCRONIA = 5 * 60_000;

function assinarConexao(aviso: () => void) {
  window.addEventListener("online", aviso);
  window.addEventListener("offline", aviso);
  return () => {
    window.removeEventListener("online", aviso);
    window.removeEventListener("offline", aviso);
  };
}

const useConexao = () => useSyncExternalStore(assinarConexao, () => navigator.onLine, () => true);

export default function Coleta() {
  const online = useConexao();
  const aberto = useDesbloqueado();
  const [temTrava, setTemTrava] = useState<boolean | null>(null);
  const [temAparelho, setTemAparelho] = useState<boolean | null>(null);
  const [desligado, setDesligado] = useState(false);
  const [tela, setTela] = useState<TelaApp>({ nome: "inicio" });
  const [pendentes, setPendentes] = useState(0);
  const [versao, setVersao] = useState(0);
  const [sincronia, setSincronia] = useState<Sincronia>({ ocupado: false, texto: "" });
  const sincronizandoRef = useRef(false);

  useEffect(() => {
    void pedirPersistencia();
    void lerTrava().then((t) => setTemTrava(Boolean(t)));
    void lerConfig<boolean>("desligado").then((d) => setDesligado(Boolean(d)));
  }, []);

  useEffect(() => (aberto ? vigiarUso() : undefined), [aberto]);

  // Pendentes: contados também com o aplicativo bloqueado (só metadados às claras).
  useEffect(() => {
    void contarPendentes().then(setPendentes);
  }, [versao, aberto]);

  useEffect(() => {
    if (aberto) void lerSecreto<Aparelho>(chave(), "aparelho").then((a) => setTemAparelho(Boolean(a)));
  }, [aberto, versao]);

  // Navegação com o botão "voltar" do celular. Cada entrada do histórico conserva o estado interno do
  // Next.js (`__NA` e a árvore de rotas): sem ele, o Next recarrega a página ao voltar, e a chave de
  // dados, que só existe na memória, se perde (o aplicativo reabriria bloqueado). Este efeito roda antes
  // de o Next instalar a sua versão de pushState/replaceState, por isso o estado é copiado aqui.
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, tela: { nome: "inicio" } }, "");
    const aoVoltar = (e: PopStateEvent) => setTela((e.state?.tela as TelaApp | undefined) ?? { nome: "inicio" });
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, []);
  const ir = useCallback((t: TelaApp) => {
    window.history.pushState({ ...window.history.state, tela: t }, "");
    setTela(t);
    window.scrollTo(0, 0);
  }, []);
  const voltar = useCallback(() => window.history.back(), []);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  const sincronizar = useCallback(
    async (arquivos?: boolean) => {
      if (sincronizandoRef.current || !navigator.onLine) return;
      sincronizandoRef.current = true;
      setSincronia((s) => ({ ...s, ocupado: true, texto: "Conectando…" }));
      try {
        const aPedido = (await lerConfig<boolean>("arquivos_a_pedido")) ?? false;
        const resultado = await sincronizarAgora({
          arquivos: arquivos ?? !aPedido,
          aoAvancar: (texto) => setSincronia((s) => ({ ...s, texto })),
        });
        setSincronia({ ocupado: false, texto: "", resultado, em: Date.now() });
        if (resultado.desligado?.apagar) {
          window.location.reload();
          return;
        }
        if (resultado.desligado) setDesligado(true);
      } catch (e) {
        setSincronia({ ocupado: false, texto: "", resultado: { enviados: 0, recusados: 0, arquivos: 0, faltam: 0, expurgadas: [], erro: String(e) } });
      } finally {
        sincronizandoRef.current = false;
        recarregar();
      }
    },
    [recarregar],
  );

  // Envio automático: ao desbloquear, quando a internet volta e a cada 5 minutos.
  const pronto = aberto && temAparelho === true && !desligado;
  useEffect(() => {
    if (!pronto) return;
    const primeira = window.setTimeout(() => void sincronizar(), 0);
    const aoVoltarInternet = () => void sincronizar();
    window.addEventListener("online", aoVoltarInternet);
    const relogio = window.setInterval(() => void sincronizar(), INTERVALO_SINCRONIA);
    return () => {
      window.clearTimeout(primeira);
      window.removeEventListener("online", aoVoltarInternet);
      window.clearInterval(relogio);
    };
  }, [pronto, sincronizar]);

  const contexto = useMemo<ContextoApp>(
    () => ({ online, pendentes, versao, sincronia, desligado, ir, voltar, recarregar, sincronizar }),
    [online, pendentes, versao, sincronia, desligado, ir, voltar, recarregar, sincronizar],
  );

  let conteudo: React.ReactNode;
  if (temTrava === null) conteudo = <Tela titulo="Abrindo…"><p role="status">Abrindo…</p></Tela>;
  else if (!temTrava) conteudo = <CriarPin aoCriar={() => setTemTrava(true)} />;
  else if (!aberto) conteudo = <Desbloquear aoDesbloquear={recarregar} aoApagar={() => window.location.reload()} />;
  else if (temAparelho === null) conteudo = <Tela titulo="Abrindo…"><p role="status">Abrindo…</p></Tela>;
  else if (!temAparelho)
    conteudo = (
      <Habilitar
        aoHabilitar={() => {
          setTemAparelho(true);
          recarregar();
        }}
      />
    );
  else
    switch (tela.nome) {
      case "preencher":
        conteudo = <Preencher key={tela.id} id={tela.id} />;
        break;
      case "formularios":
        conteudo = <Formularios pesquisaId={tela.pesquisa} />;
        break;
      case "formulario":
        conteudo = <Detalhe key={tela.id} id={tela.id} />;
        break;
      case "relatorios":
        conteudo = <Relatorios pesquisaId={tela.pesquisa} />;
        break;
      case "copia":
        conteudo = <Copia />;
        break;
      case "mais":
        conteudo = <Mais />;
        break;
      case "entrar":
        conteudo = (
          <Tela titulo="Entre de novo para enviar" voltar={voltar}>
            <p className="text-lg">Os formulários continuam guardados neste aparelho.</p>
            <Entrar
              aoEntrar={() => {
                voltar();
                void sincronizar();
              }}
            />
          </Tela>
        );
        break;
      default:
        conteudo = <Inicio />;
    }

  return (
    <ContextoColeta.Provider value={contexto}>
      <Cabecalho titulo="Coleta em campo" subtitulo={aberto ? undefined : "Aplicativo bloqueado"} direita={<ControleTamanhoLetra claro />} />
      <div className={online ? "" : "mx-auto max-w-xl px-4 pt-4"}>
        <AvisoSemInternet online={online} pendentes={temTrava ? pendentes : undefined} />
      </div>
      {conteudo}
      {aberto && (
        <div className="mx-auto max-w-xl px-4 pb-8">
          <button type="button" className="min-h-11 text-base underline" onClick={bloquear}>
            Bloquear agora
          </button>
        </div>
      )}
    </ContextoColeta.Provider>
  );
}
