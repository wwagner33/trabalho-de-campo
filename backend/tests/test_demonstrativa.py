"""Pesquisa demonstrativa (Fase 6; plano, Apêndice B): o gerador cria as relações prometidas, e a análise as acha.

O gerador (scripts/pesquisa_demonstrativa.py) envia 500 formulários fictícios pelo caminho do aplicativo de coleta. As
análises da própria plataforma precisam achar as relações R1 a R7, e o monitoramento precisa mostrar os 500
formulários e os sinais plantados. É também a carga usada na medição do desempenho da análise.
"""

import random
import sys
from collections import Counter
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))

import pesquisa_demonstrativa as demo  # noqa: E402

N = 500


def test_respostas_sao_reprodutiveis_e_os_cpfs_validos():
    hoje = date(2026, 12, 28)
    a = [demo.respostas(i, random.Random(7), demo.CAUCAIA, hoje) for i in range(3)]  # noqa: S311
    b = [demo.respostas(i, random.Random(7), demo.CAUCAIA, hoje) for i in range(3)]  # noqa: S311
    assert a == b
    for i in range(200):
        cpf = [int(d) for d in demo.cpf_ficticio(i)]
        for n, posicao in ((10, 9), (11, 10)):
            soma = sum(d * (n - k) for k, d in enumerate(cpf[:posicao]))
            assert cpf[posicao] == (0 if soma % 11 < 2 else 11 - soma % 11)
    # Proporção das metas: 100 : 50 : 20.
    contagem = Counter(demo.municipio_de(i) for i in range(170))
    assert contagem == {demo.CAUCAIA: 100, demo.BREJO_SANTO: 50, demo.MARANGUAPE: 20}


@pytest.fixture(scope="module")
def carga(http):
    d = demo.carregar(http, formularios=N, semente=2026)
    coordenacao, pesquisadora = demo.Pessoa(http, d["coordenacao"]), demo.Pessoa(http, d["pesquisadores"][0])
    pessoas = {"coordenacao": coordenacao, "pesquisadora": pesquisadora}
    return d | pessoas


def resultado(pessoa, pid: str, filtros: dict | None = None, **pedido) -> dict:
    return pessoa.ok("POST", f"/pesquisas/{pid}/analises", {"pedido": pedido, "filtros": filtros or {}})


def analisar(pessoa, pid: str, filtros: dict | None = None, **pedido) -> dict:
    return resultado(pessoa, pid, filtros, **pedido)["resumo"]


def test_monitoramento_mostra_os_500_e_os_sinais_plantados(carga):
    painel = carga["coordenacao"].ok("GET", f"/pesquisas/{carga['pesquisa']}/monitoramento")
    assert painel["geral"]["recebidos"] == N and painel["geral"]["meta"] == 170
    esperado = Counter(x["municipio"] for x in carga["respostas"])
    assert {m["codigo"]: m["recebidos"] for m in painel["municipios"]} == dict(esperado)
    sinais = {s["chave"]: s["formularios"] for s in painel["sinais"]}
    assert sinais["sem_localizacao"] == N // 50
    assert sinais["fora_do_municipio"] == N // 50
    enviados = sorted(c["enviados"] for c in painel["coletores"] if c["enviados"])  # quem não coleta aparece com 0
    assert len(enviados) == 6 and sum(enviados) == N and enviados[-1] - enviados[0] <= 1


def test_a_analise_encontra_as_relacoes_conhecidas(carga):
    pid, quem = carga["pesquisa"], carga["pesquisadora"]
    # R1: renda cresce com a escolaridade.
    r = analisar(quem, pid, tecnica="kruskal", variaveis=["q14"], grupo="q05")
    assert r["p"] < 0.001 and r["epsilon_quadrado"] > 0.3
    r = analisar(quem, pid, tecnica="correlacao", variaveis=["q14", "q05"], metodo="spearman")
    assert r["r"][0][1] > 0.5
    # R2: área cresce com a renda.
    r = analisar(quem, pid, tecnica="correlacao", variaveis=["q14", "q07"], metodo="pearson")
    assert r["r"][0][1] > 0.5 and r["p"][0][1] < 0.001
    # R3: com título, mais tempo de ocupação.
    r = analisar(quem, pid, tecnica="t_welch", variaveis=["q08"], grupo="q10", grupos=[1, 2])
    assert r["p"] < 0.001 and r["d_de_cohen"] > 0.5
    # R4: a água depende do município (comparada pelo filtro de município).
    rede = {}
    for codigo in (demo.CAUCAIA, demo.BREJO_SANTO):
        f = analisar(quem, pid, {"municipio": codigo}, tecnica="frequencias", variaveis=["q15"])
        rede[codigo] = f["frequencias"][0] / sum(f["frequencias"])
    assert rede[demo.CAUCAIA] > rede[demo.BREJO_SANTO] + 0.25
    # R5: os quatro itens formam uma escala consistente.
    r = analisar(quem, pid, tecnica="cronbach", variaveis=["q17", "q18", "q19", "q20"])
    assert r["alfa"] > 0.8
    # R6: a renda não depende do sexo.
    r = analisar(quem, pid, tecnica="t_welch", variaveis=["q14"], grupo="q04", grupos=[1, 2])
    assert r["p"] > 0.05
    # R7: a idade cresce com o tempo de ocupação.
    r = analisar(quem, pid, tecnica="correlacao", variaveis=["q03", "q08"], metodo="spearman")
    assert r["r"][0][1] > 0.3


def test_saltos_e_ausentes_da_pesquisa_demonstrativa(carga):
    """q11 só para quem tem título, q12 só para quem não tem; a renda tem "Sem resposta"."""
    pid, quem = carga["pesquisa"], carga["pesquisadora"]
    com_titulo = sum(1 for x in carga["respostas"] if x["q10"] == 1)
    r = resultado(quem, pid, tecnica="descritiva", variaveis=["q11"])
    assert r["resumo"]["n"] == com_titulo and r["ausentes"][0]["nsa"] == N - com_titulo
    sem_renda = sum(1 for x in carga["respostas"] if "q14" not in x)
    r = resultado(quem, pid, tecnica="descritiva", variaveis=["q14"])
    assert r["ausentes"][0]["sr"] == sem_renda > 0
