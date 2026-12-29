"use client";

import { comecarRetificacao, descartar, lerFormulario } from "@/lib/coleta/acoes";
import { conteudo, formulariosLocais, lerPacotes, type ConteudoFormulario, type FormularioLocal } from "@/lib/coleta/banco";
import { dentroDoPeriodo, textoDaResposta } from "@/lib/coleta/regras";
import { chave } from "@/lib/coleta/sessao";
import { aplicarSaltos, perguntas } from "@/lib/formulario/esquema";
import { useColeta, useLocal } from "./contexto";
import { Alerta, Bloco, Botao, plural, quando, Tela } from "./ui";

const SITUACAO = {
  rascunho: "Em preenchimento",
  pendente: "Esperando envio",
  enviado: "Enviado",
} as const;

async function lerLista(pesquisaId: string) {
  const k = chave();
  const pacote = (await lerPacotes(k)).find((p) => p.id === pesquisaId);
  const nomes = new Map(pacote?.municipios.map((m) => [m.codigo, m.nome]));
  const formularios = (await formulariosLocais(pesquisaId)).sort(
    (a, b) => b.criado_em - a.criado_em,
  );
  const itens: { f: FormularioLocal; c: ConteudoFormulario; local: string }[] = [];
  for (const f of formularios) {
    const c = await conteudo(k, f);
    const atual = c.edicao ?? c.revisoes.at(-1);
    itens.push({ f, c, local: [nomes.get(atual?.municipio ?? 0), atual?.localidade].filter(Boolean).join(" · ") });
  }
  return { pacote, itens };
}

