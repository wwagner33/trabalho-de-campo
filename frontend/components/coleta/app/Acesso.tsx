"use client";

// Primeira abertura (instalar, criar o PIN, habilitar o aparelho) e tela de bloqueio.
import { useEffect, useState } from "react";
import { Entrar } from "@/components/web/Entrar";
import { contas, ErroApi, api, mensagem } from "@/lib/api";
import { estaInstalado, plataformaAtual, type Plataforma } from "@/lib/aparelho";
import { pinValido } from "@/lib/pin";
import { apagarTudo, contarPendentes, lerConfig } from "@/lib/coleta/banco";
import { biometriaDisponivel } from "@/lib/coleta/biometria";
import {
  ativarBiometria,
  chave,
  criarTrava,
  desbloquearComBiometria,
  desbloquearComPin,
  lerTrava,
} from "@/lib/coleta/sessao";
import { CampoPin } from "../Protecao";
import { Alerta, Bloco, Botao, CAMPO, LinkDoTeste, plural, Tela } from "./ui";

interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Orientação para instalar o aplicativo na tela inicial (só aparece se ele não estiver instalado).
 * Decidida já na criação do componente, que nunca vem pronto do servidor (a página estática mostra "Abrindo…"):
 * se surgisse depois, num efeito, empurraria o formulário do PIN para baixo (deslocamento de leiaute medido na
 * Fase 6, CLS 0,23). */
export function Instalar() {
  const [instalado] = useState(estaInstalado);
  const [plataforma] = useState<Plataforma>(plataformaAtual);
  const [evento, setEvento] = useState<EventoInstalacao | null>(null);
  useEffect(() => {
    const oferecer = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalacao);
    };
    window.addEventListener("beforeinstallprompt", oferecer);
    return () => window.removeEventListener("beforeinstallprompt", oferecer);
  }, []);
  if (instalado) return null;
  return (
    <Bloco titulo="Instale o aplicativo">
      <p>Instalado, ele abre pelo ícone Coleta Terra, mesmo sem internet.</p>
      {plataforma === "ios" ? (
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            No Safari, toque em <strong>Compartilhar</strong> (quadrado com uma seta para cima).
          </li>
          <li>
            Toque em <strong>Adicionar à Tela de Início</strong>.
          </li>
          <li>Abra pelo novo ícone.</li>
        </ol>
      ) : evento ? (
        <Botao
          onClick={async () => {
            await evento.prompt();
            await evento.userChoice;
            setEvento(null);
          }}
        >
          Instalar o aplicativo
        </Botao>
      ) : (
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            No Chrome, toque no menu <strong>⋮</strong> (três pontos).
          </li>
          <li>
            Toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
          </li>
          <li>Abra pelo ícone Coleta Terra.</li>
        </ol>
      )}
    </Bloco>
  );
}

/** Primeira abertura: o PIN cria a chave que cifra os dados deste aparelho. */
export function CriarPin({ aoCriar }: { aoCriar: () => void }) {
  const [pin, setPin] = useState("");
  const [repeticao, setRepeticao] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [etapa, setEtapa] = useState<"pin" | "biometria">("pin");

  if (etapa === "biometria")
    return (
      <Tela titulo="Usar a digital ou o rosto?">
        <Alerta tipo="ok">PIN criado. O aplicativo já está protegido.</Alerta>
        <p className="text-lg">Assim você abre o aplicativo sem digitar o PIN. O PIN continua valendo.</p>
        <Alerta>{erro}</Alerta>
        <div className="flex flex-wrap gap-2">
          <Botao
            disabled={ocupado}
            onClick={async () => {
              setOcupado(true);
              setErro("");
              const ok = await ativarBiometria().catch(() => false);
              setOcupado(false);
              if (ok) aoCriar();
              else setErro("Este aparelho não permitiu. Use o PIN.");
            }}
          >
            Sim, usar digital ou rosto
          </Botao>
          <Botao variante="secundario" onClick={aoCriar}>
            Usar só o PIN
          </Botao>
        </div>
      </Tela>
    );

  return (
    <Tela titulo="Crie um PIN de 6 números">
      <Instalar />
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro("");
          if (!pinValido(pin)) return setErro("O PIN deve ter 6 números.");
          if (pin !== repeticao) return setErro("Os dois PINs não são iguais. Digite de novo.");
          setOcupado(true);
          try {
            await criarTrava(pin);
            if (await biometriaDisponivel()) setEtapa("biometria");
            else aoCriar();
          } catch (falha) {
            setErro(mensagem(falha));
          } finally {
            setOcupado(false);
          }
        }}
      >
        <p className="text-lg">Ele tranca os formulários guardados neste aparelho. Sem ele, ninguém lê os dados.</p>
        <label className="block">
          <span className="rotulo block text-lg font-bold">PIN</span>
          <CampoPin valor={pin} aoMudar={setPin} autoFocus />
        </label>
        <label className="block">
          <span className="rotulo block text-lg font-bold">Repita o PIN</span>
          <CampoPin valor={repeticao} aoMudar={setRepeticao} />
        </label>
        <Alerta>{erro}</Alerta>
        <Botao type="submit" disabled={ocupado}>
          {ocupado ? "Criando…" : "Criar PIN"}
        </Botao>
        <p className="text-sm">Guarde o PIN: sem ele, os formulários ainda não enviados não podem ser recuperados neste aparelho.</p>
      </form>
      <LinkDoTeste />
    </Tela>
  );
}

