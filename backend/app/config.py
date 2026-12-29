"""Configuração lida das variáveis de ambiente (Vercel ou .env.local). Nenhum valor secreto fica no código."""

import os
from functools import lru_cache

from fastapi import HTTPException


@lru_cache
def obter(nome: str) -> str:
    valor = os.environ.get(nome, "").strip()
    if not valor:
        # Só o nome da variável aparece, nunca o valor.
        raise HTTPException(503, f"Serviço ainda não configurado (variável {nome}).")
    return valor


def url_supabase() -> str:
    return obter("SUPABASE_URL").rstrip("/")
