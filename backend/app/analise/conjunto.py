"""Conjunto de dados de uma pesquisa: uma linha por formulário, na revisão mais recente (plano, seções 6.2.3 e 6.5).

Padrão Repositório (FOWLER, 2002): é o único lugar que lê os formulários recebidos para análise e exportação. As
técnicas, os gráficos, a exportação e o relatório recebem um `Conjunto` pronto e não conhecem as tabelas do banco.

- As colunas vêm do dicionário de variáveis das versões publicadas do formulário (a mais recente primeiro; variáveis
  que só existiam em versões antigas vêm depois). A múltipla escolha gera uma coluna 0/1 por opção.
- Os ausentes ficam numa tabela à parte, com o motivo: "Não se aplica" (pergunta não exibida pelos saltos, ou que não
  existia na versão respondida) e "Sem resposta" (pergunta exibida e deixada em branco). As análises excluem os dois e
  informam quantos são de cada tipo; a exportação escreve os códigos da pesquisa.
- No modo pseudonimizado (o padrão para todos), as variáveis sensíveis recebem o tratamento do formulário (ver
  app/dominio/pseudonimo.py), o comentário de quem coletou sai e as coordenadas seguem a opção escolhida.
"""

import math
from dataclasses import dataclass, field, replace
from datetime import date, datetime
from typing import Literal
from uuid import UUID

import numpy as np
import pandas as pd
from fastapi import HTTPException
from sqlalchemy import Connection

from app.banco import linha, linhas
from app.coleta import FUSO
from app.dominio import condicao, pseudonimo
from app.dominio.formulario import aplicar_saltos, colunas, perguntas

NSA, SR = "nsa", "sr"
ROTULO_AUSENTE = {NSA: "Não se aplica", SR: "Sem resposta"}
PADRAO_AUSENTES = {"nsa_numero": -7, "sr_numero": -9, "nsa_texto": "NSA", "sr_texto": ""}
LIMITE_FORMULARIOS = 50_000

Coordenadas = Literal["exatas", "arredondadas", "municipio", "removidas"]
Tratamento = Literal["pseudonimizado", "identificado"]
CASAS_ARREDONDADAS = 2  # cerca de 1,1 km na latitude

# Papel de cada variável nas análises (seção 6.5.1): quais técnicas a aceitam.
ESCALAR, ORDINAL, NOMINAL, OPCAO, OUTRO = "escalar", "ordinal", "nominal", "opcao", "outro"


@dataclass
class Variavel:
    nome: str  # nome da coluna
    origem: str  # variável da pergunta (na múltipla escolha, a coluna é origem_valor)
    enunciado: str
    tipo: str  # tipo da pergunta; depois de generalizada: "faixa" ou "ano"; com hash: "codigo"
    mensuracao: str | None
    sensivel: str  # tratamento previsto no formulário ("" se nenhum)
    opcoes: list[dict] = field(default_factory=list)  # {"valor", "rotulo"}
    opcao: dict | None = None  # múltipla escolha: a opção desta coluna
    tratamento: str = ""  # o que foi aplicado neste conjunto: "", "hash", "generalizar"

    @property
    def papel(self) -> str:
        if self.tipo == "multipla_escolha":
            return OPCAO
        if self.tipo in ("inteiro", "decimal", "ano") or (self.tipo == "escala" and self.mensuracao == "escalar"):
            return ESCALAR
        if self.tipo in ("escala", "faixa") or (self.tipo == "escolha_unica" and self.mensuracao == "ordinal"):
            return ORDINAL
        if self.tipo == "escolha_unica":
            return NOMINAL
        return OUTRO  # texto, data, hora, mídias e códigos do HMAC (um por pessoa: nada a contar)

    @property
    def numerica(self) -> bool:
        return self.tipo in ("inteiro", "decimal", "escala", "escolha_unica", "multipla_escolha", "faixa", "ano")

    def rotulo(self, valor) -> str:
        """Rótulo de um código (opções da pergunta, faixas ou o próprio valor)."""
        if self.opcao is not None:
            return {1: "Sim", 0: "Não"}.get(int(valor), str(valor)) if _numero(valor) else str(valor)
        for o in self.opcoes:
            if _numero(valor) and _numero(o["valor"]) and float(o["valor"]) == float(valor):
                return o["rotulo"]
        return formatar_numero(valor) if _numero(valor) else str(valor)

    def descricao(self) -> dict:
        return {
            "nome": self.nome,
            "origem": self.origem,
            "enunciado": self.enunciado + (f" — {self.opcao['rotulo']}" if self.opcao else ""),
            "tipo": self.tipo,
            "mensuracao": self.mensuracao,
            "papel": self.papel,
            "sensivel": self.sensivel,
            "tratamento": self.tratamento,
            "opcoes": self.opcoes
            if self.opcao is None
            else [{"valor": 1, "rotulo": "Sim"}, {"valor": 0, "rotulo": "Não"}],
        }


