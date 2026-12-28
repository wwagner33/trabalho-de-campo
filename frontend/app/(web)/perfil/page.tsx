"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Aparelhos } from "@/components/web/Aparelhos";
import { useEu } from "@/components/web/Moldura";
import { Botao, Campo, Cartao, Erro, Sucesso, useAcao } from "@/components/web/ui";
import { api, contas, ErroApi } from "@/lib/api";
import { PERFIS } from "@/lib/pesquisas";

function SegundoFator() {
  const { eu, atualizar } = useEu();
  const [cadastro, setCadastro] = useState<{ id: string; qr: string; segredo: string }>();
  const [codigo, setCodigo] = useState("");
  const { ocupado, erro, executar } = useAcao();

  const comecar = () =>
    executar(async () => {
      const { mfa } = await contas();
      // Um cadastro começado e abandonado impediria o novo.
      const { data: fatores } = await mfa.listFactors();
      for (const f of fatores?.all ?? []) if (f.status === "unverified") await mfa.unenroll({ factorId: f.id });
      const { data, error } = await mfa.enroll({ factorType: "totp", issuer: "Trabalho de Campo" });
      if (error) throw new ErroApi("Não foi possível começar. Tente de novo.", 0);
      setCadastro({ id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret });
    });
  const confirmar = () =>
    executar(async () => {
      const { mfa } = await contas();
      const { error } = await mfa.challengeAndVerify({ factorId: cadastro!.id, code: codigo.trim() });
      if (error) throw new ErroApi("Código incorreto ou vencido. Confira e tente de novo.", 0);
      setCadastro(undefined);
      setCodigo("");
      await atualizar();
    });
  const desativar = () =>
    executar(async () => {
      const { mfa } = await contas();
      const { data } = await mfa.listFactors();
      for (const f of data?.all ?? []) {
        const { error } = await mfa.unenroll({ factorId: f.id });
        if (error) throw new ErroApi("Não foi possível desativar. Saia, entre de novo e repita.", 0);
      }
      await atualizar();
    });

  return (
    <div className="space-y-4">
      <p>
        Além da senha, a entrada pede um código de 6 números gerado por um aplicativo no celular, como o Google
        Authenticator. É opcional e recomendado para administração e coordenação.
      </p>
      <Erro>{erro}</Erro>
      {eu.segundo_fator ? (
        <>
          <p className="font-semibold text-verde-texto">✔ Ativado</p>
          <Botao
            tipo="secundario"
            disabled={ocupado}
            onClick={() => window.confirm("Desativar o código de segurança?") && void desativar()}
          >
            Desativar
          </Botao>
        </>
      ) : cadastro ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void confirmar();
          }}
        >
          <p>1. No aplicativo de códigos, leia esta imagem ou digite a chave.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada na hora, em data: */}
          <img src={cadastro.qr} alt="Código QR para o aplicativo de códigos" width={200} height={200} />
          <p>
            Chave: <code className="break-all">{cadastro.segredo}</code>
          </p>
          <Campo
            rotulo="2. Código de 6 números"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            pattern="\s*[0-9]{6}\s*"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
          />
          <Botao type="submit" disabled={ocupado}>
            Confirmar
          </Botao>
        </form>
      ) : (
        <Botao disabled={ocupado} onClick={comecar}>
          Ativar código de segurança
        </Botao>
      )}
    </div>
  );
}

