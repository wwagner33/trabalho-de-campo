"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { contas, ErroApi } from "@/lib/api";
import { Botao, Campo, Erro, useAcao } from "./ui";

/** Entrada com e-mail e senha (e código, se ativado). Sem aoEntrar, segue para a lista de pesquisas. */
export function Entrar({ aoEntrar }: { aoEntrar?: () => void } = {}) {
  const router = useRouter();
  const seguirAdiante = () => (aoEntrar ? aoEntrar() : router.replace("/pesquisas"));
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [fator, setFator] = useState<string>();
  const { ocupado, erro, executar } = useAcao();

  // Com o código de segurança ativado, a senha sozinha não basta.
  const seguir = async () => {
    const { mfa } = await contas();
    const { data: nivel } = await mfa.getAuthenticatorAssuranceLevel();
    if (nivel?.nextLevel === "aal2" && nivel.currentLevel !== "aal2") {
      const { data } = await mfa.listFactors();
      setFator(data?.totp[0]?.id);
    } else seguirAdiante();
  };

  // Quem recarregou a página entre a senha e o código continua de onde parou.
  useEffect(() => {
    void contas()
      .then(async (c) => {
        const { data: nivel } = await c.mfa.getAuthenticatorAssuranceLevel();
        if (nivel?.nextLevel !== "aal2" || nivel.currentLevel !== "aal1") return;
        const { data } = await c.mfa.listFactors();
        setFator(data?.totp[0]?.id);
      })
      .catch(() => undefined); // o erro aparece ao tentar entrar
  }, []);

  if (fator)
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void executar(async () => {
            const { mfa } = await contas();
            const { error } = await mfa.challengeAndVerify({ factorId: fator, code: codigo.trim() });
            if (error) throw new ErroApi("Código incorreto ou vencido. Confira e tente de novo.", 0);
            seguirAdiante();
          });
        }}
      >
        <Erro>{erro}</Erro>
        <Campo
          key="codigo"
          rotulo="Código de segurança"
          ajuda="Abra o aplicativo de códigos no celular e digite os 6 números."
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          pattern="\s*[0-9]{6}\s*"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
        <Botao type="submit" disabled={ocupado} className="w-full">
          Confirmar
        </Botao>
        <Botao
          tipo="secundario"
          className="w-full"
          onClick={() =>
            executar(async () => {
              await (await contas()).signOut({ scope: "local" });
              setFator(undefined);
              setSenha("");
            })
          }
        >
          Entrar com outra conta
        </Botao>
      </form>
    );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void executar(async () => {
          const { error } = await (await contas()).signInWithPassword({ email: email.trim(), password: senha });
          if (error)
            throw new ErroApi(
              error.code === "invalid_credentials"
                ? "E-mail ou senha incorretos."
                : error.status === 429
                  ? "Muitas tentativas. Espere alguns minutos."
                  : "Não foi possível entrar. Confira a internet e tente de novo.",
              0,
            );
          await seguir();
        });
      }}
    >
      <Erro>{erro}</Erro>
      <Campo rotulo="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Campo
        rotulo="Senha"
        type="password"
        autoComplete="current-password"
        required
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
      />
      <Botao type="submit" disabled={ocupado} className="w-full">
        {ocupado ? "Entrando…" : "Entrar"}
      </Botao>
      <p className="text-sm">
        A entrada é só por convite. Esqueceu a senha? Peça um novo link à administração.
      </p>
    </form>
  );
}
