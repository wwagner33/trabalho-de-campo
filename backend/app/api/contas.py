"""Entrada na plataforma, links de uso único e dados da própria pessoa."""

from typing import Annotated

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import Field

from app import convites, supabase_auth
from app.api.esquemas import Entrada, Nome
from app.banco import Banco, auditar, executar, linha
from app.config import obter, url_supabase
from app.dominio import senhas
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


class TrocaDeSenha(Entrada):
    atual: Annotated[str, Field(min_length=1, max_length=200)]
    nova: Annotated[str, Field(min_length=1, max_length=200)]


# Tentativas com a senha atual errada, por pessoa (ASVS 5.0, 6.3.1). O limite por endereço IP do serviço de contas
# não basta aqui: a conferência parte do servidor, e todas as pessoas chegariam lá com o mesmo endereço.
RECUSAS_DE_SENHA = 5
JANELA_DE_RECUSAS = "15 minutes"


@router.post("/eu/senha", response_model=None)
def trocar_senha(dados: TrocaDeSenha, usuario: Usuario, banco: Banco) -> dict | JSONResponse:
    """A própria pessoa troca a senha, informando a atual (ASVS 5.0, 6.2.2 e 6.2.3). Todas as sessões são
    encerradas, inclusive a desta tela e as dos aparelhos de coleta, como na redefinição por link: quem souber a
    senha antiga deixa de ter acesso na hora. O serviço de contas já faz isso; a plataforma o garante.

    Depois de 5 recusas da senha atual em 15 minutos, a troca fica suspensa até a janela passar: quem tiver só a
    sessão aberta de outra pessoa não consegue descobrir a senha dela por tentativa. Entrar continua possível."""
    if motivo := senhas.problema(dados.nova, usuario["email"]):
        raise HTTPException(422, motivo)
    if dados.nova == dados.atual:
        raise HTTPException(422, "A senha nova precisa ser diferente da atual.")
    # A trava na linha da pessoa põe em fila os pedidos simultâneos, para que a contagem valha também para eles.
    executar(banco, "select 1 from usuario where id = :u for update", u=usuario["id"])
    recusas = linha(
        banco,
        "select count(*) as n from auditoria where ator_id = :u and acao = 'trocar_senha_recusada'"
        " and criado_em > now() - cast(:janela as interval)",
        u=usuario["id"],
        janela=JANELA_DE_RECUSAS,
    )["n"]
    if recusas >= RECUSAS_DE_SENHA:
        raise HTTPException(429, "Muitas tentativas com a senha atual errada. Espere 15 minutos e tente de novo.")
    # O serviço de contas vem antes de qualquer mudança nas sessões, que ele também altera (ver convites.py).
    if not supabase_auth.conferir_senha(usuario["email"], dados.atual):
        auditar(banco, usuario["id"], "trocar_senha_recusada", "usuario", usuario["id"])
        # Resposta devolvida, e não levantada: assim a transação grava a recusa.
        return JSONResponse({"detail": "A senha atual não confere."}, status_code=400)
    supabase_auth.definir_senha(str(usuario["id"]), dados.nova)
    convites.encerrar_sessoes(banco, usuario["id"])
    auditar(banco, usuario["id"], "trocar_senha", "usuario", usuario["id"])
    return {"trocada": True}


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