@dataclass(frozen=True)
class Filtros:
    municipio: int | None = None
    coletor: UUID | None = None
    inicio: date | None = None
    fim: date | None = None
    # Subgrupo: só os formulários em que a variável tem este valor (já tratado: um código, uma faixa).
    variavel: str | None = None
    valor: float | str | None = None

    def vazios(self) -> bool:
        return all(v is None for v in (self.municipio, self.coletor, self.inicio, self.fim, self.variavel))


@dataclass
class Conjunto:
    pesquisa: dict
    variaveis: list[Variavel]
    meta: pd.DataFrame  # colunas de identificação do formulário (id, município, coletor, datas, localização)
    valores: pd.DataFrame  # uma coluna por variável; NaN (ou None) nos ausentes
    ausencia: pd.DataFrame  # mesmas colunas: "", "nsa" ou "sr"
    tratamento: Tratamento
    coordenadas: Coordenadas
    filtros: Filtros
    versoes: list[int]
    descricao_filtros: list[str]
    ausentes: dict = field(default_factory=lambda: dict(PADRAO_AUSENTES))

    def __len__(self) -> int:
        return len(self.meta)

    def variavel(self, nome: str) -> Variavel:
        for v in self.variaveis:
            if v.nome == nome:
                return v
        raise HTTPException(422, f"A variável {nome} não existe neste conjunto de dados.")

    def da_pergunta(self, origem: str) -> list[Variavel]:
        return [v for v in self.variaveis if v.origem == origem]


def _numero(x) -> bool:
    return isinstance(x, int | float | np.integer | np.floating) and not isinstance(x, bool) and math.isfinite(x)


def formatar_numero(n) -> str:
    """Inteiros sem casas; demais com até 6 casas significativas depois da vírgula, como nas análises."""
    if float(n).is_integer():
        return str(int(n))
    return f"{float(n):.6g}".replace(".", ",")


# ------------------------------------------------------------------------------------------------ variáveis


def _variaveis(versoes: dict[int, dict]) -> list[Variavel]:
    """Dicionário das versões publicadas, da mais recente para a mais antiga, sem repetir colunas."""
    vistas, lista = set(), []
    for numero in sorted(versoes, reverse=True):
        for _, _, p in perguntas(versoes[numero]):
            for coluna in colunas(p):
                if coluna in vistas:
                    continue
                vistas.add(coluna)
                opcao = None
                if p["tipo"] == "multipla_escolha":
                    opcao = next(o for o in p["opcoes"] if f"{p['variavel']}_{o['valor']}" == coluna)
                lista.append(
                    Variavel(
                        nome=coluna,
                        origem=p["variavel"],
                        enunciado=p["enunciado"],
                        tipo=p["tipo"],
                        mensuracao=p["mensuracao"],
                        sensivel=p["sensivel"] or "",
                        opcoes=_pontos(p)
                        if p["tipo"] == "escala"
                        else [{"valor": o["valor"], "rotulo": o["rotulo"]} for o in p["opcoes"]],
                        opcao=opcao,
                    )
                )
    return lista


def _pontos(p: dict) -> list[dict]:
    """Pontos de uma escala, com os rótulos das pontas (ex.: "1 (Discordo totalmente)", "2", ..., "5 (Concordo)")."""
    if p["min"] is None or p["max"] is None:
        return []
    pontos = []
    for k in range(int(p["min"]), int(p["max"]) + 1):
        ponta = p["rotulo_min"] if k == p["min"] else p["rotulo_max"] if k == p["max"] else None
        pontos.append({"valor": k, "rotulo": f"{k} ({ponta})" if ponta else str(k)})
    return pontos


def _valor(p: dict, bruto):
    """Resposta como entra na tabela: número, texto (data, hora, texto) ou lista de mídias."""
    if p["tipo"] in ("inteiro", "decimal", "escala", "escolha_unica"):
        return float(bruto) if _numero(bruto) else None
    if p["tipo"] in ("imagem", "audio", "video"):
        return ", ".join(bruto) if isinstance(bruto, list) else str(bruto)
    return str(bruto)


