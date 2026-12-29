"""Contas por convite e links de uso único (primeiro acesso e redefinição de senha)."""

import hashlib
import secrets

from fastapi import HTTPException
from sqlalchemy import Connection

from app import supabase_auth
from app.banco import auditar, executar, linha
from app.dominio import senhas

VALIDADE_HORAS = 72


def resumir(codigo: str) -> bytes:
    return hashlib.sha256(codigo.encode()).digest()


def gerar_link(banco: Connection, usuario_id, tipo: str, criado_por) -> str:
    """Cria um código novo e cancela os anteriores. O código só é devolvido aqui; o banco guarda o resumo."""
    executar(
        banco,
        "update link_acesso set cancelado_em = now()"
        " where usuario_id = :u and usado_em is null and cancelado_em is null",
        u=usuario_id,
    )
    codigo = secrets.token_urlsafe(32)
    executar(
        banco,
        "insert into link_acesso (usuario_id, tipo, resumo, criado_por, expira_em)"
        " values (:u, :tipo, :resumo, :por, now() + make_interval(hours => :horas))",
        u=usuario_id,
        tipo=tipo,
        resumo=resumir(codigo),
        por=criado_por,
        horas=VALIDADE_HORAS,
    )
    return codigo


def convidar(banco: Connection, nome: str, email: str, ator_id, perfil: str = "campo") -> tuple[str, str]:
    """Cria a conta (equipe de campo) e devolve o identificador e o código do link."""
    if linha(banco, "select 1 from usuario where email = :e", e=email):
        raise HTTPException(409, "Já existe uma conta com este e-mail.")
    usuario_id = supabase_auth.criar_conta(email)
    try:
        executar(
            banco,
            "insert into usuario (id, nome, email, perfil) values (:id, :nome, :email, :perfil)",
            id=usuario_id,
            nome=nome,
            email=email,
            perfil=perfil,
        )
        codigo = gerar_link(banco, usuario_id, "convite", ator_id)
        auditar(banco, ator_id, "convidar", "usuario", usuario_id)
    except Exception:
        # Sem isto, sobraria no serviço de contas um e-mail que não poderia mais ser convidado.
        supabase_auth.apagar_conta(usuario_id)
        raise
    return usuario_id, codigo


LINK_VALIDO = "l.resumo = :resumo and l.usado_em is null and l.cancelado_em is null and l.expira_em > now()"


def consultar(banco: Connection, codigo: str) -> dict:
    achado = linha(
        banco,
        f"select l.tipo, u.nome, u.email from link_acesso l join usuario u on u.id = l.usuario_id"  # noqa: S608
        f" where {LINK_VALIDO} and u.situacao <> 'desativado'",
        resumo=resumir(codigo),
    )
    if not achado:
        raise HTTPException(410, "Este link já foi usado ou venceu. Peça um novo a quem convidou você.")
    return achado


def definir_senha(banco: Connection, codigo: str, senha: str) -> str:
    """Usa o link e grava a senha. Se o serviço de contas falhar, a transação volta e o link continua valendo."""
    dados = consultar(banco, codigo)
    if motivo := senhas.problema(senha, dados.get("email")):
        raise HTTPException(422, motivo)
    usado = linha(
        banco,
        f"update link_acesso l set usado_em = now() where {LINK_VALIDO} returning l.usuario_id",  # noqa: S608
        resumo=resumir(codigo),
    )
    if not usado:
        raise HTTPException(410, "Este link já foi usado ou venceu. Peça um novo a quem convidou você.")
    usuario_id = usado["usuario_id"]
    executar(
        banco,
        "update usuario set situacao = 'ativo', atualizado_em = now() where id = :id and situacao = 'convidado'",
        id=usuario_id,
    )
    # A senha vem antes: o serviço de contas também mexe nas sessões e ficaria à espera desta transação.
    supabase_auth.definir_senha(str(usuario_id), senha)
    encerrar_sessoes(banco, usuario_id)
    auditar(banco, usuario_id, f"definir_senha_{dados['tipo']}", "usuario", usuario_id)
    return dados["email"]


def encerrar_sessoes(banco: Connection, usuario_id) -> None:
    executar(banco, "delete from auth.sessions where user_id = :id", id=usuario_id)
