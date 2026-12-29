"""Formato Markdown do formulário: exemplo do plano, ida e volta (inclusive aleatória) e problemas por linha."""

import random
import re
from pathlib import Path

import pytest

from app.dominio import condicao, formulario
from app.dominio import markdown_formulario as md

PLANO = (Path(__file__).parents[2] / "docs/plano-desenvolvimento.md").read_text(encoding="utf-8")
EXEMPLO = re.search(r"````markdown\n(.*?)````", PLANO, re.S).group(1)


def ida_e_volta(f: dict) -> tuple[dict, list[dict]]:
    return md.importar(md.exportar(f, versao=3))


def codigos(problemas: list[dict]) -> list[tuple[int, str]]:
    return [(p["linha"], p["codigo"]) for p in problemas]


def test_exemplo_do_plano_sem_problemas():
    f, problemas = md.importar(EXEMPLO)
    assert problemas == []
    todas = {p["variavel"]: p for _, _, p in formulario.perguntas(f)}
    assert todas["q10"]["tipo"] == "escolha_unica"
    assert [o["rotulo"] for o in todas["q10"]["opcoes"]] == ["Sim", "Não"]
    assert todas["q11"]["se"] == {"var": "q10", "op": "=", "valor": 1}
    assert todas["q13"]["tipo"] == "multipla_escolha"
    assert todas["q01"]["obrigatoria"] and todas["q01"]["sensivel"] == "hash"


def test_exemplo_do_plano_ida_e_volta():
    f, _ = md.importar(EXEMPLO)
    assert ida_e_volta(f) == (f, [])


def test_exportacao_canonica_e_estavel():
    f, _ = md.importar(EXEMPLO)
    texto = md.exportar(f, versao=2)
    assert texto.startswith('---\ntitulo: "') and "versao: 2" in texto
    assert md.exportar(md.importar(texto)[0], versao=2) == texto


ESCAPES = formulario.normalizar(
    {
        "titulo": 'Título com "aspas", dois-pontos: e \\ barra',
        "descricao": 'Primeira linha\n\n  Segunda com "aspas" e \\n literal',
        "secoes": [
            {
                "titulo": "",
                "perguntas": [
                    {
                        "variavel": "a1",
                        "enunciado": "Enunciado com {chaves} e \\ barra *",
                        "tipo": "texto_curto",
                        "padrao": "\\d{11}",
                        "sensivel": "hash",
                        "obrigatoria": True,
                    },
                    {
                        "variavel": "",
                        "enunciado": "abc. parece variável",
                        "tipo": "nota",
                        "ajuda": "# não é seção\n- não é opção\n\\ barra no início\n\n  recuo mantido",
                    },
                    {
                        "variavel": "a2",
                        "enunciado": "Escala",
                        "tipo": "escala",
                        "min": 0,
                        "max": 10,
                        "rotulo_min": 'Nada "mesmo"',
                        "rotulo_max": "Muito \\ demais",
                    },
                    {"variavel": "a3", "enunciado": "Decimal", "tipo": "decimal", "min": -0.5, "max": 1234.125},
                    {
                        "variavel": "a4",
                        "enunciado": "Escolha",
                        "tipo": "escolha_unica",
                        "opcoes": [{"valor": 0, "rotulo": "(zero)"}, {"valor": 9999, "rotulo": "[máximo] *"}],
                    },
                    {
                        "variavel": "a5",
                        "enunciado": "Condição com texto",
                        "tipo": "texto_longo",
                        "se": condicao.analisar('a1 = "di\\"z \\\\ x" ou (a4 = 0 e a3 > -0.5)'),
                    },
                ],
            },
            {"titulo": "Seção \\ com # e {chave}", "perguntas": []},
            {"titulo": "", "perguntas": [{"variavel": "a6", "enunciado": "Data", "tipo": "data", "se": None}]},
        ],
    }
)


def test_ida_e_volta_com_escapes():
    assert ida_e_volta(ESCAPES) == (ESCAPES, [])


def test_padrao_fica_legivel():
    assert 'padrao="\\d{11}"' in md.exportar(ESCAPES)


CARACTERES = "ab XYZáç0129 {}[]()\\\"'*_#-+.!:|`=<>"


def _texto(rng: random.Random, n: int = 12) -> str:
    return "".join(rng.choice(CARACTERES) for _ in range(rng.randint(0, n)))


def _pergunta(rng: random.Random, i: int) -> dict:
    tipo = rng.choice(formulario.TIPOS)
    p = {
        "variavel": f"v{i}" if tipo != "nota" else "",
        "enunciado": _texto(rng, 30),
        "tipo": tipo,
        "obrigatoria": rng.random() < 0.3,
        "ajuda": "\n".join(_texto(rng) for _ in range(rng.randint(0, 3))),
    }
    if tipo in formulario.COM_OPCOES:
        p["opcoes"] = [{"valor": v, "rotulo": _texto(rng)} for v in rng.sample(range(0, 50), rng.randint(0, 4))]
    if tipo in formulario.COM_LIMITES:
        p["min"] = rng.choice([None, rng.randint(-99, 99), round(rng.uniform(-9, 9), 3)])
        p["max"] = rng.choice([None, rng.randint(0, 9999)])
    if tipo == "texto_curto":
        p["padrao"] = rng.choice([None, _texto(rng)])
    if tipo == "escala":
        p["rotulo_min"], p["rotulo_max"] = _texto(rng), _texto(rng)
    if i > 1 and rng.random() < 0.4:
        valor = rng.choice([rng.randint(-5, 5), _texto(rng, 6)])
        p["se"] = {"var": f"v{rng.randint(1, i - 1)}", "op": rng.choice(["=", "!=", "<"]), "valor": valor}
    return p


