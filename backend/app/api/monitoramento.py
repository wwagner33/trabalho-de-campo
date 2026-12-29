"""Painel de monitoramento da pesquisa (plano, seção 6.4).

A equipe de campo vê apenas o próprio progresso (seção 5.6).
"""

from uuid import UUID

from fastapi import APIRouter, HTTPException

from app import monitoramento
from app.api.pesquisas import exigir
from app.banco import Banco, linha
from app.dominio import permissoes
from app.sessao import Usuario

router = APIRouter(tags=["monitoramento"])


def _recorte(banco, usuario: dict, pesquisa_id: UUID, municipio: int | None) -> tuple[dict, monitoramento.Recorte]:
    p = exigir(banco, usuario, pesquisa_id, "ver_monitoramento")
    da_pesquisa = "select 1 from pesquisa_municipio where pesquisa_id = :p and municipio_codigo = :m"
    if municipio is not None and not linha(banco, da_pesquisa, p=p["id"], m=municipio):
        raise HTTPException(404, "Este município não faz parte da pesquisa.")
    todos = permissoes.pode(p["papel"], "ver_todos_envios")
    return p, monitoramento.Recorte(p["id"], usuario["id"], todos, municipio)


@router.get("/pesquisas/{pesquisa_id}/monitoramento")
def painel(pesquisa_id: UUID, usuario: Usuario, banco: Banco, municipio: int | None = None) -> dict:
    """Progresso geral e por município, coletores, evolução diária e sinais de qualidade."""
    p, recorte = _recorte(banco, usuario, pesquisa_id, municipio)
    dados = monitoramento.painel(banco, recorte, p["fim"])
    return {"pesquisa": {"id": p["id"], "nome": p["nome"], "papel": p["papel"], "todos": recorte.todos}} | dados


@router.get("/pesquisas/{pesquisa_id}/monitoramento/pontos")
def pontos(pesquisa_id: UUID, usuario: Usuario, banco: Banco, municipio: int | None = None) -> dict:
    """Um ponto por formulário com localização, em GeoJSON."""
    _, recorte = _recorte(banco, usuario, pesquisa_id, municipio)
    return monitoramento.pontos(banco, recorte)
