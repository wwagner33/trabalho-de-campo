"use client";

import Link from "next/link";
import { useState } from "react";
import { CamposPesquisa } from "@/components/web/CamposPesquisa";
import { Equipe } from "@/components/web/Equipe";
import { EscolherLocalidades } from "@/components/web/Localidades";
import { Botao, Cartao, Erro, ESTILO_BOTAO, useAcao, useDados } from "@/components/web/ui";
import { api } from "@/lib/api";
import { metaValida, type Dados, type Meta, type Pesquisa } from "@/lib/pesquisas";

const PASSOS = ["Dados básicos", "Localidades", "Equipe", "Formulário"];

function PassoEquipe({ id }: { id: string }) {
  const { dados, erro, recarregar } = useDados<Pesquisa>(`/pesquisas/${id}`);
  if (!dados) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  return <Equipe pesquisaId={id} membros={dados.equipe ?? []} podeGerir aoMudar={recarregar} />;
}

export default function NovaPesquisa() {
  const [passo, setPasso] = useState(0);
  const [dados, setDados] = useState<Dados>({ nome: "", descricao: "", inicio: "", fim: "" });
  const [metas, setMetas] = useState<Meta[]>([]);
  const [id, setId] = useState("");
  const { ocupado, erro, executar } = useAcao();

  const criar = () =>
    executar(async () => {
      const municipios = metas.map(({ codigo, meta }) => ({ codigo, meta }));
      const r = await api<{ id: string }>("/pesquisas", "POST", { ...dados, municipios });
      setId(r.id);
      setPasso(2);
    });

  return (
    <>
      <h1 className="text-2xl font-bold">Nova pesquisa</h1>
      <ol className="flex flex-wrap gap-2" aria-label="Passos">
        {PASSOS.map((nome, i) => (
          <li
            key={nome}
            aria-current={i === passo ? "step" : undefined}
            className={`rotulo rounded-full border-2 px-3 py-1 text-sm font-bold ${
              i === passo ? "border-terra-700 bg-terra-700 text-white" : "border-borda bg-white"
            }`}
          >
            {i < passo ? "✔" : `${i + 1}.`} {nome}
          </li>
        ))}
      </ol>
      <Erro>{erro}</Erro>
      {passo === 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPasso(1);
          }}
        >
          <Cartao titulo="Dados básicos">
            <CamposPesquisa dados={dados} aoMudar={setDados} />
            <Botao type="submit" className="mt-5">
              Continuar
            </Botao>
          </Cartao>
        </form>
      )}
      {passo === 1 && (
        <Cartao titulo="Localidades e metas">
          <EscolherLocalidades metas={metas} aoMudar={setMetas} />
          <div className="mt-5 flex flex-wrap gap-3">
            <Botao tipo="secundario" onClick={() => setPasso(0)}>
              Voltar
            </Botao>
            <Botao disabled={ocupado || !metas.length || metas.some((m) => !metaValida(m.meta))} onClick={criar}>
              {ocupado ? "Criando…" : "Criar pesquisa e continuar"}
            </Botao>
          </div>
        </Cartao>
      )}
      {passo === 2 && (
        <Cartao titulo="Equipe">
          <PassoEquipe id={id} />
          <Botao className="mt-5" onClick={() => setPasso(3)}>
            Continuar
          </Botao>
        </Cartao>
      )}
      {passo === 3 && (
        <Cartao titulo="Formulário">
          <p>
            A pesquisa foi criada como rascunho. Agora monte o formulário: escreva as perguntas no construtor ou importe um
            arquivo Markdown. A coleta só pode começar depois que a coordenação publicar a primeira versão.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={`/pesquisas/${id}/formulario`} className={ESTILO_BOTAO.primario}>
              Montar o formulário
            </Link>
            <Link href={`/pesquisas/${id}`} className={ESTILO_BOTAO.secundario}>
              Ver a pesquisa
            </Link>
          </div>
        </Cartao>
      )}
    </>
  );
}
