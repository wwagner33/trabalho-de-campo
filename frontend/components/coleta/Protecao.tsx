"use client";

import { useState } from "react";
import { criarPin, pinValido, type PinGuardado } from "@/lib/pin";
import { biometriaDisponivel, criarCredencial } from "@/lib/webauthn";
import { Botao } from "./CartaoTeste";

export interface ConfigTrava {
  pin: PinGuardado;
  credencialId?: string;
}

/** Passo a passo para proteger o aplicativo: PIN obrigatório e, se o aparelho permitir, digital ou rosto. */
export function ConfigurarProtecao({
  aoGuardarPin,
  aoConcluir,
  aoCancelar,
}: {
  /** Chamado assim que o PIN é criado: a proteção já vale, mesmo que a digital falhe ou seja recusada. */
  aoGuardarPin: (c: ConfigTrava) => Promise<void>;
  aoConcluir: (c: ConfigTrava) => void;
  aoCancelar: () => void;
}) {
  const [etapa, setEtapa] = useState<"pin" | "biometria">("pin");
  const [pin, setPin] = useState("");
  const [repeticao, setRepeticao] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [guardado, setGuardado] = useState<PinGuardado | null>(null);

  async function salvarPin(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (!pinValido(pin)) return setErro("O PIN deve ter 6 números.");
    if (pin !== repeticao) return setErro("Os dois PINs não são iguais. Digite de novo.");
    setOcupado(true);
    try {
      const novo = await criarPin(pin);
      await aoGuardarPin({ pin: novo });
      if (await biometriaDisponivel()) {
        setGuardado(novo);
        setEtapa("biometria");
      } else {
        aoConcluir({ pin: novo });
      }
    } finally {
      setOcupado(false);
    }
  }

  async function ativarBiometria() {
    if (!guardado) return;
    setErro("");
    setOcupado(true);
    try {
      const credencialId = await criarCredencial();
      aoConcluir({ pin: guardado, credencialId });
    } catch {
      setErro("Não foi possível ativar a digital ou o rosto. Você pode usar só o PIN.");
    } finally {
      setOcupado(false);
    }
  }

  if (etapa === "biometria") {
    return (
      <div className="space-y-3">
        <p role="status" className="font-bold text-verde-texto">PIN salvo. O aplicativo já está protegido.</p>
        <p className="text-lg font-bold">Usar também a digital ou o rosto para abrir?</p>
        <p>Assim você não precisa digitar o PIN toda vez. O PIN continua valendo.</p>
        {erro && <p role="alert" className="font-bold text-terra-600">{erro}</p>}
        <div className="flex flex-wrap gap-2">
          <Botao onClick={ativarBiometria} disabled={ocupado}>Sim, usar digital ou rosto</Botao>
          <Botao variante="secundario" onClick={() => guardado && aoConcluir({ pin: guardado })}>Usar só o PIN</Botao>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={salvarPin} className="space-y-3">
      <p className="text-lg font-bold">Crie um PIN de 6 números</p>
      <p>Ele protege os dados guardados neste aparelho.</p>
      <label className="block">
        <span className="rotulo block font-bold">PIN</span>
        <CampoPin valor={pin} aoMudar={setPin} autoFocus />
      </label>
      <label className="block">
        <span className="rotulo block font-bold">Repita o PIN</span>
        <CampoPin valor={repeticao} aoMudar={setRepeticao} />
      </label>
      {erro && <p role="alert" className="font-bold text-terra-600">{erro}</p>}
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" disabled={ocupado}>Salvar PIN</Botao>
        <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
      </div>
    </form>
  );
}

export function CampoPin({ valor, aoMudar, autoFocus }: { valor: string; aoMudar: (v: string) => void; autoFocus?: boolean }) {
  return (
    <input
      type="password"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      maxLength={6}
      autoFocus={autoFocus}
      value={valor}
      onChange={(e) => aoMudar(e.target.value.replace(/\D/g, "").slice(0, 6))}
      className="mt-1 w-full max-w-60 rounded-xl border-2 border-borda bg-white px-4 py-3 text-center text-2xl tracking-[0.5em]"
    />
  );
}
