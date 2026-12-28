"use client";

// Exportação dos dados (plano, seção 6.5.5): CSV para Excel em português, TSV ou XLSX, com dicionário, metadados e
// lista de mídias. Pseudonimizada por padrão; a identificada é só da coordenação e fica registrada na auditoria.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { CamposFiltros } from "@/components/web/analise/Filtros";
import { Botao, Campo, Cartao, Erro, Escolha, Sucesso, useAcao, useDados } from "@/components/web/ui";
import { api, baixar } from "@/lib/api";
import { limparFiltros, type Ausentes, type Filtros, type Preparo } from "@/lib/analise";

const FORMATOS = {
  csv: "CSV para Excel em português (ponto e vírgula)",
  tsv: "TSV (tabulação, ponto decimal: R, Python, SPSS)",
  xlsx: "Planilha XLSX (Excel, LibreOffice)",
} as const;
const VALORES = { codigos: "Códigos (1, 2, 3…), para análise estatística", rotulos: "Rótulos (Feminino, Masculino…)" } as const;
const COORDENADAS = {
  municipio: "Só o município (padrão)",
  arredondadas: "Arredondadas (cerca de 1 km)",
  removidas: "Sem localização",
  exatas: "Exatas (só na exportação identificada)",
} as const;

function CodigosDeAusentes({ pesquisa, atuais }: { pesquisa: string; atuais: Ausentes }) {
  const [codigos, setCodigos] = useState(atuais);
  const [salvo, setSalvo] = useState(false);
  const { ocupado, erro, executar } = useAcao();
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSalvo(false);
        if (await executar(() => api(`/pesquisas/${pesquisa}/ausentes`, "PUT", codigos))) setSalvo(true);
      }}
    >
      <p className="text-sm">
        Valem só nos arquivos exportados e nos scripts. Escolha números que não possam ser respostas (fora dos mínimos e
        máximos das perguntas).
      </p>
      <Erro>{erro}</Erro>
      {salvo && <Sucesso>Códigos salvos. Valem para as próximas exportações.</Sucesso>}
      <div className="grid gap-4 md:grid-cols-2">
        <Campo
          rotulo="Não se aplica, em números"
          type="number"
          required
          value={Number.isNaN(codigos.nsa_numero) ? "" : codigos.nsa_numero}
          onChange={(e) => setCodigos({ ...codigos, nsa_numero: e.target.valueAsNumber })}
        />
        <Campo
          rotulo="Sem resposta, em números"
          type="number"
          required
          value={Number.isNaN(codigos.sr_numero) ? "" : codigos.sr_numero}
          onChange={(e) => setCodigos({ ...codigos, sr_numero: e.target.valueAsNumber })}
        />
        <Campo
          rotulo="Não se aplica, em textos"
          maxLength={20}
          value={codigos.nsa_texto}
          onChange={(e) => setCodigos({ ...codigos, nsa_texto: e.target.value })}
        />
        <Campo
          rotulo="Sem resposta, em textos"
          ajuda="Pode ficar em branco."
          maxLength={20}
          value={codigos.sr_texto}
          onChange={(e) => setCodigos({ ...codigos, sr_texto: e.target.value })}
        />
      </div>
      <Botao type="submit" disabled={ocupado}>
        Salvar códigos
      </Botao>
    </form>
  );
}

export default function PaginaExportar() {
  const { id } = useParams<{ id: string }>();
  const { dados: preparo, erro } = useDados<Preparo>(`/pesquisas/${id}/analise`);
  const [filtros, setFiltros] = useState<Filtros>({});
  const [formato, setFormato] = useState<keyof typeof FORMATOS>("csv");
  const [valores, setValores] = useState<keyof typeof VALORES>("codigos");
  const [coordenadas, setCoordenadas] = useState<keyof typeof COORDENADAS>("municipio");
  const [identificada, setIdentificada] = useState(false);
  const [baixado, setBaixado] = useState(false);
  const { ocupado, erro: erroExportar, executar } = useAcao();

  if (!preparo) return erro ? <Erro>{erro}</Erro> : <p role="status">Carregando…</p>;
  const opcoesCoordenadas = Object.fromEntries(
    Object.entries(COORDENADAS).filter(([c]) => identificada || c !== "exatas"),
  ) as Record<keyof typeof COORDENADAS, string>;

  return (
    <>
      <Link href={`/pesquisas/${id}/analise`} className="font-semibold underline">
        ← Voltar à análise
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Exportar dados</h1>
        <p>{preparo.pesquisa.nome}</p>
        <p className="text-sm">
          O arquivo traz os dados (um formulário por linha, na revisão mais recente), o dicionário de variáveis, os dados da
          exportação e a lista de fotos, áudios e vídeos, com o link da página de cada formulário.
        </p>
      </div>

      <Cartao titulo="Filtros">
        <CamposFiltros preparo={preparo} filtros={filtros} aoMudar={setFiltros} />
      </Cartao>

      <Cartao titulo="Arquivo">
        <div className="grid gap-4 md:grid-cols-2">
          <Escolha rotulo="Formato" opcoes={FORMATOS} valor={formato} aoMudar={setFormato} />
          <Escolha rotulo="Respostas de escolha" opcoes={VALORES} valor={valores} aoMudar={setValores} />
          <Escolha rotulo="Localização" opcoes={opcoesCoordenadas} valor={coordenadas} aoMudar={setCoordenadas} />
        </div>
        {preparo.pode_identificada && (
          <fieldset className="mt-4 rounded-lg border-2 border-terra-600 p-3">
            <legend className="px-1 font-bold">Coordenação</legend>
            <label className="flex min-h-11 items-center gap-2 font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={identificada}
                onChange={(e) => {
                  setIdentificada(e.target.checked);
                  if (!e.target.checked && coordenadas === "exatas") setCoordenadas("municipio");
                }}
              />
              Exportação identificada (CPF, nomes e comentários em claro)
            </label>
            {identificada && (
              <p className="text-sm">
                <span aria-hidden="true">⚠ </span>
                <strong>Atenção:</strong> o arquivo terá dados pessoais. A exportação fica registrada na auditoria; guarde o
                arquivo em local protegido e não o envie por e-mail ou aplicativo de mensagens.
              </p>
            )}
          </fieldset>
        )}
        <Erro>{erroExportar}</Erro>
        {baixado && <Sucesso>Arquivo gerado. Confira a pasta de downloads.</Sucesso>}
        <Botao
          className="mt-4"
          disabled={ocupado}
          onClick={async () => {
            setBaixado(false);
            const corpo = {
              filtros: limparFiltros(filtros),
              formato,
              rotulos: valores === "rotulos",
              coordenadas,
              identificada,
              endereco: window.location.origin,
            };
            if (await executar(() => baixar(`/pesquisas/${id}/exportacoes`, corpo))) setBaixado(true);
          }}
        >
          {ocupado ? "Gerando o arquivo…" : "Baixar arquivo"}
        </Botao>
      </Cartao>

      {preparo.pode_identificada && (
        <Cartao titulo="Códigos de valores ausentes">
          <CodigosDeAusentes pesquisa={id} atuais={preparo.ausentes} />
        </Cartao>
      )}
    </>
  );
}
