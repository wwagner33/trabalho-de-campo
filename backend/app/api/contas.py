"""Entrada na plataforma, links de uso único e dados da própria pessoa."""

from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import Field

from app import convites
from app.api.esquemas import Entrada, Nome
from app.banco import Banco, auditar, executar, linha
from app.config import obter, url_supabase
from app.sessao import Usuario

router = APIRouter(tags=["contas"])

Codigo = Annotated[str, Field(min_length=20, max_length=100)]


@router.get("/configuracao-publica")
def configuracao_publica() -> dict:
    """Endereço e chave pública do serviço de contas. Não são segredos: a chave pública não lê nenhuma tabela."""
    return {"supabase_url": url_supabase(), "supabase_chave_publica": obter("SUPABASE_PUBLISHABLE_KEY")}


class LinkConsulta(Entrada):
    codigo: Codigo


class LinkSenha(LinkConsulta):
    senha: Annotated[str, Field(min_length=10, max_length=72)]


# O código vai no corpo, e não no endereço, para não aparecer nos registros de acesso.
@router.post("/acesso/consultar")
def consultar_link(dados: LinkConsulta, banco: Banco) -> dict:
    return convites.consultar(banco, dados.codigo)


@router.post("/acesso/definir-senha")
def definir_senha(dados: LinkSenha, banco: Banco) -> dict:
    return {"email": convites.definir_senha(banco, dados.codigo, dados.senha)}


@router.get("/eu")
def eu(usuario: Usuario, banco: Banco) -> dict:
    pedido = linha(
        banco,
        "select situacao, criada_em from solicitacao_perfil where usuario_id = :id order by id desc limit 1",
        id=usuario["id"],
    )
    return {c: usuario[c] for c in ("id", "nome", "email", "perfil", "segundo_fator")} | {"solicitacao": pedido}


class MeusDados(Entrada):
    nome: Nome


@router.patch("/eu")
def alterar_meus_dados(dados: MeusDados, usuario: Usuario, banco: Banco) -> dict:
    executar(
        banco, "update usuario set nome = :n, atualizado_em = now() where id = :id", n=dados.nome, id=usuario["id"]
    )
    return {"nome": dados.nome}


@router.post("/eu/solicitacao-perfil", status_code=201)
def solicitar_perfil(usuario: Usuario, banco: Banco) -> dict:
    """Pedido de perfil de pesquisador: aceito na hora ou deixado para a administração, conforme a configuração."""
    if usuario["perfil"] != "campo":
        raise HTTPException(409, "Você já tem perfil de pesquisador.")
    modo = linha(banco, "select valor from configuracao where chave = 'aceite_pesquisador'")
    automatico = bool(modo) and modo["valor"] == "automatico"
    if automatico:
        # Um pedido que estava à espera é resolvido junto.
        executar(
            banco,
            "delete from solicitacao_perfil where usuario_id = :id and situacao = 'pendente'",
            id=usuario["id"],
        )
    criada = executar(
        banco,
        "insert into solicitacao_perfil (usuario_id, situacao, decidida_em)"
        " values (:id, :sit, case when :auto then now() end) on conflict do nothing",
        id=usuario["id"],
        sit="automatica" if automatico else "pendente",
        auto=automatico,
    )
    if not criada:
        raise HTTPException(409, "Seu pedido já foi enviado e aguarda a administração.")
    if automatico:
        executar(
            banco,
            "update usuario set perfil = 'pesquisador', atualizado_em = now() where id = :id",
            id=usuario["id"],
        )
    auditar(banco, usuario["id"], "solicitar_perfil", "usuario", usuario["id"], automatico=automatico)
    return {"situacao": "automatica" if automatico else "pendente"}
