"""Números dos resultados: casos compartilhados com o TypeScript (compartilhado/casos-numeros.json)."""

import json
import math
from pathlib import Path

import pytest

from app.analise.relatorio import formatar

CASOS = json.loads((Path(__file__).parents[2] / "compartilhado/casos-numeros.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("caso", CASOS["casos"], ids=lambda c: f"{c['formato']}={c['valor']}")
def test_formatar(caso):
    valor = math.inf if caso["valor"] == "infinito" else caso["valor"]
    assert formatar(valor, caso["formato"]) == caso["texto"]
