"""Chamadas administrativas ao Supabase Auth, que guarda as senhas. A plataforma nunca as armazena."""

import httpx2 as httpx
from fastapi import HTTPException

from app.config import obter, url_supabase


def _chamar(metodo: str, caminho: str, corpo: dict | None = None) -> httpx.Response:
    chave = obter("SUPABASE_SECRET_KEY")
    cabecalhos = {"apikey": chave}
    if chave.startswith("ey"):  # chaves antigas (service_role) também vão no Authorization
        cabecalhos["Authorization"] = f"Bearer {chave}"
    try:
        return httpx.request(
            metodo, f"{url_supabase()}/auth/v1/admin{caminho}", headers=cabecalhos, json=corpo, timeout=15
        )
    except httpx.HTTPError as erro:
        raise HTTPException(502, "O serviço de contas não respondeu. Tente de novo.") from erro


def criar_conta(email: str) -> str:
    """Cria a conta sem senha; a pessoa a define pelo link de primeiro acesso."""
    r = _chamar("POST", "/users", {"email": email, "email_confirm": True})
    if r.status_code == 422:
        raise HTTPException(409, "Já existe uma conta com este e-mail.")
    if r.is_error:
        raise HTTPException(502, "O serviço de contas recusou o convite. Tente de novo.")
    return r.json()["id"]


def apagar_conta(usuario_id: str) -> None:
    _chamar("DELETE", f"/users/{usuario_id}")


def definir_senha(usuario_id: str, senha: str) -> None:
    r = _chamar("PUT", f"/users/{usuario_id}", {"password": senha})
    if r.status_code == 422:
        raise HTTPException(422, "Senha recusada por ser fraca. Escolha outra, mais longa.")
    if r.is_error:
        raise HTTPException(502, "Não foi possível gravar a senha. Tente de novo.")
