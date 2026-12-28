"""Conferência das respostas: casos compartilhados com o TypeScript (compartilhado/casos-respostas.json)."""

import json
import time
from pathlib import Path

import pytest

from app.dominio import respostas
from tests.test_formulario import montar

CASOS = json.loads((Path(__file__).parents[2] / "compartilhado/casos-respostas.json").read_text(encoding="utf-8"))


def valor(caso: dict):
    if "repetir" in caso:
        texto, vezes = caso["repetir"]
        return texto * vezes
    return caso["valor"]


def pergunta(parcial: dict) -> dict:
    return montar({"secoes": [{"perguntas": [{"variavel": "q01"} | parcial]}]})["secoes"][0]["perguntas"][0]


@pytest.mark.parametrize("caso", CASOS["perguntas"], ids=lambda c: f"{c['pergunta']['tipo']}={str(valor(c))[:24]}")
def test_pergunta(caso):
    assert respostas.conferir_resposta(pergunta(caso["pergunta"]), valor(caso)) == caso["erro"]


@pytest.mark.parametrize("caso", CASOS["formularios"]["casos"], ids=lambda c: json.dumps(c["respostas"]))
def test_formulario(caso):
    f = montar(CASOS["formularios"]["formulario"])
    assert respostas.conferir_respostas(f, caso["respostas"]) == caso["erros"]
    assert respostas.efetivas(f, caso["respostas"]) == caso["efetivas"]


def test_padrao_demorado_nao_trava_o_servidor():
    # Retrocesso catastrófico: sem prazo, levaria anos. Com o prazo, a conferência fica com a do aparelho.
    p = pergunta({"tipo": "texto_curto", "padrao": r"((a|aa)+)+\$"})
    inicio = time.monotonic()
    assert respostas.conferir_resposta(p, "a" * 60 + "!") is None
    assert time.monotonic() - inicio < 1


def test_midias_das_respostas():
    f = montar(
        {
            "secoes": [
                {
                    "perguntas": [
                        {"variavel": "foto", "tipo": "imagem"},
                        {"variavel": "voz", "tipo": "audio"},
                        {"variavel": "nome", "tipo": "texto_curto"},
                    ]
                }
            ]
        }
    )
    ids = "0f8c7a52-1b2c-4d3e-8f90-123456789abc", "1f8c7a52-1b2c-4d3e-8f90-123456789abc"
    r = {"foto": ids[0], "voz": ids[1], "nome": ids[0]}
    assert respostas.midias_das_respostas(f, r) == {ids[0]: ("foto", "imagem"), ids[1]: ("voz", "audio")}