def _linha_de_valores(versao: dict, respostas: dict, variaveis: list[Variavel]) -> tuple[dict, dict]:
    """Valores e motivos de ausência de um formulário, coluna a coluna."""
    da_versao = {p["variavel"]: p for _, _, p in perguntas(versao) if p["variavel"]}
    _, nao_exibidas = aplicar_saltos(versao, respostas)
    nao_exibidas = set(nao_exibidas)
    valores, ausencia = {}, {}
    for v in variaveis:
        p = da_versao.get(v.origem)
        if p is None or v.origem in nao_exibidas or (v.opcao is not None and v.nome not in colunas(p)):
            valores[v.nome], ausencia[v.nome] = None, NSA
            continue
        bruto = respostas.get(v.origem)
        if not condicao.respondida(bruto):
            valores[v.nome], ausencia[v.nome] = None, SR
            continue
        if v.opcao is not None:
            escolhidas = bruto if isinstance(bruto, list) else [bruto]
            valores[v.nome] = (
                1.0 if any(_numero(e) and float(e) == float(v.opcao["valor"]) for e in escolhidas) else 0.0
            )
        else:
            valores[v.nome] = _valor(p, bruto)
        ausencia[v.nome] = "" if valores[v.nome] is not None else SR
    return valores, ausencia


# ---------------------------------------------------------------------------------------------- tratamento


def _pseudonimizar(c: Conjunto) -> None:
    """Aplica o tratamento de cada variável sensível (estratégias de app/dominio/pseudonimo.py)."""
    chave = None
    mantidas = []
    for v in c.variaveis:
        if not v.sensivel:
            mantidas.append(v)
            continue
        if v.sensivel == "remover":
            c.valores = c.valores.drop(columns=v.nome)
            c.ausencia = c.ausencia.drop(columns=v.nome)
            continue
        if chave is None:
            chave = pseudonimo.chave_da_pesquisa(c.pesquisa["id"])
        funcao = pseudonimo.tratamentos(chave, v.tipo)[v.sensivel]
        coluna = c.valores[v.nome]
        validos = coluna.notna()
        c.valores[v.nome] = coluna.astype(object)
        c.valores.loc[validos, v.nome] = [funcao(x) for x in coluna[validos]]
        if v.sensivel == "hash":
            mantidas.append(replace(v, tipo="codigo", mensuracao="nominal", opcoes=[], tratamento="hash"))
        elif v.tipo == "data":
            c.valores[v.nome] = pd.to_numeric(c.valores[v.nome])
            mantidas.append(replace(v, tipo="ano", mensuracao="escalar", tratamento="generalizar"))
        else:
            c.valores[v.nome] = pd.to_numeric(c.valores[v.nome])
            inicios = sorted({int(x) for x in c.valores[v.nome].dropna()})
            inteiro = v.tipo == "inteiro"
            faixas = [{"valor": i, "rotulo": pseudonimo.rotulo_da_faixa(i, inteiro)} for i in inicios]
            mantidas.append(replace(v, tipo="faixa", mensuracao="ordinal", opcoes=faixas, tratamento="generalizar"))
    c.variaveis = mantidas
    c.meta = c.meta.drop(columns="comentario")


def _tratar_coordenadas(c: Conjunto) -> None:
    if c.coordenadas == "arredondadas":
        for coluna in ("latitude", "longitude"):
            c.meta[coluna] = c.meta[coluna].round(CASAS_ARREDONDADAS)
        c.meta = c.meta.drop(columns=["precisao_m", "municipio_gps"])
    elif c.coordenadas == "municipio":
        c.meta = c.meta.drop(columns=["latitude", "longitude", "precisao_m"])
    elif c.coordenadas == "removidas":
        c.meta = c.meta.drop(columns=["latitude", "longitude", "precisao_m", "municipio_gps"])


def _subgrupo(c: Conjunto) -> None:
    f = c.filtros
    if f.variavel is None:
        return
    v = c.variavel(f.variavel)
    coluna = c.valores[v.nome]
    if v.numerica:
        try:
            alvo = float(f.valor)
        except (TypeError, ValueError):
            raise HTTPException(422, f"O subgrupo de {v.nome} pede um valor numérico.") from None
        manter = coluna.notna() & (pd.to_numeric(coluna, errors="coerce") == alvo)
    else:
        manter = coluna.astype(str) == str(f.valor)
    manter = manter.to_numpy()
    c.meta, c.valores, c.ausencia = (t[manter].reset_index(drop=True) for t in (c.meta, c.valores, c.ausencia))


# ---------------------------------------------------------------------------------------------- montagem


