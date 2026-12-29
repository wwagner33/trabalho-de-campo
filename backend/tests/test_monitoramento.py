"""Monitoramento (Fase 4): percentuais, sinais de qualidade, coletores, evolução diária e permissões."""

from collections import Counter
from datetime import datetime, time, timedelta

import pytest

from app.banco import linha, motor
from tests.test_coleta import FUSO, agora, em_coleta, envio, hoje, revisao
from tests.test_pesquisas import BREJO_SANTO, CAUCAIA, MARANGUAPE

FORTALEZA = 2304400
METAS = {CAUCAIA: 100, BREJO_SANTO: 50, MARANGUAPE: 20}


def ponto_em(codigo: int) -> dict:
    """Um ponto dentro do município, tirado da própria malha do banco."""
    with motor().connect() as banco:
        p = linha(
            banco,
            "select extensions.st_y(c) as latitude, extensions.st_x(c) as longitude"
            " from (select extensions.st_pointonsurface(geom) as c from municipio where codigo = :c) x",
            c=codigo,
        )
    return {"latitude": p["latitude"], "longitude": p["longitude"]}


def no_dia(atras: int, i: int) -> datetime:
    """Um momento do dia `atras` dias antes de hoje, nunca no futuro e nunca no dia vizinho, a qualquer hora."""
    if atras == 0:
        return max(datetime.combine(hoje(), time(0), FUSO), agora() - timedelta(seconds=i))
    return datetime.combine(hoje() - timedelta(days=atras), time(12), FUSO) - timedelta(minutes=i)


def coletado_em(pid: str, municipio: int, gps: dict | None, **extra) -> dict:
    return envio(pid, revisoes=[revisao(municipio=municipio)], gps=gps, **extra)


def enviar(pessoa, envios: list[dict], **lote) -> list[dict]:
    resultado = []
    for i in range(0, len(envios), 50):
        corpo = {"envios": envios[i : i + 50], "relatorios": []} | lote
        resultado += pessoa.ok("POST", "/coleta/sincronizar", corpo)["envios"]
    assert {e["situacao"] for e in resultado} == {"aceito"}, resultado
    return resultado


def painel(pessoa, pid: str, municipio: int | None = None) -> dict:
    return pessoa.ok("GET", f"/pesquisas/{pid}/monitoramento" + (f"?municipio={municipio}" if municipio else ""))


@pytest.fixture(scope="module")
def coleta(pesquisadora, fabrica):
    """170 envios sintéticos de duas pessoas: 90 em Caucaia, 50 em Brejo Santo e 30 em Maranguape."""
    ana, bia = fabrica("campo", "Ana Fictícia"), fabrica("campo", "Bia Fictícia")
    pid = em_coleta(pesquisadora, [(ana, "campo"), (bia, "campo")], i=hoje() - timedelta(days=10), f=hoje())
    ana, bia = ana.com_aparelho(), bia.com_aparelho()
    plano = [CAUCAIA] * 90 + [BREJO_SANTO] * 50 + [MARANGUAPE] * 30
    pontos = {c: ponto_em(c) for c in METAS}
    lotes = {"ana": [], "bia": []}
    for i, codigo in enumerate(plano):
        quando = no_dia(i % 3, i)
        lotes["ana" if i % 2 == 0 else "bia"].append(coletado_em(pid, codigo, pontos[codigo], finalizada=quando))
    enviar(ana, lotes["ana"])
    enviar(bia, lotes["bia"])
    return {"pid": pid, "coordenacao": pesquisadora, "ana": ana, "bia": bia, "plano": plano, "lotes": lotes}


def test_percentuais_conferem_com_um_calculo_independente(coleta):
    p = painel(coleta["coordenacao"], coleta["pid"])
    contagem = Counter(coleta["plano"])
    esperado = {c: round(100 * contagem[c] / meta, 1) for c, meta in METAS.items()}
    assert (
        {m["codigo"]: m["percentual"] for m in p["municipios"]}
        == esperado
        == {
            CAUCAIA: 90.0,
            BREJO_SANTO: 100.0,
            MARANGUAPE: 150.0,
        }
    )
    assert {m["codigo"]: (m["recebidos"], m["meta"]) for m in p["municipios"]} == {
        c: (contagem[c], meta) for c, meta in METAS.items()
    }
    assert p["geral"] == {"recebidos": 170, "meta": 170, "percentual": 100.0}
    # Escolhido um município, o painel passa a mostrar só os números dele (seção 6.4).
    caucaia = painel(coleta["coordenacao"], coleta["pid"], CAUCAIA)
    assert caucaia["geral"] == {"recebidos": 90, "meta": 100, "percentual": 90.0}
    assert sum(c["enviados"] for c in caucaia["coletores"]) == 90
    assert caucaia["evolucao"][-1]["acumulado"] == 90


def test_coletores_e_evolucao_diaria(coleta):
    p = painel(coleta["coordenacao"], coleta["pid"])
    por_nome = {c["nome"]: c for c in p["coletores"]}
    assert por_nome["Ana Fictícia"]["enviados"] == 85 and por_nome["Bia Fictícia"]["enviados"] == 85
    assert por_nome["Ana Fictícia"]["ultima_sincronizacao"] is not None
    dias = p["evolucao"]
    assert [d["dia"] for d in dias] == [str(hoje() - timedelta(days=n)) for n in (2, 1, 0)]
    assert sum(d["formularios"] for d in dias) == dias[-1]["acumulado"] == 170


