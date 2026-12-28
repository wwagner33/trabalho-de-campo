"""Análise, gráficos, scripts, relatório e exportação (plano, seções 6.5 e 5.6).

Fachada (GAMMA et al., 1994) sobre app/analise: cada rota confere a permissão, monta o conjunto (Repositório) e chama
a técnica, o gráfico ou o formato pedido (Estratégias registradas). Nada é guardado entre chamadas: a tela envia o que
quer ver, e o relatório e o script refazem os cálculos a partir do pedido (D52).

Permissões: análise, gráficos, relatório e exportação pseudonimizada para coordenação e pesquisadores; exportação
identificada só para a coordenação, sempre registrada na auditoria. Toda exportação entra na auditoria (D56).

Carga tardia (*lazy load*; FOWLER, 2002): os módulos de app/analise, que trazem pandas, SciPy, Matplotlib e
XlsxWriter, só são importados dentro das rotas, na primeira chamada. Os modelos de entrada usam os tipos leves de
app/analise/tipos.py. Assim, a partida a frio das rotas de sincronização e de gestão não paga as bibliotecas
científicas (ADR 0004), e um teste garante isso.
"""

import json
from datetime import date
from typing import TYPE_CHECKING, Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response
from pydantic import AnyHttpUrl, Field, StringConstraints, model_validator

from app.analise import tipos
from app.api.esquemas import Entrada
from app.api.pesquisas import exigir
from app.banco import Banco, auditar, linha, linhas
from app.dominio import permissoes
from app.dominio.formulario import perguntas
from app.sessao import Usuario

if TYPE_CHECKING:
    from app.analise import conjunto, graficos, tecnicas

router = APIRouter(tags=["análise"])

NomeVariavel = Annotated[str, StringConstraints(min_length=1, max_length=80)]
MAX_ITENS_RELATORIO = 30


class FiltrosEntrada(Entrada):
    municipio: int | None = None
    coletor: UUID | None = None
    inicio: date | None = None
    fim: date | None = None
    variavel: NomeVariavel | None = None
    valor: float | Annotated[str, StringConstraints(max_length=200)] | None = None

    @model_validator(mode="after")
    def coerente(self):
        if self.inicio and self.fim and self.fim < self.inicio:
            raise ValueError("O fim do período deve ser igual ou posterior ao início.")
        if (self.variavel is None) != (self.valor is None):
            raise ValueError("O subgrupo pede a variável e o valor.")
        return self

    def dominio(self) -> "conjunto.Filtros":
        from app.analise import conjunto

        return conjunto.Filtros(**self.model_dump())


class PedidoAnalise(Entrada):
    tecnica: Annotated[str, StringConstraints(max_length=40)]
    variaveis: Annotated[list[NomeVariavel], Field(min_length=1, max_length=40)]
    grupo: NomeVariavel | None = None
    grupos: Annotated[list[float], Field(max_length=40)] = []
    metodo: Literal["pearson", "spearman", "kendall"] = "pearson"

    def dominio(self) -> "tecnicas.Pedido":
        from app.analise import tecnicas

        return tecnicas.Pedido(self.tecnica, tuple(self.variaveis), self.grupo, tuple(self.grupos), self.metodo)


class PedidoGrafico(Entrada):
    tipo: tipos.TipoGrafico
    variaveis: Annotated[list[NomeVariavel], Field(max_length=20)] = []
    grupo: NomeVariavel | None = None

    def dominio(self) -> "graficos.PedidoGrafico":
        from app.analise import graficos

        return graficos.PedidoGrafico(self.tipo, tuple(self.variaveis), self.grupo)


class Analise(Entrada):
    filtros: FiltrosEntrada = FiltrosEntrada()
    pedido: PedidoAnalise


class Grafico(Entrada):
    filtros: FiltrosEntrada = FiltrosEntrada()
    pedido: PedidoGrafico
    formato: Literal["svg", "png"] = "svg"


class ItemRelatorio(Entrada):
    filtros: FiltrosEntrada = FiltrosEntrada()  # cada item guarda os filtros com que foi feito na tela
    analise: PedidoAnalise | None = None
    grafico: PedidoGrafico | None = None

    @model_validator(mode="after")
    def um_so(self):
        if (self.analise is None) == (self.grafico is None):
            raise ValueError("Cada item do relatório é uma análise ou um gráfico.")
        return self


class Relatorio(Entrada):
    itens: Annotated[list[ItemRelatorio], Field(min_length=1, max_length=MAX_ITENS_RELATORIO)]


class Exportacao(Entrada):
    filtros: FiltrosEntrada = FiltrosEntrada()
    formato: tipos.Formato = "csv"
    rotulos: bool = False
    coordenadas: tipos.Coordenadas = "municipio"
    identificada: bool = False
    endereco: Annotated[AnyHttpUrl, Field(max_length=200)] | None = None  # da tela, para os links das mídias


CodigoNumero = Annotated[int, Field(ge=-999_999, le=999_999)]
CodigoTexto = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]


