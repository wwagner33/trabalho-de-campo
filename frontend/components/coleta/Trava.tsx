"use client";

import { useState } from "react";
import { conferirPin, PAUSA_MS, TENTATIVAS_ANTES_DA_PAUSA } from "@/lib/pin";
import { conferirBiometria } from "@/lib/webauthn";
import { Cabecalho } from "@/components/Cabecalho";
import { Botao } from "./CartaoTeste";
import { CampoPin, type ConfigTrava } from "./Protecao";

export type MetodoDesbloqueio = "biometria" | "pin";

/** Tela de bloqueio exibida a cada abertura do aplicativo protegido. */
export function Trava({
  config,
  aoDesbloquear,
  aoEsquecer,
}: {
  config: ConfigTrava;
  aoDesbloquear: (metodo: MetodoDesbloqueio) => void;
  aoEsquecer: () => void;
}) {
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [tentativas, setTentativas] = useState(0);
  const [pausaAte, setPausaAte] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  async function usarBiometria() {
    if (!config.credencialId) return;
    setErro("");
    setOcupado(true);
    try {
      if (await conferirBiometria(config.credencialId)) aoDesbloquear("biometria");
      else setErro("Não foi possível confirmar. Tente de novo ou use o PIN.");
    } catch {
      setErro("Não foi possível confirmar. Tente de novo ou use o PIN.");
    } finally {
      setOcupado(false);
    }
  }

  async function usarPin(e: React.FormEvent) {
    e.preventDefault();
    const agora = Date.now();
    if (pin.length !== 6) {
      setErro("Digite os 6 números do PIN.");
      return;
    }
    if (agora < pausaAte) {
      setErro(`Aguarde ${Math.ceil((pausaAte - agora) / 1000)} segundos para tentar de novo.`);
      return;
    }
    setOcupado(true);
    try {
      if (await conferirPin(pin, config.pin)) {
        aoDesbloquear("pin");
        return;
      }
      const n = tentativas + 1;
      setPin("");
      if (n >= TENTATIVAS_ANTES_DA_PAUSA) {
        setTentativas(0);
        setPausaAte(Date.now() + PAUSA_MS);
        setErro("PIN incorreto. Aguarde 30 segundos para tentar de novo.");
      } else {
        setTentativas(n);
        setErro(`PIN incorreto. Restam ${TENTATIVAS_ANTES_DA_PAUSA - n} tentativas antes de uma pausa.`);
      }
    } finally {
      setOcupado(false);
    }
  }

  function esqueci() {
    const ok = window.confirm(
      "Sem o PIN, a proteção e os dados de teste deste aparelho serão apagados. Na versão final, será preciso entrar de novo com e-mail e senha. Continuar?",
    );
    if (ok) aoEsquecer();
  }

  return (
    <>
      <Cabecalho titulo="Coleta em campo" subtitulo="Aplicativo bloqueado" />
      <main className="mx-auto max-w-md space-y-6 px-4 py-8">
        <h1 className="text-2xl font-bold">Desbloqueie para continuar</h1>
        {config.credencialId && (
          <div>
            <Botao onClick={usarBiometria} disabled={ocupado}>Desbloquear com digital ou rosto</Botao>
          </div>
        )}
        <form onSubmit={usarPin} className="space-y-3">
          <label className="block">
            <span className="rotulo block text-lg font-bold">{config.credencialId ? "Ou digite o PIN" : "Digite o PIN"}</span>
            <CampoPin valor={pin} aoMudar={setPin} autoFocus={!config.credencialId} />
          </label>
          <Botao type="submit" disabled={ocupado}>Desbloquear</Botao>
        </form>
        {erro && <p role="alert" className="font-bold text-terra-600">{erro}</p>}
        <button type="button" onClick={esqueci} className="min-h-11 text-base underline">
          Esqueci o PIN
        </button>
      </main>
    </>
  );
}
