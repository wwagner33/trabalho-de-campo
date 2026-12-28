"""Montagem da aplicação FastAPI."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import VERSAO, estado
from app.api import admin, analise, coleta, contas, diagnostico, envios, formularios, monitoramento, pesquisas, saude

MAX_CORPO = 2 * 1024 * 1024  # o maior formulário possível cabe com folga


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
        tamanho = request.headers.get("content-length", "0")
        if not tamanho.isdigit() or int(tamanho) > MAX_CORPO:
            resposta = JSONResponse({"detail": "Envio grande demais."}, status_code=413)
        else:
            resposta = await call_next(request)
        resposta.headers["Cache-Control"] = "no-store"
        resposta.headers["X-Content-Type-Options"] = "nosniff"
        return resposta

    @app.exception_handler(RequestValidationError)
    async def explicar_validacao(_: Request, erro: RequestValidationError):
        """Mensagem única e legível; os valores enviados não são devolvidos (podem conter a senha)."""
        partes = []
        for e in erro.errors():
            if e["type"] == "value_error" and e.get("ctx", {}).get("error") and len(e["loc"]) == 1:
                partes.append(str(e["ctx"]["error"]))
            else:
                partes.append(f"Confira o campo {e['loc'][-1]}.")
        return JSONResponse({"detail": " ".join(dict.fromkeys(partes))}, status_code=422)

    app.include_router(saude.router, prefix="/api/v1")
    app.include_router(diagnostico.router, prefix="/api/v1/diagnostico")
    for modulo in (contas, admin, pesquisas, formularios, coleta, envios, monitoramento, analise):
        app.include_router(modulo.router, prefix="/api/v1")
    return app
