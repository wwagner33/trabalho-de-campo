"""Montagem da aplicação FastAPI."""

from fastapi import FastAPI, Request

from app import VERSAO, estado
from app.api import diagnostico, saude


def criar_app() -> FastAPI:
    app = FastAPI(
        title="Trabalho de Campo — API",
        version=VERSAO,
        docs_url="/api/v1/docs",
        openapi_url="/api/v1/openapi.json",
        redoc_url=None,
    )

    @app.middleware("http")
    async def contar_requisicoes(request: Request, call_next):
        estado.registrar_requisicao()
        resposta = await call_next(request)
        resposta.headers["Cache-Control"] = "no-store"
        resposta.headers["X-Content-Type-Options"] = "nosniff"
        return resposta

    app.include_router(saude.router, prefix="/api/v1")
    app.include_router(diagnostico.router, prefix="/api/v1/diagnostico")
    return app
