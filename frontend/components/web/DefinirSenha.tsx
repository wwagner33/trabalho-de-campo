"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiAberta, contas, ErroApi, mensagem } from "@/lib/api";
import { Botao, Campo, Erro, useAcao } from "./ui";

export function DefinirSenha() {
  const router = useRouter();
  const [link, setLink] = useState<{ codigo: string; nome: string; email: string }>();
  const [invalido, setInvalido] = useState("");
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const { ocupado, erro, executar } = useAcao();

  useEffect(() => {
    // O código vem depois de "#": essa parte do endereço não é enviada a nenhum servidor.
    const codigo = window.location.hash.slice(1);
    apiAberta<{ nome: string; email: string }>("/acesso/consultar", { codigo })
      .then((d) => setLink({ codigo, ...d }))
      .catch((e) =>
        setInvalido(
          e instanceof ErroApi && e.situacao === 422 ? "Link incompleto. Copie o endereço inteiro." : mensagem(e),
        ),
      );
  }, []);

  if (invalido) return <Erro>{invalido}</Erro>;
  if (!link) return <p role="status">Conferindo o link…</p>;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void executar(async () => {
          if (senha !== repetida) throw new ErroApi("As duas senhas são diferentes.", 0);
          await apiAberta("/acesso/definir-senha", { codigo: link.codigo, senha });
          const { error } = await (await contas()).signInWithPassword({ email: link.email, password: senha });
          router.replace(error ? "/entrar" : "/pesquisas");
        });
      }}
    >
      <p>
        Olá, <strong>{link.nome}</strong>! Crie a senha da sua conta.
      </p>
      <Erro>{erro}</Erro>
      <Campo rotulo="E-mail" type="email" autoComplete="username" readOnly value={link.email} />
      <Campo
        rotulo="Nova senha"
        ajuda="No mínimo 10 caracteres. Uma frase curta é fácil de lembrar."
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        maxLength={72}
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
      />
      <Campo
        rotulo="Repita a senha"
        type="password"
        autoComplete="new-password"
        required
        value={repetida}
        onChange={(e) => setRepetida(e.target.value)}
      />
      <Botao type="submit" disabled={ocupado} className="w-full">
        {ocupado ? "Salvando…" : "Salvar e entrar"}
      </Botao>
    </form>
  );
}
