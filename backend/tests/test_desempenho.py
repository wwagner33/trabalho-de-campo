"""Desempenho (Fase 6; plano, seção 8.4), medido no ambiente local, com o Supabase em Docker.

Os tempos valem para esta máquina e para o banco local, sem a rede até a Vercel. Eles indicam, mas não provam, o que
se verá na publicação; lá, a medição se repete com scripts/medir_partida_fria.py e com o painel da Vercel. Cada teste
imprime a medida (rode com `-s` para vê-la); os valores obtidos estão em docs/fase-6.md.
"""

import random
import statistics
import time

import pytest

from tests.conftest import publicar_formulario
from tests.test_coleta import envio, revisao
from tests.test_monitoramento import enviar
from tests.test_pesquisas import nova

N_FORMULARIOS, N_VARIAVEIS = 500, 100
FORMULARIO = {
    "titulo": "Formulário fictício com 100 variáveis",
    "secoes": [
        {
            "titulo": "Medidas",
            "perguntas": [
                {
                    "variavel": f"v{k:03d}",
                    "enunciado": f"Medida fictícia {k}",
                    "tipo": "decimal" if k % 2 else "inteiro",
                    "min": 0,
                    "max": 1000,
                }
                for k in range(1, N_VARIAVEIS + 1)
            ],
        }
    ],
}


def _medir(funcao) -> float:
    t0 = time.perf_counter()
    funcao()
    return time.perf_counter() - t0


@pytest.fixture(scope="module")
def grande(pesquisadora, fabrica):
    campo = fabrica("campo", "Campo Desempenho")
    pid = nova(pesquisadora, nome="Pesquisa fictícia de desempenho")
    pesquisadora.ok("POST", f"/pesquisas/{pid}/membros", {"email": campo.email, "papel": "campo"})
    publicar_formulario(pesquisadora, f"/pesquisas/{pid}", FORMULARIO)
    pesquisadora.ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})
    campo = campo.com_aparelho()
    r = random.Random(84)  # noqa: S311 — dados fictícios reprodutíveis, não criptografia
    envios = []
    for _ in range(N_FORMULARIOS):
        valores = (round(r.uniform(0, 1000), 2) if k % 2 else r.randint(0, 1000) for k in range(1, N_VARIAVEIS + 1))
        respostas = {f"v{k:03d}": x for k, x in enumerate(valores, start=1)}
        envios.append(envio(pid, [revisao(respostas)]))
    segundos = _medir(lambda: enviar(campo, envios))
    print(f"\n[desempenho] sincronização: {N_FORMULARIOS} formulários × {N_VARIAVEIS} variáveis em {segundos:.1f} s")
    return {"pid": pid, "pesquisadora": pesquisadora, "campo": campo}


def test_analise_descritiva_de_500_formularios_por_100_variaveis_em_ate_5_s(grande):
    pid, quem = grande["pid"], grande["pesquisadora"]
    corpo = {"pedido": {"tecnica": "descritiva", "variaveis": ["v001"]}, "filtros": {}}
    resultados = []
    primeira = _medir(lambda: resultados.append(quem.ok("POST", f"/pesquisas/{pid}/analises", corpo)))
    segunda = _medir(lambda: quem.ok("POST", f"/pesquisas/{pid}/analises", corpo))
    print(f"\n[desempenho] análise descritiva (500 × 100): {primeira:.2f} s; de novo: {segunda:.2f} s")
    assert resultados[0]["resumo"]["n"] == N_FORMULARIOS
    assert primeira < 5 and segunda < 5


def test_exportacao_e_grafico_de_500_formularios_por_100_variaveis(grande):
    """Sem meta própria na seção 8.4; medidos para o relatório da fase."""
    pid, quem = grande["pid"], grande["pesquisadora"]
    respostas = []
    csv = _medir(lambda: respostas.append(quem.chamar("POST", f"/pesquisas/{pid}/exportacoes", {"formato": "csv"})))
    xlsx = _medir(lambda: quem.chamar("POST", f"/pesquisas/{pid}/exportacoes", {"formato": "xlsx"}))
    corpo = {"pedido": {"tipo": "histograma", "variaveis": ["v002"]}, "filtros": {}}
    grafico = _medir(lambda: quem.ok("POST", f"/pesquisas/{pid}/graficos", corpo))
    print(f"\n[desempenho] exportação CSV: {csv:.2f} s; XLSX: {xlsx:.2f} s; histograma: {grafico:.2f} s")
    assert respostas[0].status_code == 200


def test_rotas_comuns_respondem_em_ate_500_ms_em_95_por_cento(grande):
    """Gestão, monitoramento e sincronização, com a pesquisa de 500 formulários já no banco."""
    pid, quem, campo = grande["pid"], grande["pesquisadora"], grande["campo"]
    tempos: dict[str, list[float]] = {}
    for _ in range(20):
        for nome, chamada in (
            ("eu", lambda: quem.ok("GET", "/eu")),
            ("pesquisas", lambda: quem.ok("GET", "/pesquisas")),
            ("pesquisa", lambda: quem.ok("GET", f"/pesquisas/{pid}")),
            ("monitoramento", lambda: quem.ok("GET", f"/pesquisas/{pid}/monitoramento")),
            ("pontos", lambda: quem.ok("GET", f"/pesquisas/{pid}/monitoramento/pontos")),
            ("envios", lambda: quem.ok("GET", f"/pesquisas/{pid}/envios")),
            ("sincronizar", lambda: enviar(campo, [envio(pid, [revisao({"v001": 1})]) for _ in range(5)])),
        ):
            tempos.setdefault(nome, []).append(_medir(chamada))
    todos = sorted(t for lista in tempos.values() for t in lista)
    p95 = todos[int(0.95 * len(todos)) - 1]
    linhas = "; ".join(f"{n} {statistics.median(t) * 1000:.0f} ms" for n, t in tempos.items())
    print(f"\n[desempenho] medianas: {linhas}; 95% das {len(todos)} respostas em até {p95 * 1000:.0f} ms")
    assert p95 < 0.5
