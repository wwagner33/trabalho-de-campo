"""Formulário da pesquisa: rascunho, versões publicadas imutáveis, importação e exportação (plano, seção 6.2)."""

import json
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import Field, StringConstraints
from sqlalchemy import Connection

from app.api.esquemas import Entrada
from app.api.pesquisas import exigir, exigir_aberta
from app.banco import Banco, auditar, linha, linhas
from app.dominio import formulario, markdown_formulario, permissoes
from app.sessao import Usuario

router = APIRouter(tags=["formulários"])

MUDOU = "O formulário foi alterado por outra pessoa. Recarregue a página para ver a versão atual."


class Rascunho(Entrada):
    formulario: dict
    revisao: int = Field(ge=0, description="Revisão que a pessoa estava editando (0 se ainda não havia rascunho).")


class Publicacao(Entrada):
    revisao: int = Field(ge=1)


class Importacao(Entrada):
    texto: Annotated[str, StringConstraints(max_length=500_000)]


def normalizar(dados: dict) -> dict:
    try:
        return formulario.normalizar(dados)
    except ValueError as erro:
        raise HTTPException(422, str(erro)) from None


def rascunho_atual(banco: Connection, pesquisa: dict) -> dict:
    atual = linha(
        banco,
        """
        select f.rascunho, f.revisao, f.atualizado_em, u.nome as atualizado_por
        from formulario f join usuario u on u.id = f.atualizado_por where f.pesquisa_id = :p
        """,
        p=pesquisa["id"],
    )
    if atual is None:
        vazio = formulario.vazio(pesquisa["nome"])
        return {"rascunho": vazio, "revisao": 0, "atualizado_em": None, "atualizado_por": None}
    return atual | {"rascunho": normalizar(atual["rascunho"])}


def versao(banco: Connection, pesquisa_id: UUID, numero: int | None = None) -> dict | None:
    """A versão pedida ou, sem número, a mais recente."""
    return linha(
        banco,
        f"""
        select v.versao, v.definicao, v.publicada_em, u.nome as publicada_por
        from formulario_versao v join usuario u on u.id = v.publicada_por
        where v.pesquisa_id = :p {"and v.versao = :n" if numero is not None else ""}
        order by v.versao desc limit 1
        """,  # noqa: S608 — só trechos fixos
        p=pesquisa_id,
        n=numero,
    )