@pytest.mark.parametrize("semente", range(150))
def test_ida_e_volta_aleatoria(semente):
    """Qualquer rascunho (mesmo com problemas de validação) volta igual do Markdown, sem erros de leitura."""
    rng = random.Random(semente)  # noqa: S311 — sequência reprodutível de teste, não criptografia
    n, secoes = 0, []
    for _ in range(rng.randint(1, 3)):
        perguntas = []
        for _ in range(rng.randint(0, 5)):
            n += 1
            perguntas.append(_pergunta(rng, n))
        secoes.append({"titulo": _texto(rng), "perguntas": perguntas})
    f = formulario.normalizar({"titulo": _texto(rng), "descricao": _texto(rng, 40), "secoes": secoes})
    volta, problemas = ida_e_volta(f)
    assert volta == f
    assert not [p for p in problemas if p["codigo"].startswith("md_")]


def test_tipo_inferido_e_variaveis_geradas():
    f, problemas = md.importar(
        "## Tem filhos? *\n- ( ) Sim\n- ( ) Não\n\n## Quais bens?\n- [ ] Casa\n- [x] Moto\n\n## Nome\n"
    )
    assert codigos(problemas) == [(1, "titulo_vazio")]
    p1, p2, p3 = f["secoes"][0]["perguntas"]
    assert (p1["variavel"], p1["tipo"], p1["obrigatoria"]) == ("q01", "escolha_unica", True)
    assert [o["valor"] for o in p1["opcoes"]] == [1, 2]
    assert (p2["variavel"], p2["tipo"]) == ("q02", "multipla_escolha")
    assert (p3["variavel"], p3["tipo"]) == ("q03", "texto_curto")


def test_variavel_gerada_nao_repete_existente():
    f, _ = md.importar("## q02. Primeira\n\n## Segunda\n")
    assert [p["variavel"] for p in f["secoes"][0]["perguntas"]] == ["q02", "q03"]


def test_problemas_com_numero_da_linha():
    texto = "\n".join(
        [
            "---",  # 1
            "titulo: Teste",  # 2
            "autor: alguém",  # 3
            "---",  # 4
            "Texto solto antes das perguntas.",  # 5
            "## a. Idade {tipo=inteiro min=dez}",  # 6
            '## b. Faixa {tipo=escolha_unica se="a >"}',  # 7
            "- Sim",  # 8
            "- ( ) Sim",  # 9
            "- [ ] Não",  # 10
            "### Subtítulo",  # 11
            "## c. Nome {tipo=texto_curto cor=azul}",  # 12
            "- ( ) Ignorada",  # 13
            '## a. Repetida {tipo=data se="d = 1"}',  # 14
            "## d. Sem fechar {tipo=inteiro",  # 15
            "## f. Atributos {tipo=inteiro min}",  # 16
            "## g. Mal escritos {tipo=inteiro min=1 x=}",  # 17
        ]
    )
    _, problemas = md.importar(texto)
    assert codigos(problemas) == [
        (3, "md_atributo_desconhecido"),
        (5, "md_texto_solto"),
        (6, "md_numero"),
        (7, "md_condicao"),
        (8, "md_opcao"),
        (11, "md_titulo"),
        (12, "md_atributo_desconhecido"),
        (12, "md_opcoes_ignoradas"),
        (14, "variavel_repetida"),
        (14, "condicao_variavel_posterior"),
        (15, "md_atributos"),
        (16, "md_numero"),
        (17, "md_atributos"),
    ]
    assert all(p["mensagem"] for p in problemas)


def test_cabecalho_nao_fechado_e_vazio():
    _, problemas = md.importar("---\ntitulo: X\n## a. Pergunta\n")
    assert (1, "md_cabecalho") in codigos(problemas)
    f, problemas = md.importar("")
    assert f == formulario.vazio() and codigos(problemas) == [(1, "sem_perguntas"), (1, "titulo_vazio")]


def test_opcoes_misturadas_sem_tipo():
    _, problemas = md.importar("---\ntitulo: X\n---\n## a. Bens\n- ( ) Casa\n- [ ] Moto\n")
    assert codigos(problemas) == [(4, "md_opcoes")]


def test_quebras_de_linha_do_windows():
    f, problemas = md.importar(EXEMPLO.replace("\n", "\r\n"))
    assert problemas == [] and f == md.importar(EXEMPLO)[0]