def montar(
    banco: Connection,
    pesquisa: dict,
    filtros: Filtros | None = None,
    tratamento: Tratamento = "pseudonimizado",
    coordenadas: Coordenadas = "municipio",
) -> Conjunto:
    """Lê a pesquisa e devolve o conjunto de dados, já filtrado e tratado."""
    filtros = filtros or Filtros()
    if tratamento == "pseudonimizado" and coordenadas == "exatas":
        raise HTTPException(403, "Coordenadas exatas só na exportação identificada, feita pela coordenação.")
    versoes = {
        r["versao"]: r["definicao"]
        for r in linhas(
            banco,
            "select versao, definicao from formulario_versao where pesquisa_id = :p order by versao",
            p=pesquisa["id"],
        )
    }
    if not versoes:
        raise HTTPException(409, "A pesquisa ainda não tem formulário publicado.")
    ausentes = linha(banco, "select ausentes from pesquisa where id = :p", p=pesquisa["id"])["ausentes"]
    registros = linhas(
        banco,
        """
        select s.id::text as id, s.versao, s.revisao_atual as revisao, s.coletor_id::text as coletor_id,
               u.nome as coletor, r.municipio_codigo, m.nome as municipio, r.localidade,
               to_char(s.finalizada_em at time zone 'America/Fortaleza', 'YYYY-MM-DD HH24:MI:SS') as finalizada_em,
               to_char(s.recebida_em at time zone 'America/Fortaleza', 'YYYY-MM-DD HH24:MI:SS') as recebida_em,
               extensions.st_y(s.ponto) as latitude, extensions.st_x(s.ponto) as longitude, s.precisao_m,
               mg.nome as municipio_gps, r.comentario, r.respostas
        from submissao s
        join submissao_revisao r on r.submissao_id = s.id and r.numero = s.revisao_atual
        join municipio m on m.codigo = r.municipio_codigo
        join usuario u on u.id = s.coletor_id
        left join municipio mg on mg.codigo = s.municipio_detectado
        where s.pesquisa_id = :p
          and (cast(:municipio as integer) is null or r.municipio_codigo = cast(:municipio as integer))
          and (cast(:coletor as uuid) is null or s.coletor_id = cast(:coletor as uuid))
          and (cast(:inicio as date) is null or (s.finalizada_em at time zone 'America/Fortaleza')::date
               >= cast(:inicio as date))
          and (cast(:fim as date) is null or (s.finalizada_em at time zone 'America/Fortaleza')::date
               <= cast(:fim as date))
        order by s.finalizada_em, s.id
        limit :limite
        """,
        p=pesquisa["id"],
        municipio=filtros.municipio,
        coletor=str(filtros.coletor) if filtros.coletor else None,
        inicio=filtros.inicio,
        fim=filtros.fim,
        limite=LIMITE_FORMULARIOS + 1,
    )
    if len(registros) > LIMITE_FORMULARIOS:
        raise HTTPException(413, f"Mais de {LIMITE_FORMULARIOS} formulários: aplique um filtro.")
    variaveis = _variaveis(versoes)
    linhas_valores, linhas_ausencia = [], []
    for r in registros:
        v, a = _linha_de_valores(versoes[r["versao"]], r.pop("respostas"), variaveis)
        linhas_valores.append(v)
        linhas_ausencia.append(a)
    nomes = [v.nome for v in variaveis]
    meta = pd.DataFrame(
        registros,
        columns=[
            "id",
            "versao",
            "revisao",
            "coletor_id",
            "coletor",
            "municipio_codigo",
            "municipio",
            "localidade",
            "finalizada_em",
            "recebida_em",
            "latitude",
            "longitude",
            "precisao_m",
            "municipio_gps",
            "comentario",
        ],
    )
    valores = pd.DataFrame(linhas_valores, columns=nomes)
    for v in variaveis:
        if v.numerica:
            valores[v.nome] = pd.to_numeric(valores[v.nome])
    c = Conjunto(
        pesquisa=pesquisa,
        variaveis=variaveis,
        meta=meta,
        valores=valores,
        ausencia=pd.DataFrame(linhas_ausencia, columns=nomes).fillna(""),
        tratamento=tratamento,
        coordenadas=coordenadas,
        filtros=filtros,
        versoes=sorted(versoes),
        descricao_filtros=[],
        ausentes=PADRAO_AUSENTES | (ausentes or {}),
    )
    if tratamento == "pseudonimizado":
        _pseudonimizar(c)
    _tratar_coordenadas(c)
    _subgrupo(c)
    c.descricao_filtros = _descrever_filtros(banco, c)
    return c


def _descrever_filtros(banco: Connection, c: Conjunto) -> list[str]:
    f, partes = c.filtros, []
    if f.municipio is not None:
        m = linha(banco, "select nome from municipio where codigo = :c", c=f.municipio)
        partes.append(f"Município: {m['nome'] if m else f.municipio}")
    if f.coletor is not None:
        u = linha(banco, "select nome from usuario where id = :u", u=f.coletor)
        partes.append(f"Pessoa da equipe: {u['nome'] if u else f.coletor}")
    if f.inicio or f.fim:
        de = f.inicio.strftime("%d/%m/%Y") if f.inicio else "o início"
        ate = f.fim.strftime("%d/%m/%Y") if f.fim else "hoje"
        partes.append(f"Período: de {de} até {ate}")
    if f.variavel is not None:
        v = c.variavel(f.variavel)
        partes.append(f"Subgrupo: {v.nome} = {v.rotulo(f.valor) if v.numerica else f.valor}")
    return partes


def agora_texto() -> str:
    return datetime.now(FUSO).strftime("%d/%m/%Y %H:%M")
