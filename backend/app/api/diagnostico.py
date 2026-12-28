"""Diagnósticos da Fase 0: tempo de vida do processo e custo de carregar as bibliotecas científicas.

Usados para decidir se a análise precisa de um serviço Python separado (plano, seções 8.4 e 10, risco R3).

Desde a Fase 6 (D65), só `/partida` fica aberta: devolve a idade do processo e a contagem de pedidos, sem dados, e
serve para medir a partida a frio sem entrar na plataforma (`scripts/medir_partida_fria.py`). `/bibliotecas` é só da
administração, porque obriga o processo a carregar SciPy e Matplotlib (segundos de CPU, que um terceiro poderia
repetir à vontade) e mostra as versões das bibliotecas.
"""

import importlib
import os
import sys
import time

from fastapi import APIRouter

from app import estado
from app.sessao import Administrador

# Na Vercel só /tmp é gravável; o Matplotlib precisa de uma pasta de cache e de um backend sem tela.
os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib")  # noqa: S108
os.environ.setdefault("MPLBACKEND", "Agg")

router = APIRouter(tags=["diagnóstico"])

BIBLIOTECAS = ("numpy", "pandas", "scipy.stats", "matplotlib.pyplot")


@router.get("/partida")
def partida() -> dict:
    return {
        "processo_iniciado_em": estado.INICIO_UTC.isoformat(),
        "segundos_desde_o_inicio": round(time.monotonic() - estado.INICIO_MONOTONICO, 3),
        "requisicoes_atendidas": estado.requisicoes_atendidas,
    }


@router.get("/bibliotecas")
def bibliotecas(admin: Administrador) -> dict:
    medidas = []
    for nome in BIBLIOTECAS:
        ja_carregada = nome in sys.modules
        t0 = time.perf_counter()
        modulo = importlib.import_module(nome)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        raiz = sys.modules.get(nome.split(".")[0], modulo)
        medidas.append(
            {
                "biblioteca": nome,
                "versao": getattr(raiz, "__version__", None),
                "ja_carregada": ja_carregada,
                "tempo_ms": 0.0 if ja_carregada else ms,
            }
        )
    return {
        "bibliotecas": medidas,
        "total_ms": round(sum(m["tempo_ms"] for m in medidas), 1),
        "segundos_desde_o_inicio": round(time.monotonic() - estado.INICIO_MONOTONICO, 3),
    }