/** Tela de bloqueio. Mostra quantos itens esperam envio, mesmo bloqueado. */
export function Desbloquear({ aoDesbloquear, aoApagar }: { aoDesbloquear: () => void; aoApagar: () => void }) {
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [comBiometria, setComBiometria] = useState(false);
  const [pendentes, setPendentes] = useState(0);

  useEffect(() => {
    void lerTrava().then((t) => setComBiometria(Boolean(t?.biometria)));
    void contarPendentes().then(setPendentes);
  }, []);

  async function biometria() {
    setErro("");
    setOcupado(true);
    const ok = await desbloquearComBiometria().catch(() => false);
    setOcupado(false);
    if (ok) aoDesbloquear();
    else setErro("Não foi possível confirmar. Tente de novo ou use o PIN.");
  }

  return (
    <Tela titulo="Desbloqueie para continuar">
      {pendentes > 0 && (
        <p className="text-lg">{plural(pendentes, "item guardado espera envio.", "itens guardados esperam envio.")}</p>
      )}
      {comBiometria && (
        <Botao onClick={biometria} disabled={ocupado}>
          Desbloquear com digital ou rosto
        </Botao>
      )}
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pin.length !== 6) return setErro("Digite os 6 números do PIN.");
          setOcupado(true);
          const r = await desbloquearComPin(pin);
          setOcupado(false);
          setPin("");
          if (r.ok) return aoDesbloquear();
          if (r.pausa_ate > Date.now())
            setErro(`PIN incorreto. Aguarde ${Math.ceil((r.pausa_ate - Date.now()) / 1000)} segundos para tentar de novo.`);
          else setErro(`PIN incorreto. Restam ${r.restantes} tentativas antes de uma pausa.`);
        }}
      >
        <label className="block">
          <span className="rotulo block text-lg font-bold">{comBiometria ? "Ou digite o PIN" : "Digite o PIN"}</span>
          <CampoPin valor={pin} aoMudar={setPin} autoFocus={!comBiometria} />
        </label>
        <Botao type="submit" disabled={ocupado}>
          {ocupado ? "Conferindo…" : "Desbloquear"}
        </Botao>
      </form>
      <Alerta>{erro}</Alerta>
      <button
        type="button"
        className="min-h-11 text-base underline"
        onClick={async () => {
          const n = await contarPendentes();
          const aviso =
            n > 0
              ? `Sem o PIN, os dados não podem ser lidos. ${plural(n, "item ainda não enviado será perdido", "itens ainda não enviados serão perdidos")}. Apagar tudo e começar de novo?`
              : "Sem o PIN, os dados não podem ser lidos. Apagar os dados deste aparelho e começar de novo?";
          if (!window.confirm(aviso)) return;
          await apagarTudo();
          aoApagar();
        }}
      >
        Esqueci o PIN
      </button>
      <LinkDoTeste />
    </Tela>
  );
}

/** Liga este aparelho à conta da pessoa: só um aparelho habilitado envia formulários. */
export function Habilitar({ aoHabilitar }: { aoHabilitar: () => void }) {
  const [sessao, setSessao] = useState<boolean | null>(null);
  const [nome, setNome] = useState(() => {
    const p = plataformaAtual();
    return p === "android" ? "Celular Android" : p === "ios" ? "iPhone" : "Este aparelho";
  });
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const conferirSessao = () =>
    contas()
      .then(async (c) => setSessao(Boolean((await c.getSession()).data.session)))
      .catch(() => setSessao(false));

  useEffect(() => {
    void conferirSessao();
  }, []);

  if (sessao === null) return <Tela titulo="Habilitar este aparelho"><p role="status">Carregando…</p></Tela>;

  if (!sessao)
    return (
      <Tela titulo="Entre com sua conta">
        <p className="text-lg">Precisa de internet só agora. Depois, o aplicativo funciona sem internet.</p>
        <Entrar aoEntrar={() => void conferirSessao()} />
      </Tela>
    );

  return (
    <Tela titulo="Habilitar este aparelho">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro("");
          setOcupado(true);
          try {
            const { data } = await (await contas()).getUser();
            const dono = await lerConfig<string>("dono");
            if (dono && data.user && dono !== data.user.id)
              throw new ErroApi("Este aparelho guarda dados de outra pessoa. Entre com a conta dela.", 0);
            const r = await api<{ id: string; segredo: string }>("/coleta/dispositivos", "POST", {
              nome: nome.trim() || "Este aparelho",
              plataforma: plataformaAtual(),
            });
            const { guardarAparelho } = await import("@/lib/coleta/sincronizar"); // carga tardia (Coleta.tsx)
            await guardarAparelho(chave(), { id: r.id, segredo: r.segredo, nome: nome.trim(), usuario_id: data.user!.id });
            aoHabilitar();
          } catch (falha) {
            setErro(mensagem(falha));
          } finally {
            setOcupado(false);
          }
        }}
      >
        <p className="text-lg">Dê um nome a este aparelho. A coordenação vê esse nome e pode desligá-lo se ele for perdido.</p>
        <label className="block">
          <span className="rotulo block text-lg font-bold">Nome do aparelho</span>
          <input className={CAMPO} value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} required />
        </label>
        <Alerta>{erro}</Alerta>
        <Botao type="submit" disabled={ocupado}>
          {ocupado ? "Habilitando…" : "Habilitar"}
        </Botao>
      </form>
    </Tela>
  );
}
