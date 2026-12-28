"""Quem está fazendo a requisição: confere o token do Supabase Auth e a situação da conta no banco."""

from functools import lru_cache
from typing import Annotated

import jwt
from fastapi import Depends, Header, HTTPException

from app.banco import Banco, linha
from app.config import url_supabase
from app.dominio.permissoes import ADMINISTRADOR


@lru_cache
def _chaves() -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{url_supabase()}/auth/v1/.well-known/jwks.json", cache_keys=True, timeout=10)


def ler_token(token: str) -> dict:
    try:
        chave = _chaves().get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            chave.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=f"{url_supabase()}/auth/v1",
            leeway=10,
            options={"require": ["exp", "sub", "aud", "iss", "session_id"]},
        )
    except jwt.PyJWKClientConnectionError as erro:
        raise HTTPException(502, "O serviço de contas não respondeu. Tente de novo.") from erro
    except jwt.PyJWTError as erro:
        raise HTTPException(401, "Sessão inválida ou vencida. Entre de novo.") from erro


def usuario_atual(banco: Banco, authorization: Annotated[str | None, Header()] = None) -> dict:
    esquema, _, token = (authorization or "").partition(" ")
    if esquema.lower() != "bearer" or not token:
        raise HTTPException(401, "Entre para continuar.")
    dados = ler_token(token)
    usuario = linha(
        banco,
        """
        select u.id, u.nome, u.email, u.perfil, u.situacao,
               exists (select 1 from auth.sessions s where s.id = :sessao and s.user_id = u.id) as sessao_ativa,
               exists (select 1 from auth.mfa_factors f
                       where f.user_id = u.id and f.status = 'verified') as segundo_fator,
               exists (select 1 from dispositivo d
                       where d.sessao_id = :sessao and d.revogado_em is not null) as aparelho_revogado
        from usuario u where u.id = :id
        """,
        id=dados["sub"],
        sessao=dados["session_id"],
    )
    # A sessão é conferida no banco para que sair, desativar a conta, trocar a senha ou revogar o aparelho
    # valha na hora.
    if not usuario or not usuario["sessao_ativa"] or usuario["aparelho_revogado"]:
        raise HTTPException(401, "Sessão encerrada. Entre de novo.")
    if usuario["situacao"] != "ativo":
        raise HTTPException(403, "Esta conta não está ativa. Fale com a administração.")
    if usuario["segundo_fator"] and dados.get("aal") != "aal2":
        raise HTTPException(401, "Informe o código do segundo fator.")
    return usuario


Usuario = Annotated[dict, Depends(usuario_atual, scope="function")]


def administrador_atual(usuario: Usuario) -> dict:
    if usuario["perfil"] != ADMINISTRADOR:
        raise HTTPException(403, "Só a administração pode fazer isto.")
    return usuario


Administrador = Annotated[dict, Depends(administrador_atual, scope="function")]
