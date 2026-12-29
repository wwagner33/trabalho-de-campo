"""Supabase Storage: baldes privados, URLs assinadas e conferência dos arquivos enviados.

Mídias e cópias de segurança não passam pela API (a Vercel limita o corpo a 4,5 MB; plano, seção 5.3): a API só
autoriza o envio, e o aparelho entrega o arquivo direto ao Storage. Os limites de tamanho e de tipo valem também
no próprio balde, conferidos pelo Storage.
"""

from functools import lru_cache
from urllib.parse import quote

import httpx2 as httpx
from fastapi import HTTPException

from app.config import obter, url_supabase

MB = 1024 * 1024
MIMES = {
    "imagem": ("image/jpeg",),
    "audio": ("audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/aac"),
    "video": ("video/webm", "video/mp4", "video/quicktime"),
    "documento": (
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain",
    ),
}
LIMITES = {"imagem": 10 * MB, "audio": 10 * MB, "video": 20 * MB, "documento": 10 * MB}
TAMANHO_COPIA = 50 * MB  # limite por arquivo do plano gratuito do Supabase
BALDES = {
    "midias": {
        "file_size_limit": max(LIMITES.values()),
        "allowed_mime_types": sorted({m for t in MIMES.values() for m in t}),
    },
    "copias": {"file_size_limit": TAMANHO_COPIA, "allowed_mime_types": ["application/octet-stream"]},
}


def _cabecalhos() -> dict:
    chave = obter("SUPABASE_SECRET_KEY")
    cabecalhos = {"apikey": chave}
    if chave.startswith("ey"):  # chaves antigas (service_role) também vão no Authorization
        cabecalhos["Authorization"] = f"Bearer {chave}"
    return cabecalhos


def _url(caminho: str) -> str:
    return f"{url_supabase()}/storage/v1{caminho}"


def _chamar(metodo: str, caminho: str, **kwargs) -> httpx.Response:
    try:
        return httpx.request(
            metodo, _url(caminho), headers=_cabecalhos() | kwargs.pop("headers", {}), timeout=60, **kwargs
        )
    except httpx.HTTPError as erro:
        raise HTTPException(502, "O serviço de arquivos não respondeu. Tente de novo.") from erro


@lru_cache
def garantir_baldes() -> None:
    """Cria os baldes privados na primeira vez (idempotente); depois, só confere uma vez por processo."""
    for nome, opcoes in BALDES.items():
        r = _chamar("POST", "/bucket", json={"id": nome, "name": nome, "public": False} | opcoes)
        if r.is_error and "already exists" not in r.text and "Duplicate" not in r.text:
            garantir_baldes.cache_clear()
            raise HTTPException(502, "O serviço de arquivos recusou a configuração. Tente de novo.")


def _objeto(balde: str, caminho: str) -> str:
    return f"{balde}/{quote(caminho)}"


def url_envio(balde: str, caminho: str) -> str:
    """URL de uso único para o aparelho enviar o arquivo (vale por 2 horas, padrão do Storage)."""
    garantir_baldes()
    r = _chamar("POST", f"/object/upload/sign/{_objeto(balde, caminho)}")
    if r.is_error:
        raise HTTPException(502, "Não foi possível autorizar o envio do arquivo. Tente de novo.")
    return _url(r.json()["url"])


def url_leitura(balde: str, caminho: str, segundos: int = 600) -> str:
    r = _chamar("POST", f"/object/sign/{_objeto(balde, caminho)}", json={"expiresIn": segundos})
    if r.is_error:
        raise HTTPException(404, "Arquivo não encontrado.")
    return _url(r.json()["signedURL"])


def info(balde: str, caminho: str) -> dict | None:
    """Tamanho e tipo do arquivo guardado, ou None se ele não existir."""
    r = _chamar("GET", f"/object/info/{_objeto(balde, caminho)}")
    if r.status_code in (400, 404):
        return None
    if r.is_error:
        raise HTTPException(502, "O serviço de arquivos não respondeu. Tente de novo.")
    dados = r.json()
    return {"tamanho": dados.get("size"), "mime": dados.get("content_type")}


def baixar(balde: str, caminho: str) -> bytes | None:
    r = _chamar("GET", f"/object/authenticated/{_objeto(balde, caminho)}")
    if r.status_code in (400, 404):
        return None
    if r.is_error:
        raise HTTPException(502, "O serviço de arquivos não respondeu. Tente de novo.")
    return r.content


def enviar(balde: str, caminho: str, dados: bytes, mime: str) -> None:
    """Envio feito pelo próprio servidor (importação de cópia de segurança). Arquivo já existente é mantido."""
    garantir_baldes()
    r = _chamar("POST", f"/object/{_objeto(balde, caminho)}", content=dados, headers={"Content-Type": mime})
    if r.is_error and "already exists" not in r.text and "Duplicate" not in r.text:
        raise HTTPException(502, "Não foi possível guardar o arquivo. Tente de novo.")


def apagar(balde: str, caminhos: list[str]) -> None:
    if caminhos:
        _chamar("DELETE", f"/object/{balde}", json={"prefixes": caminhos})