class Ausentes(Entrada):
    nsa_numero: CodigoNumero
    sr_numero: CodigoNumero
    nsa_texto: CodigoTexto
    sr_texto: CodigoTexto

    @model_validator(mode="after")
    def distintos(self):
        if self.nsa_numero == self.sr_numero or self.nsa_texto == self.sr_texto:
            raise ValueError('"Não se aplica" e "Sem resposta" precisam de códigos diferentes.')
        return self


# ------------------------------------------------------------------------------------------------ auxiliares


def _montar(banco, usuario, pesquisa_id: UUID, filtros: FiltrosEntrada, acao: str = "analisar", **opcoes):
    from app.analise import conjunto

    p = exigir(banco, usuario, pesquisa_id, acao)
    return p, conjunto.montar(banco, p, filtros.dominio(), **opcoes)


def _nome_de(usuario: dict) -> str:
    return usuario.get("nome") or "pessoa da equipe"


def _anexo(conteudo: bytes, tipo: str, arquivo: str) -> Response:
    if len(conteudo) > tipos.LIMITE_BYTES:
        raise HTTPException(413, "O arquivo passou de 4 MB: aplique um filtro ou escolha menos itens.")
    return Response(conteudo, media_type=tipo, headers={"Content-Disposition": f'attachment; filename="{arquivo}"'})


def _hoje() -> str:
    from app.analise import conjunto

    return conjunto.agora_texto()[:10]


def _data_arquivo() -> str:
    d, m, a = _hoje().split("/")
    return f"{a}-{m}-{d}"


def _pode_ser_resposta(q: dict, codigo: int) -> bool:
    """O código é uma opção da pergunta ou cabe entre o mínimo e o máximo dela (sem limites, não há como saber)."""
    if any(o["valor"] == codigo for o in q["opcoes"]):
        return True
    if q["tipo"] not in ("inteiro", "decimal", "escala") or (q["min"] is None and q["max"] is None):
        return False
    return (q["min"] is None or q["min"] <= codigo) and (q["max"] is None or codigo <= q["max"])


# ---------------------------------------------------------------------------------------------------- rotas