def test_ponto_fora_do_municipio_informado_e_sinalizado(coleta):
    pid, ana = coleta["pid"], coleta["ana"]
    # Declarado em Caucaia, com o GPS no meio de Fortaleza.
    fora = coletado_em(pid, CAUCAIA, ponto_em(FORTALEZA))
    enviar(ana, [fora])
    sinais = {s["chave"]: s["formularios"] for s in painel(coleta["coordenacao"], pid)["sinais"]}
    assert sinais["fora_do_municipio"] == 1
    mapa = coleta["coordenacao"].ok("GET", f"/pesquisas/{pid}/monitoramento/pontos")
    assert mapa["type"] == "FeatureCollection" and len(mapa["features"]) == 171
    ponto = next(f for f in mapa["features"] if f["id"] == fora["id"])
    assert ponto["properties"]["sinais"] == ["Ponto fora do município informado"]
    assert ponto["properties"]["municipio"] == "Caucaia" and ponto["properties"]["coletor"] == "Ana Fictícia"
    # A lista de envios usa a mesma regra.
    envios = coleta["coordenacao"].ok("GET", f"/pesquisas/{pid}/envios")["envios"]
    assert [e["id"] for e in envios if e["sinais"]["fora_do_municipio"]] == [fora["id"]]


def test_sinais_de_localizacao_precisao_retificacao_e_relogio(pesquisadora, fabrica):
    pessoa = fabrica("campo", "Caio Fictício")
    pid = em_coleta(pesquisadora, [(pessoa, "campo")])
    caio = pessoa.com_aparelho()
    dentro = ponto_em(CAUCAIA)
    sem_gps = coletado_em(pid, CAUCAIA, None)
    impreciso = coletado_em(pid, CAUCAIA, dentro)
    impreciso["gps"]["precisao"] = 180.0
    retificado = coletado_em(pid, CAUCAIA, dentro)
    primeira = retificado["revisoes"][0]
    retificado["revisoes"].append(revisao({"q01": 1, "q02": 2020}, motivo="Ano informado depois", base=primeira["id"]))
    enviar(caio, [sem_gps, impreciso, retificado], relogio=agora().isoformat())
    # Aparelho com o relógio 30 minutos atrasado.
    atrasado = coletado_em(pid, CAUCAIA, dentro, finalizada=agora() - timedelta(minutes=40))
    enviar(caio, [atrasado], relogio=(agora() - timedelta(minutes=30)).isoformat())
    sinais = {s["chave"]: s["formularios"] for s in painel(pesquisadora, pid)["sinais"]}
    assert sinais == {
        "sem_localizacao": 1,
        "fora_do_municipio": 0,
        "gps_impreciso": 1,
        "retificado": 1,
        "hora_divergente": 1,
    }
    with motor().connect() as banco:
        desvio = linha(banco, "select desvio_relogio_s from submissao where id = :s", s=atrasado["id"])
    assert 1790 <= desvio["desvio_relogio_s"] <= 1830
    # Sem localização, o formulário não vira ponto no mapa.
    assert len(pesquisadora.ok("GET", f"/pesquisas/{pid}/monitoramento/pontos")["features"]) == 3


def test_pendencias_informadas_pelo_aparelho(pesquisadora, fabrica):
    pessoa = fabrica("campo", "Davi Fictício")
    pid = em_coleta(pesquisadora, [(pessoa, "campo")])
    outra = em_coleta(pesquisadora)  # a pessoa não é membro desta
    davi = pessoa.com_aparelho()
    informe = {"pesquisas": [{"pesquisa_id": pid, "formularios": 3, "relatorios": 1}]}
    informe["pesquisas"].append({"pesquisa_id": outra, "formularios": 9, "relatorios": 0})
    davi.ok("POST", "/coleta/aparelho/pendencias", informe)
    linha_davi = next(c for c in painel(pesquisadora, pid)["coletores"] if c["nome"] == "Davi Fictício")
    assert linha_davi["pendentes"] == 3 and linha_davi["pendentes_em"] is not None
    assert all(c["pendentes"] == 0 for c in painel(pesquisadora, outra)["coletores"])
    # O informe seguinte substitui o anterior.
    davi.ok("POST", "/coleta/aparelho/pendencias", {"pesquisas": []})
    linha_davi = next(c for c in painel(pesquisadora, pid)["coletores"] if c["nome"] == "Davi Fictício")
    assert linha_davi["pendentes"] == 0
    assert davi.chamar("POST", "/coleta/aparelho/pendencias", {"pesquisas": [{"pesquisa_id": pid}]}).status_code == 422


def test_equipe_de_campo_ve_so_o_proprio_progresso(coleta):
    pid, ana = coleta["pid"], coleta["ana"]
    p = painel(ana, pid)
    assert p["pesquisa"]["todos"] is False
    assert [c["nome"] for c in p["coletores"]] == ["Ana Fictícia"]
    assert p["geral"]["recebidos"] == sum(c["enviados"] for c in p["coletores"])
    pontos = ana.ok("GET", f"/pesquisas/{pid}/monitoramento/pontos")["features"]
    assert pontos and {f["properties"]["coletor"] for f in pontos} == {"Ana Fictícia"}


def test_municipio_fora_da_pesquisa_e_quem_nao_e_membro(coleta, fabrica):
    pid = coleta["pid"]
    fora = f"/pesquisas/{pid}/monitoramento?municipio={FORTALEZA}"
    assert coleta["coordenacao"].chamar("GET", fora).status_code == 404
    assert fabrica("pesquisador").chamar("GET", f"/pesquisas/{pid}/monitoramento").status_code == 404
