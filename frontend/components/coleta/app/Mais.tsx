"use client";

import { useState } from "react";
import { api, contas } from "@/lib/api";
import { pinValido } from "@/lib/pin";
import { apagarTudo, contarPendentes, gravarConfig, lerConfig, lerSecreto } from "@/lib/coleta/banco";
import { biometriaDisponivel } from "@/lib/coleta/biometria";
import type { Aparelho } from "@/lib/coleta/rede";
import { ativarBiometria, chave, desligarBiometria, lerTrava, trocarPin } from "@/lib/coleta/sessao";
import { CampoPin } from "../Protecao";
import { useColeta, useLocal } from "./contexto";
import { Alerta, Bloco, Botao, LinkDoTeste, plural, Tela } from "./ui";

async function lerMais() {
  const k = chave();
  return {
    aparelho: await lerSecreto<Aparelho>(k, "aparelho"),
    usuario: await lerSecreto<{ nome: string; email: string }>(k, "usuario"),
    aPedido: (await lerConfig<boolean>("arquivos_a_pedido")) ?? false,
    comBiometria: Boolean((await lerTrava())?.biometria),
    podeBiometria: await biometriaDisponivel(),
  };
}

export function Mais() {
  const { voltar, recarregar, online } = useColeta();
  const { dados } = useLocal(lerMais, []);
  const [pin, setPin] = useState("");
  const [repeticao, setRepeticao] = useState("");
  const [mensagem, setMensagem] = useState<{ texto: string; tipo: "erro" | "ok" }>();

  if (!dados)
    return (
      <Tela titulo="Mais opções" voltar={voltar}>
        <p role="status">Abrindo…</p>
      </Tela>
    );

  return (
    <Tela titulo="Mais opções" voltar={voltar}>
      {mensagem && <Alerta tipo={mensagem.tipo}>{mensagem.texto}</Alerta>}
      <Bloco titulo="Este aparelho">
        {dados.usuario && (
          <p>
            Conta: {dados.usuario.nome} ({dados.usuario.email})
          </p>
        )}
        {dados.aparelho && <p>Nome do aparelho: {dados.aparelho.nome}</p>}
        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            className="size-6 accent-terra-600"
            checked={dados.aPedido}
            onChange={async (e) => {
              await gravarConfig("arquivos_a_pedido", e.target.checked);
              recarregar();
            }}
          />
          <span className="text-lg">Enviar fotos, áudios e vídeos só quando eu pedir (economiza a internet do celular)</span>
        </label>
      </Bloco>

      <Bloco titulo="Proteção">
        {dados.podeBiometria &&
          (dados.comBiometria ? (
            <Botao
              variante="secundario"
              onClick={async () => {
                await desligarBiometria();
                setMensagem({ texto: "Digital ou rosto desligados. Use o PIN.", tipo: "ok" });
                recarregar();
              }}
            >
              Parar de usar digital ou rosto
            </Botao>
          ) : (
            <Botao
              variante="secundario"
              onClick={async () => {
                const ok = await ativarBiometria().catch(() => false);
                setMensagem(ok ? { texto: "Digital ou rosto ativados.", tipo: "ok" } : { texto: "Este aparelho não permitiu. Use o PIN.", tipo: "erro" });
                recarregar();
              }}
            >
              Usar digital ou rosto
            </Botao>
          ))}
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pinValido(pin)) return setMensagem({ texto: "O PIN deve ter 6 números.", tipo: "erro" });
            if (pin !== repeticao) return setMensagem({ texto: "Os dois PINs não são iguais.", tipo: "erro" });
            await trocarPin(pin);
            setPin("");
            setRepeticao("");
            setMensagem({ texto: "PIN trocado.", tipo: "ok" });
          }}
        >
          <p className="font-bold">Trocar o PIN</p>
          <label className="block">
            <span className="rotulo block">Novo PIN</span>
            <CampoPin valor={pin} aoMudar={setPin} />
          </label>
          <label className="block">
            <span className="rotulo block">Repita o novo PIN</span>
            <CampoPin valor={repeticao} aoMudar={setRepeticao} />
          </label>
          <Botao type="submit" variante="secundario">
            Trocar o PIN
          </Botao>
        </form>
      </Bloco>

      <Bloco titulo="Sair deste aparelho">
        <p>Desliga este aparelho da sua conta e apaga os dados guardados nele.</p>
        <Botao
          variante="secundario"
          onClick={async () => {
            const n = await contarPendentes();
            const aviso =
              n > 0
                ? `${plural(n, "item ainda não foi enviado e será perdido", "itens ainda não foram enviados e serão perdidos")}. Salve a cópia de segurança antes. Sair mesmo assim?`
                : "Sair e apagar os dados deste aparelho?";
            if (!window.confirm(aviso)) return;
            if (online && dados.aparelho) await api(`/coleta/dispositivos/${dados.aparelho.id}`, "DELETE").catch(() => undefined);
            await (await contas()).signOut({ scope: "local" }).catch(() => undefined);
            await apagarTudo();
            window.location.reload();
          }}
        >
          Sair e apagar os dados
        </Botao>
      </Bloco>

      <LinkDoTeste />
    </Tela>
  );
}