export function Formularios({ pesquisaId }: { pesquisaId: string }) {
  const { ir, voltar } = useColeta();
  const { dados, erro } = useLocal(() => lerLista(pesquisaId), [pesquisaId]);
  const grupos = [
    { titulo: "Em preenchimento", itens: dados?.itens.filter((i) => i.f.situacao === "rascunho" || i.f.editando) ?? [] },
    { titulo: "Esperando envio", itens: dados?.itens.filter((i) => i.f.situacao === "pendente" && !i.f.editando) ?? [] },
    { titulo: "Enviados", itens: dados?.itens.filter((i) => i.f.situacao === "enviado" && !i.f.editando) ?? [] },
  ];
  return (
    <Tela titulo={dados?.pacote ? `Formulários · ${dados.pacote.nome}` : "Formulários"} voltar={voltar}>
      <Alerta>{erro}</Alerta>
      {dados && !dados.itens.length && <p className="text-lg">Nenhum formulário neste aparelho.</p>}
      {grupos
        .filter((g) => g.itens.length)
        .map((g) => (
          <Bloco key={g.titulo} titulo={`${g.titulo} (${g.itens.length})`}>
            <ul className="space-y-2">
              {g.itens.map(({ f, local }) => (
                <li key={f.id}>
                  <button
                    type="button"
                    className="min-h-12 w-full rounded-lg border-2 border-borda bg-creme px-3 py-2 text-left"
                    onClick={() => ir({ nome: "formulario", id: f.id })}
                  >
                    <span className="block font-bold">Formulário de {quando(f.criado_em)}</span>
                    {local && <span className="block">{local}</span>}
                    {f.mensagem && <span className="block font-bold text-terra-600">Não aceito: {f.mensagem}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </Bloco>
        ))}
    </Tela>
  );
}

async function lerDetalhe(id: string) {
  const k = chave();
  const [f, c] = await lerFormulario(k, id);
  const pacote = (await lerPacotes(k)).find((p) => p.id === f.pesquisa_id);
  return { f, c, pacote, definicao: pacote?.versoes[String(c.versao)] };
}

export function Detalhe({ id }: { id: string }) {
  const { ir, voltar, recarregar } = useColeta();
  const { dados, erro } = useLocal(() => lerDetalhe(id), [id]);
  if (!dados)
    return (
      <Tela titulo="Formulário" voltar={voltar}>
        {erro ? <Alerta>{erro}</Alerta> : <p role="status">Abrindo…</p>}
      </Tela>
    );
  const { f, c, pacote, definicao } = dados;
  const ultima = c.revisoes.at(-1);
  const nomes = new Map(pacote?.municipios.map((m) => [m.codigo, m.nome]));
  const podeRetificar = Boolean(ultima && !c.edicao && pacote && dentroDoPeriodo(pacote));
  const exibidas = definicao && ultima ? aplicarSaltos(definicao, ultima.respostas).exibidas : new Set();

  return (
    <Tela titulo={`Formulário de ${quando(f.criado_em)}`} voltar={voltar}>
      <Alerta>{erro}</Alerta>
      <p className="text-lg font-bold">
        {f.editando && c.revisoes.length ? "Retificação em andamento" : SITUACAO[f.situacao]}
        {f.situacao === "enviado" && f.enviado_em && ` em ${quando(f.enviado_em)}`}
      </p>
      {f.mensagem && <Alerta>A coordenação ainda não recebeu: {f.mensagem}</Alerta>}

      <div className="flex flex-wrap gap-2">
        {c.edicao && <Botao onClick={() => ir({ nome: "preencher", id })}>{c.revisoes.length ? "Continuar a retificação" : "Continuar o preenchimento"}</Botao>}
        {podeRetificar && (
          <Botao
            onClick={async () => {
              await comecarRetificacao(chave(), id);
              recarregar();
              ir({ nome: "preencher", id });
            }}
          >
            Retificar
          </Botao>
        )}
        {c.edicao && (
          <Botao
            variante="secundario"
            onClick={async () => {
              const pergunta = c.revisoes.length
                ? "Desistir da retificação? O formulário volta a ser como estava."
                : "Descartar este formulário? As respostas serão apagadas.";
              if (!window.confirm(pergunta)) return;
              await descartar(chave(), id, pacote);
              recarregar();
              if (!c.revisoes.length) voltar();
            }}
          >
            {c.revisoes.length ? "Desistir da retificação" : "Descartar"}
          </Botao>
        )}
      </div>
      {ultima && !podeRetificar && !c.edicao && pacote && !dentroDoPeriodo(pacote) && (
        <p>O período da pesquisa terminou: não é mais possível retificar.</p>
      )}

      {ultima && definicao && (
        <Bloco titulo={c.revisoes.length > 1 ? `Respostas (revisão ${c.revisoes.length})` : "Respostas"}>
          <p>
            Município: {nomes.get(ultima.municipio) ?? ultima.municipio}
            {ultima.localidade && ` · ${ultima.localidade}`}
          </p>
          <dl className="space-y-3">
            {[...perguntas(definicao)]
              .filter(([, , p]) => p.tipo !== "nota" && exibidas.has(p))
              .map(([, , p]) => (
                <div key={p.variavel}>
                  <dt className="font-bold">{p.enunciado}</dt>
                  <dd>{textoDaResposta(p, ultima.respostas[p.variavel])}</dd>
                </div>
              ))}
          </dl>
          {ultima.comentario && (
            <p>
              <strong>Comentário:</strong> {ultima.comentario}
            </p>
          )}
        </Bloco>
      )}

      {c.revisoes.length > 1 && (
        <Bloco titulo="Histórico">
          <ol className="space-y-2">
            {c.revisoes.map((r, i) => (
              <li key={r.id}>
                <strong>{i === 0 ? "Original" : `Retificação ${i}`}</strong> · {quando(r.criada_em)}
                {r.motivo && <span className="block">Motivo: {r.motivo}</span>}
                <span className="block text-sm">{c.recebidas.includes(r.id) ? "Enviada" : "Esperando envio"}</span>
              </li>
            ))}
          </ol>
          <p className="text-sm">{plural(c.revisoes.length, "revisão guardada", "revisões guardadas")}. As anteriores não são apagadas.</p>
        </Bloco>
      )}
    </Tela>
  );
}