@router.get("/pesquisas/{pesquisa_id}/analise")
def preparar(pesquisa_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    """O que a tela de análise oferece: variáveis (já tratadas), filtros possíveis, técnicas e gráficos."""
    from app.analise import graficos, tecnicas

    p, c = _montar(banco, usuario, pesquisa_id, FiltrosEntrada())
    coletores = linhas(
        banco,
        """
        select distinct u.id::text as id, u.nome from submissao s join usuario u on u.id = s.coletor_id
        where s.pesquisa_id = :p order by u.nome
        """,
        p=p["id"],
    )
    municipios = linhas(
        banco,
        """
        select m.codigo, m.nome from pesquisa_municipio pm join municipio m on m.codigo = pm.municipio_codigo
        where pm.pesquisa_id = :p order by m.nome collate "pt-BR-x-icu"
        """,
        p=p["id"],
    )
    return {
        "pesquisa": {"id": p["id"], "nome": p["nome"], "papel": p["papel"]},
        "formularios": len(c),
        "versoes": c.versoes,
        "variaveis": [v.descricao() for v in c.variaveis],
        "coletores": coletores,
        "municipios": municipios,
        "tecnicas": tecnicas.catalogo(),
        "graficos": list(graficos.GRAFICOS),
        "ausentes": c.ausentes,
        "pode_identificada": permissoes.pode(p["papel"], "ver_identificados"),
    }


@router.post("/pesquisas/{pesquisa_id}/analises")
def analisar(pesquisa_id: UUID, dados: Analise, usuario: Usuario, banco: Banco) -> dict:
    from app.analise import tecnicas

    _, c = _montar(banco, usuario, pesquisa_id, dados.filtros)
    resultado = tecnicas.tecnica(dados.pedido.tecnica).executar(c, dados.pedido.dominio())
    return resultado | {"filtros": c.descricao_filtros, "formularios": len(c)}


@router.post("/pesquisas/{pesquisa_id}/analises/script")
def ver_script(pesquisa_id: UUID, dados: Analise, usuario: Usuario, banco: Banco) -> dict:
    """Script Python que refaz a análise sobre o CSV exportado com os mesmos filtros (seção 6.5.6)."""
    from app.analise import script, tecnicas

    p, c = _montar(banco, usuario, pesquisa_id, dados.filtros)
    t = tecnicas.tecnica(dados.pedido.tecnica)
    arquivo, codigo = script.gerar(c, t, dados.pedido.dominio(), p["nome"], _hoje())
    return {"arquivo": arquivo, "codigo": codigo}


@router.post("/pesquisas/{pesquisa_id}/graficos", response_model=None)
def grafico(pesquisa_id: UUID, dados: Grafico, usuario: Usuario, banco: Banco) -> dict | Response:
    from app.analise import graficos

    _, c = _montar(banco, usuario, pesquisa_id, dados.filtros)
    g = graficos.gerar(c, dados.pedido.dominio())
    if dados.formato == "png":
        return Response(g.png(), media_type="image/png")
    return {
        "titulo": g.titulo,
        "descricao": g.descricao,
        "tabela": g.tabela,
        "svg": g.svg(),
        "filtros": c.descricao_filtros,
        "formularios": len(c),
    }


@router.post("/pesquisas/{pesquisa_id}/relatorios")
def gerar_relatorio(pesquisa_id: UUID, dados: Relatorio, usuario: Usuario, banco: Banco) -> Response:
    """PDF com os itens marcados na sessão, refeitos no servidor sobre o conjunto pseudonimizado.

    Itens com os mesmos filtros usam o mesmo conjunto (lido uma vez só do banco).
    """
    from app.analise import conjunto, exportar, graficos, relatorio, tecnicas

    p = exigir(banco, usuario, pesquisa_id, "analisar")
    conjuntos: dict[str, conjunto.Conjunto] = {}
    itens = []
    for item in dados.itens:
        chave = item.filtros.model_dump_json()
        if chave not in conjuntos:
            conjuntos[chave] = conjunto.montar(banco, p, item.filtros.dominio())
        c = conjuntos[chave]
        recorte = {"filtros": c.descricao_filtros, "formularios": len(c)}
        if item.analise is not None:
            r = tecnicas.tecnica(item.analise.tecnica).executar(c, item.analise.dominio())
            itens.append(relatorio.Item(analise=r, **recorte))
        else:
            itens.append(relatorio.Item(grafico=graficos.gerar(c, item.grafico.dominio()), **recorte))
    pdf = relatorio.gerar(p, c.versoes, itens, _nome_de(usuario), conjunto.agora_texto())
    return _anexo(pdf, "application/pdf", exportar.nome_do_arquivo(c, _data_arquivo(), "pdf", "relatorio"))


@router.post("/pesquisas/{pesquisa_id}/exportacoes")
def exportar_dados(pesquisa_id: UUID, dados: Exportacao, usuario: Usuario, banco: Banco) -> Response:
    """Dados, dicionário, metadados e lista de mídias. A identificada é só da coordenação e fica na auditoria."""
    from app.analise import conjunto, exportar

    acao = "ver_identificados" if dados.identificada else "exportar"
    tratamento = "identificado" if dados.identificada else "pseudonimizado"
    p, c = _montar(
        banco, usuario, pesquisa_id, dados.filtros, acao, tratamento=tratamento, coordenadas=dados.coordenadas
    )
    origens = {v.origem for v in c.variaveis}  # mídias de perguntas removidas não entram
    registros = [
        m
        for m in linhas(
            banco,
            """
            select m.submissao_id::text as submissao_id, m.variavel, m.tipo, m.tamanho, m.confirmada_em
            from midia m where m.submissao_id = any(cast(:ids as uuid[])) order by m.submissao_id, m.registrada_em
            """,
            ids=list(c.meta["id"]),
        )
        if m["variavel"] in origens
    ]
    endereco = str(dados.endereco).rstrip("/") if dados.endereco else ""
    opcoes = exportar.Opcoes(dados.formato, dados.rotulos)
    conteudo, tipo, extensao = exportar.exportar(
        c, opcoes, registros, endereco, conjunto.agora_texto(), _nome_de(usuario)
    )
    resposta = _anexo(conteudo, tipo, exportar.nome_do_arquivo(c, _data_arquivo(), extensao))
    auditar(
        banco,
        usuario["id"],
        "exportar_identificados" if dados.identificada else "exportar_pseudonimizados",
        "pesquisa",
        p["id"],
        formato=dados.formato,
        rotulos=dados.rotulos,
        coordenadas=dados.coordenadas,
        formularios=len(c),
        filtros=c.descricao_filtros,
    )
    return resposta


@router.put("/pesquisas/{pesquisa_id}/ausentes")
def ajustar_ausentes(pesquisa_id: UUID, dados: Ausentes, usuario: Usuario, banco: Banco) -> dict:
    """Códigos de ausentes da exportação (D32). Vale também depois de encerrada a coleta: só muda a exportação."""
    p = exigir(banco, usuario, pesquisa_id, "ajustar_ausentes")
    versoes = linhas(banco, "select definicao from formulario_versao where pesquisa_id = :p", p=p["id"])
    for codigo in (dados.nsa_numero, dados.sr_numero):
        for v in versoes:
            for _, _, q in perguntas(v["definicao"]):
                if _pode_ser_resposta(q, codigo):
                    raise HTTPException(
                        422, f"O código {codigo} pode ser uma resposta válida de {q['variavel']}: escolha outro."
                    )
    novos = dados.model_dump()
    linha(
        banco,
        "update pesquisa set ausentes = cast(:a as jsonb) where id = :p returning id",
        a=json.dumps(novos),
        p=p["id"],
    )
    auditar(banco, usuario["id"], "ajustar_ausentes", "pesquisa", p["id"], **novos)
    return novos