@router.get("/pesquisas/{pesquisa_id}/formulario")
def ver(pesquisa_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    pesquisa = exigir(banco, usuario, pesquisa_id, "ver_formulario")
    aberta = pesquisa["situacao_gravada"] in ("rascunho", "em_coleta")
    editor = permissoes.pode(pesquisa["papel"], "editar_formulario")
    ultima = versao(banco, pesquisa_id)
    versoes = linhas(
        banco,
        """
        select v.versao, v.publicada_em, u.nome as publicada_por from formulario_versao v
        join usuario u on u.id = v.publicada_por where v.pesquisa_id = :p order by v.versao desc
        """,
        p=pesquisa_id,
    )
    resposta = {
        "pesquisa": {"id": pesquisa_id, "nome": pesquisa["nome"], "situacao": pesquisa["situacao"]},
        "papel": pesquisa["papel"],
        "pode_editar": aberta and editor,
        "pode_publicar": aberta and permissoes.pode(pesquisa["papel"], "publicar_formulario"),
        "versoes": versoes,
        "publicada": ultima["definicao"] if ultima else None,
        "rascunho": None,
    }
    if editor:  # a equipe de campo vê só o que foi publicado
        atual = rascunho_atual(banco, pesquisa)
        resposta |= atual | {
            "problemas": formulario.validar(atual["rascunho"]),
            "alterado": ultima is None or ultima["definicao"] != atual["rascunho"],
        }
    return resposta


@router.put("/pesquisas/{pesquisa_id}/formulario")
def salvar(pesquisa_id: UUID, dados: Rascunho, usuario: Usuario, banco: Banco) -> dict:
    exigir_aberta(exigir(banco, usuario, pesquisa_id, "editar_formulario", travar=True))
    f = normalizar(dados.formulario)
    parametros = {"p": pesquisa_id, "f": json.dumps(f, ensure_ascii=False), "u": usuario["id"], "r": dados.revisao}
    if dados.revisao == 0:
        nova = linha(
            banco,
            """
            insert into formulario (pesquisa_id, rascunho, atualizado_por) values (:p, cast(:f as jsonb), :u)
            on conflict (pesquisa_id) do nothing returning revisao
            """,
            **parametros,
        )
    else:
        nova = linha(
            banco,
            """
            update formulario set rascunho = cast(:f as jsonb), revisao = revisao + 1, atualizado_por = :u,
                   atualizado_em = now()
            where pesquisa_id = :p and revisao = :r returning revisao
            """,
            **parametros,
        )
    if nova is None:
        raise HTTPException(409, MUDOU)
    return {"revisao": nova["revisao"], "problemas": formulario.validar(f)}


@router.post("/pesquisas/{pesquisa_id}/formulario/publicar")
def publicar(pesquisa_id: UUID, dados: Publicacao, usuario: Usuario, banco: Banco) -> dict:
    exigir_aberta(exigir(banco, usuario, pesquisa_id, "publicar_formulario", travar=True))
    atual = linha(banco, "select rascunho, revisao from formulario where pesquisa_id = :p", p=pesquisa_id)
    if atual is None:
        raise HTTPException(409, "Monte o formulário antes de publicar.")
    if atual["revisao"] != dados.revisao:
        raise HTTPException(409, MUDOU)
    f = normalizar(atual["rascunho"])
    erros = formulario.erros(formulario.validar(f))
    if erros:
        quantos = "1 erro" if len(erros) == 1 else f"{len(erros)} erros"
        raise HTTPException(409, f"Corrija {quantos} antes de publicar.")
    ultima = versao(banco, pesquisa_id)
    if ultima and ultima["definicao"] == f:
        raise HTTPException(409, f"Nada mudou desde a versão {ultima['versao']}.")
    numero = ultima["versao"] + 1 if ultima else 1
    linha(
        banco,
        """
        insert into formulario_versao (pesquisa_id, versao, definicao, publicada_por)
        values (:p, :n, cast(:f as jsonb), :u) returning versao
        """,
        p=pesquisa_id,
        n=numero,
        f=json.dumps(f, ensure_ascii=False),
        u=usuario["id"],
    )
    removidas = formulario.variaveis_removidas(ultima["definicao"], f) if ultima else []
    perguntas = sum(1 for _, _, p in formulario.perguntas(f) if p["tipo"] != "nota")
    auditar(banco, usuario["id"], "publicar_formulario", "pesquisa", pesquisa_id, versao=numero, perguntas=perguntas)
    return {"versao": numero, "variaveis_removidas": removidas}


@router.get("/pesquisas/{pesquisa_id}/formulario/versoes/{numero}")
def ver_versao(pesquisa_id: UUID, numero: int, usuario: Usuario, banco: Banco) -> dict:
    exigir(banco, usuario, pesquisa_id, "ver_formulario")
    encontrada = versao(banco, pesquisa_id, numero)
    if encontrada is None:
        raise HTTPException(404, "Versão não encontrada.")
    return encontrada


@router.get("/pesquisas/{pesquisa_id}/formulario/exportar")
def exportar(
    pesquisa_id: UUID,
    usuario: Usuario,
    banco: Banco,
    formato: Literal["md", "pdf"],
    numero: Annotated[int | None, Query(alias="versao", ge=1)] = None,
) -> Response:
    """Markdown canônico ou questionário em PDF, de uma versão publicada ou (para quem edita) do rascunho."""
    pesquisa = exigir(banco, usuario, pesquisa_id, "ver_formulario")
    if numero is None:
        if not permissoes.pode(pesquisa["papel"], "editar_formulario"):
            raise HTTPException(403, "Só quem edita o formulário pode baixar o rascunho.")
        f, nome = rascunho_atual(banco, pesquisa)["rascunho"], "rascunho"
    else:
        encontrada = versao(banco, pesquisa_id, numero)
        if encontrada is None:
            raise HTTPException(404, "Versão não encontrada.")
        f, nome = encontrada["definicao"], f"v{numero}"
    if formato == "md":
        conteudo, tipo = markdown_formulario.exportar(f, numero).encode(), "text/markdown; charset=utf-8"
        arquivo = f"formulario-{nome}.md"
    else:
        from app.dominio import pdf_formulario  # carga tardia: o fpdf traz o numpy (ADR 0004)

        conteudo, tipo, arquivo = pdf_formulario.gerar(f, numero), "application/pdf", f"questionario-{nome}.pdf"
    return Response(conteudo, media_type=tipo, headers={"Content-Disposition": f'attachment; filename="{arquivo}"'})


@router.post("/formularios/importar")
def importar(dados: Importacao, _: Usuario) -> dict:
    """Lê um formulário em Markdown e aponta os problemas por linha. Não grava nada."""
    f, problemas = markdown_formulario.importar(dados.texto)
    return {"formulario": f, "problemas": problemas}
