"""Esquema do formulário: casos compartilhados com o TypeScript (compartilhado/casos-formulario.json)."""

import json
from pathlib import Path

import pytest

from app.dominio import formulario
from app.dominio.condicao import analisar

CASOS = json.loads((Path(__file__).parents[2] / "compartilhado/casos-formulario.json").read_text(encoding="utf-8"))
PADRAO = {
    "variavel": "",
    "enunciado": "",
    "tipo": "texto_curto",
    "ajuda": "",
    "obrigatoria": False,
    "opcoes": [],
    "min": None,
    "max": None,
    "padrao": None,
    "rotulo_min": None,
    "rotulo_max": None,
    "sensivel": None,
    "se": None,
}


def montar(f: dict) -> dict:
    """Completa as perguntas parciais dos casos, como faz o teste em TypeScript."""

    def pergunta(p):
        tipo = p.get("tipo", "texto_curto")
        completa = PADRAO | {"mensuracao": formulario.MENSURACAO.get(tipo, (None,))[0]} | p
        return completa | {"se": analisar(p["se"]) if p.get("se") else None}

    return {
        "titulo": f.get("titulo", ""),
        "descricao": f.get("descricao", ""),
        "secoes": [
            {"titulo": s.get("titulo", ""), "perguntas": [pergunta(p) for p in s["perguntas"]]} for s in f["secoes"]
        ],
    }


@pytest.mark.parametrize("caso", CASOS["validacao"], ids=lambda c: c["nome"])
def test_validacao(caso):
    obtidos = [
        [p["gravidade"], p["codigo"], p["secao"], p["pergunta"]] for p in formulario.validar(montar(caso["formulario"]))
    ]
    assert sorted(obtidos, key=str) == sorted(caso["problemas"], key=str)


@pytest.mark.parametrize("caso", CASOS["saltos"]["casos"], ids=lambda c: json.dumps(c["respostas"]))
def test_saltos(caso):
    visiveis, nsa = formulario.aplicar_saltos(montar(CASOS["saltos"]["formulario"]), caso["respostas"])
    assert (visiveis, nsa) == (caso["visiveis"], caso["nao_se_aplica"])


def test_dicionario():
    linhas = formulario.dicionario(montar(CASOS["dicionario"]["formulario"]))
    assert [{k: linha[k] for k in ("variavel", "origem", "valores", "condicao")} for linha in linhas] == CASOS[
        "dicionario"
    ]["linhas"]


def test_normalizar_completa_e_limpa():
    f = formulario.normalizar(
        {
            "titulo": "  Título  ",
            "secoes": [
                {
                    "perguntas": [
                        {
                            "variavel": " q1 ",
                            "enunciado": "Linha\nquebrada ",
                            "tipo": "inteiro",
                            "min": 2.0,
                            "opcoes": [{}],
                        },
                        {"variavel": "x", "enunciado": "Nota", "tipo": "nota", "obrigatoria": True},
                        {"enunciado": "E", "tipo": "escolha_unica", "mensuracao": "", "ajuda": "\n a \n\n b  \n\n"},
                    ]
                }
            ],
        }
    )
    p1, nota, p3 = f["secoes"][0]["perguntas"]
    assert f["titulo"] == "Título" and f["secoes"][0]["titulo"] == ""
    assert (p1["variavel"], p1["enunciado"], p1["min"], p1["opcoes"], p1["mensuracao"]) == (
        "q1",
        "Linha quebrada",
        2,
        [],
        "escalar",
    )
    assert type(p1["min"]) is int
    assert (nota["variavel"], nota["obrigatoria"]) == ("", False)
    assert (p3["mensuracao"], p3["ajuda"]) == ("nominal", " a\n\n b")
    assert set(p3) == set(PADRAO) | {"mensuracao"}
    assert formulario.normalizar(f) == f


@pytest.mark.parametrize(
    "ruim",
    [
        None,
        [],
        {"secoes": {}},
        {"secoes": [[]]},
        {"secoes": [{"perguntas": [1]}]},
        {"secoes": [{"perguntas": [{"se": {"x": 1}}]}]},
    ],
)
def test_normalizar_recusa_forma_invalida(ruim):
    with pytest.raises(ValueError):
        formulario.normalizar(ruim)


def test_limites_iguais_ao_typescript():
    limites = CASOS["limites"]
    assert (limites["perguntas"], limites["secoes"], limites["opcoes"]) == (
        formulario.MAX_PERGUNTAS,
        formulario.MAX_SECOES,
        formulario.MAX_OPCOES,
    )
    assert limites["tamanhos"] == formulario.TAMANHOS


@pytest.mark.parametrize(
    ("dados", "trecho"),
    [
        ({"titulo": "x" * 201}, "título pode ter até 200"),
        ({"secoes": [{"titulo": "", "perguntas": [{"enunciado": "e" * 1001}]}]}, "enunciado pode ter até 1000"),
        ({"secoes": [{"perguntas": [{"tipo": "escolha_unica", "opcoes": [{"rotulo": "r"}] * 301}]}]}, "300 opções"),
        ({"secoes": [{"perguntas": []}] * 101}, "100 seções"),
    ],
)
def test_tamanhos_recusados(dados, trecho):
    with pytest.raises(ValueError, match=trecho):
        formulario.normalizar(dados)


def test_variaveis_removidas():
    caso = CASOS["removidas"]
    antiga, nova = formulario.normalizar(montar(caso["antiga"])), formulario.normalizar(montar(caso["nova"]))
    assert formulario.variaveis_removidas(antiga, nova) == caso["esperado"]
    assert formulario.variaveis_removidas(nova, nova) == []
