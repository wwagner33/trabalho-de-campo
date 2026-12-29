"""Casos compartilhados com o TypeScript (compartilhado/casos-condicoes.json)."""

import json
from pathlib import Path

import pytest

from app.dominio.condicao import MAX_GRUPOS, ErroCondicao, analisar, avaliar, conferir, formatar

CASOS = json.loads((Path(__file__).parents[2] / "compartilhado/casos-condicoes.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("caso", CASOS["avaliacao"], ids=lambda c: c[0])
def test_avaliacao(caso):
    texto, esperado, *mudancas = caso
    respostas = CASOS["respostas"] | (mudancas[0] if mudancas else {})
    assert avaliar(analisar(texto), respostas) is esperado


@pytest.mark.parametrize("caso", CASOS["analise"], ids=lambda c: c["texto"])
def test_analise_e_forma_canonica(caso):
    arvore = analisar(caso["texto"])
    assert arvore == caso["arvore"]
    assert formatar(arvore) == caso["canonico"]
    assert analisar(formatar(arvore)) == arvore
    conferir(arvore)


@pytest.mark.parametrize("texto", CASOS["erros"])
def test_erros(texto):
    with pytest.raises(ErroCondicao):
        analisar(texto)


def test_tipos_numericos_iguais_aos_do_typescript():
    # 1.0 vira 1 (inteiro), como no JavaScript, para que as árvores coincidam no JSON.
    assert type(analisar("q10 = 1.0")["valor"]) is int


@pytest.mark.parametrize(
    "arvore",
    [
        None,
        [],
        {"e": [{"var": "q1", "op": "=", "valor": 1}]},
        {"var": "Q1", "op": "=", "valor": 1},
        {"var": "e", "op": "=", "valor": 1},
        {"var": "q1", "op": "==", "valor": 1},
        {"var": "q1", "op": "=", "valor": True},
        {"var": "q1", "op": "=", "valor": [1]},
        {"var": "q1", "op": "=", "valor": float("nan")},
        {"var": "q1", "op": "respondida", "valor": 1},
        {"var": "q1", "op": "=", "valor": 1, "codigo": "x"},
        {"e": [], "ou": []},
    ],
)
def test_arvores_malformadas(arvore):
    with pytest.raises(ErroCondicao):
        conferir(arvore)


def test_aninhamento_limitado():
    """O texto mais profundo aceito gera uma árvore que passa na conferência; uma árvore além disso é recusada."""
    texto = "a = 1"
    for _ in range(10):  # cada nível de parênteses encaixa um "ou" dentro de um "e"
        texto = f"({texto} ou b = 1) e c = 1"
    conferir(analisar(texto))
    with pytest.raises(ErroCondicao, match="Parênteses demais"):
        analisar(f"({texto} ou b = 1) e c = 1")
    no = {"var": "a", "op": "=", "valor": 1}
    for i in range(MAX_GRUPOS + 1):
        no = {("e" if i % 2 else "ou"): [no, {"var": "b", "op": "respondida"}]}
    with pytest.raises(ErroCondicao):
        conferir(no)
    with pytest.raises(ErroCondicao, match="Parênteses demais"):
        analisar("(" * 3000 + "a = 1" + ")" * 3000)
