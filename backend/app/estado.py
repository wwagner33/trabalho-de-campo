"""Estado do processo, usado para medir a partida a frio da função na Vercel."""

import time
from datetime import UTC, datetime

INICIO_MONOTONICO = time.monotonic()
INICIO_UTC = datetime.now(UTC)
requisicoes_atendidas = 0


def registrar_requisicao() -> int:
    global requisicoes_atendidas
    requisicoes_atendidas += 1
    return requisicoes_atendidas