/** Troca da senha pela própria pessoa, com a senha atual (ASVS 5.0, 6.2.2 e 6.2.3). As regras ficam no servidor. */
function TrocarSenha() {
  const router = useRouter();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repeticao, setRepeticao] = useState("");
  const [trocada, setTrocada] = useState(false);
  const { ocupado, erro, executar } = useAcao();

  if (trocada)
    return (
      <div className="space-y-4">
        <Sucesso>Senha trocada. Todas as sessões foram encerradas, inclusive as dos aparelhos de coleta.</Sucesso>
        <Botao onClick={() => router.replace("/entrar")}>Entrar com a senha nova</Botao>
      </div>
    );
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void executar(async () => {
          if (nova !== repeticao) throw new ErroApi("As duas senhas novas não são iguais. Digite de novo.", 0);
          await api("/eu/senha", "POST", { atual, nova });
          await (await contas()).signOut({ scope: "local" });
          setTrocada(true);
        });
      }}
    >
      <p>Use pelo menos 10 caracteres. Uma frase fácil de lembrar serve bem. Senhas muito usadas são recusadas.</p>
      <Erro>{erro}</Erro>
      <Campo
        rotulo="Senha atual"
        type="password"
        autoComplete="current-password"
        required
        value={atual}
        onChange={(e) => setAtual(e.target.value)}
      />
      <Campo
        rotulo="Senha nova"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        value={nova}
        onChange={(e) => setNova(e.target.value)}
      />
      <Campo
        rotulo="Repita a senha nova"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        value={repeticao}
        onChange={(e) => setRepeticao(e.target.value)}
      />
      <p className="text-sm">
        Ao trocar, você sai de todas as sessões, inclusive nos aparelhos de coleta, e entra de novo com a senha nova.
      </p>
      <Botao type="submit" disabled={ocupado}>
        Trocar a senha
      </Botao>
    </form>
  );
}

export default function MeuPerfil() {
  const { eu, atualizar } = useEu();
  const [nome, setNome] = useState(eu.nome);
  const [salvo, setSalvo] = useState(false);
  const dados = useAcao();
  const pedido = useAcao();

  return (
    <>
      <h1 className="text-2xl font-bold">Meu perfil</h1>
      <Cartao titulo="Meus dados">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvo(false);
            setSalvo(
              await dados.executar(async () => {
                await api("/eu", "PATCH", { nome });
                await atualizar();
              }),
            );
          }}
        >
          <Erro>{dados.erro}</Erro>
          <Sucesso>{salvo && "Nome salvo."}</Sucesso>
          <Campo
            rotulo="Nome"
            required
            minLength={2}
            maxLength={120}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setSalvo(false);
            }}
          />
          <p>
            <strong>E-mail:</strong> {eu.email}
          </p>
          <Botao type="submit" disabled={dados.ocupado}>
            Salvar nome
          </Botao>
        </form>
      </Cartao>
      <Cartao titulo="Perfil na plataforma">
        <p>
          <strong>{PERFIS[eu.perfil]}</strong>
        </p>
        <Erro>{pedido.erro}</Erro>
        {eu.perfil === "campo" &&
          (eu.solicitacao?.situacao === "pendente" ? (
            <p role="status" className="mt-2 font-semibold text-ambar-texto">
              ⏳ Pedido de perfil de pesquisador enviado. Aguarde a administração.
            </p>
          ) : (
            <div className="mt-2 space-y-3">
              {eu.solicitacao?.situacao === "negada" && <p>Seu último pedido não foi aceito.</p>}
              <p>Para criar pesquisas, peça o perfil de pesquisador.</p>
              <Botao
                disabled={pedido.ocupado}
                onClick={() =>
                  pedido.executar(async () => {
                    await api("/eu/solicitacao-perfil", "POST");
                    await atualizar();
                  })
                }
              >
                Pedir perfil de pesquisador
              </Botao>
            </div>
          ))}
      </Cartao>
      <Cartao titulo="Senha">
        <TrocarSenha />
      </Cartao>
      <Cartao titulo="Código de segurança na entrada">
        <SegundoFator />
      </Cartao>
      <Cartao titulo="Meus aparelhos de coleta">
        <p className="mb-3">Perdeu um celular? Desligue-o aqui: ele deixa de enviar e, se você pedir, apaga os dados guardados nele.</p>
        <Aparelhos rota="/coleta/dispositivos" />
      </Cartao>
    </>
  );
}
