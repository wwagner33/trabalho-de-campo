"""Mede a partida a frio da API publicada na Vercel (Fase 0, plano seção 8.4 e risco R3).

Uso:
    python3 scripts/medir_partida_fria.py https://SEU-ENDERECO.vercel.app [--rodadas 3] [--espera 900]

Cada rodada faz: (1) /api/v1/diagnostico/partida, que diz se o processo é novo, e (2) /api/v1/saude, já com o
processo quente. Desde a Fase 6, a rota que mede a carga das bibliotecas científicas é só da administração (D65); a
medida dela na Vercel está no ADR 0004, e a da primeira análise, em backend/tests/test_desempenho.py.
Entre as rodadas, espera alguns minutos (padrão: 15) para que a função "esfrie".
Usa somente a biblioteca padrão do Python.
"""

import argparse
import json
import time
import urllib.request


def pedir(url: str) -> tuple[float, dict]:
    t0 = time.perf_counter()
    with urllib.request.urlopen(url, timeout=60) as r:  # noqa: S310 - URL informada pelo próprio usuário
        corpo = json.loads(r.read().decode("utf-8"))
    return (time.perf_counter() - t0) * 1000, corpo


def rodada(base: str) -> dict:
    ms1, c1 = pedir(f"{base}/api/v1/diagnostico/partida")
    ms2, _ = pedir(f"{base}/api/v1/saude")
    return {
        "primeira_requisicao_ms": round(ms1),
        "processo_novo": c1["requisicoes_atendidas"] <= 1,
        "segunda_requisicao_ms": round(ms2),
    }


def main() -> None:
    p = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    p.add_argument(
        "base", help="Endereço da aplicação, ex.: https://trabalho-de-campo.vercel.app"
    )
    p.add_argument("--rodadas", type=int, default=3)
    p.add_argument(
        "--espera", type=int, default=900, help="Segundos entre rodadas (padrão: 900)"
    )
    a = p.parse_args()
    base = a.base.rstrip("/")
    for i in range(1, a.rodadas + 1):
        print(f"Rodada {i}: {json.dumps(rodada(base), ensure_ascii=False)}", flush=True)
        if i < a.rodadas:
            time.sleep(a.espera)
    print(
        "Meta do plano: partida a frio até 3 s (3000 ms) na primeira requisição de um processo novo."
    )


if __name__ == "__main__":
    main()
