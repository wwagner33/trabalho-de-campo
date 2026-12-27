"""Verificação de funcionamento do serviço."""

import os
from datetime import UTC, datetime

from fastapi import APIRouter

from app import VERSAO

router = APIRouter(tags=["saúde"])


@router.get("/saude")
def saude() -> dict:
    return {
        "situacao": "ok",
        "servico": "trabalho-de-campo-api",
        "versao": VERSAO,
        "hora_servidor": datetime.now(UTC).isoformat(),
        "regiao": os.environ.get("VERCEL_REGION"),
    }
