"""Formulário da pesquisa pela API: rascunho, revisões, publicação, versões imutáveis, importação e exportação."""

import io

import pytest
from pypdf import PdfReader
from sqlalchemy.exc import DBAPIError

from app.banco import executar, linha, motor
from app.dominio import formulario
from tests.conftest import FORMULARIO, publicar_formulario, salvar_formulario
from tests.test_pesquisas import METAS, nova

NORMALIZADO = formulario.normalizar(FORMULARIO)


def com(**mudancas) -> dict:
    """FORMULARIO com a segunda pergunta alterada."""
    segunda = FORMULARIO["secoes"][0]["perguntas"][1] | mudancas
    return FORMULARIO | {
        "secoes": [{"titulo": "Imóvel", "perguntas": [FORMULARIO["secoes"][0]["perguntas"][0], segunda]}]
    }


@pytest.fixture
def pesquisa(pesquisadora) -> str:
    return f"/pesquisas/{nova(pesquisadora)}"


def test_rascunho_comeca_vazio_e_guarda_revisoes(pesquisadora, pesquisa):
    inicio = pesquisadora.ok("GET", f"{pesquisa}/formulario")
    assert (inicio["revisao"], inicio["versoes"], inicio["publicada"]) == (0, [], None)
    assert inicio["rascunho"]["titulo"] == "Pesquisa fictícia"
    assert inicio["pode_editar"] and inicio["pode_publicar"] and inicio["alterado"]
    assert [p["codigo"] for p in inicio["problemas"]] == ["sem_perguntas"]

    salvo = pesquisadora.ok("PUT", f"{pesquisa}/formulario", {"formulario": FORMULARIO, "revisao": 0})
    assert salvo == {"revisao": 1, "problemas": []}
    atual = pesquisadora.ok("GET", f"{pesquisa}/formulario")
    assert atual["rascunho"] == NORMALIZADO and atual["atualizado_por"]

    # Duas abas (ou duas pessoas) a partir da mesma revisão: a segunda gravação é recusada.
    assert (
        pesquisadora.chamar("PUT", f"{pesquisa}/formulario", {"formulario": FORMULARIO, "revisao": 0}).status_code
        == 409
    )
    assert pesquisadora.ok("PUT", f"{pesquisa}/formulario", {"formulario": FORMULARIO, "revisao": 1})["revisao"] == 2
    r = pesquisadora.chamar("PUT", f"{pesquisa}/formulario", {"formulario": FORMULARIO, "revisao": 1})
    assert r.status_code == 409 and "outra pessoa" in r.json()["detail"]
    assert pesquisadora.ok("GET", pesquisa)["formulario"] == {"versao": None, "tem_rascunho": True}


def test_publicar_versao_2_nao_altera_a_1(pesquisadora, pesquisa):
    assert publicar_formulario(pesquisadora, pesquisa) == 1
    estado = pesquisadora.ok("GET", f"{pesquisa}/formulario")
    assert (estado["alterado"], estado["publicada"]) == (False, NORMALIZADO)
    r = pesquisadora.chamar("POST", f"{pesquisa}/formulario/publicar", {"revisao": estado["revisao"]})
    assert (r.status_code, r.json()["detail"]) == (409, "Nada mudou desde a versão 1.")

    revisao = salvar_formulario(pesquisadora, pesquisa, com(variavel="ano", enunciado="Ano em que o título saiu"))
    publicada = pesquisadora.ok("POST", f"{pesquisa}/formulario/publicar", {"revisao": revisao})
    assert publicada == {"versao": 2, "variaveis_removidas": ["q02"]}

    v1 = pesquisadora.ok("GET", f"{pesquisa}/formulario/versoes/1")
    v2 = pesquisadora.ok("GET", f"{pesquisa}/formulario/versoes/2")
    assert v1["definicao"] == NORMALIZADO and v1["publicada_por"]
    assert v2["definicao"]["secoes"][0]["perguntas"][1]["variavel"] == "ano"
    assert [v["versao"] for v in pesquisadora.ok("GET", f"{pesquisa}/formulario")["versoes"]] == [2, 1]
    assert pesquisadora.ok("GET", pesquisa)["formulario"]["versao"] == 2
    assert pesquisadora.chamar("GET", f"{pesquisa}/formulario/versoes/3").status_code == 404


def test_publicacao_recusada(pesquisadora, pesquisa):
    r = pesquisadora.chamar("POST", f"{pesquisa}/formulario/publicar", {"revisao": 1})
    assert (r.status_code, r.json()["detail"]) == (409, "Monte o formulário antes de publicar.")
    revisao = salvar_formulario(pesquisadora, pesquisa, com(se={"var": "q09", "op": "=", "valor": 1}))
    r = pesquisadora.chamar("POST", f"{pesquisa}/formulario/publicar", {"revisao": revisao})
    assert (r.status_code, r.json()["detail"]) == (409, "Corrija 1 erro antes de publicar.")
    revisao = salvar_formulario(pesquisadora, pesquisa)
    r = pesquisadora.chamar("POST", f"{pesquisa}/formulario/publicar", {"revisao": revisao - 1})
    assert r.status_code == 409 and "outra pessoa" in r.json()["detail"]


@pytest.mark.parametrize(
    ("dados", "trecho"),
    [
        ({"secoes": "x"}, "formato inválido"),
        ({"titulo": "t" * 201, "secoes": []}, "título pode ter até 200"),
        ({"secoes": [{"perguntas": [{"variavel": "a", "se": {"var": "a", "op": "=="}}]}]}, ""),
    ],
)
def test_rascunho_malformado(pesquisadora, pesquisa, dados, trecho):
    r = pesquisadora.chamar("PUT", f"{pesquisa}/formulario", {"formulario": dados, "revisao": 0})
    assert r.status_code == 422 and trecho in r.json()["detail"]


def test_exportar_e_reimportar(pesquisadora, pesquisa):
    salvar_formulario(pesquisadora, pesquisa)
    r = pesquisadora.chamar("GET", f"{pesquisa}/formulario/exportar?formato=md")
    assert r.headers["content-type"].startswith("text/markdown")
    assert r.headers["content-disposition"] == 'attachment; filename="formulario-rascunho.md"'
    lido = pesquisadora.ok("POST", "/formularios/importar", {"texto": r.text})
    assert lido == {"formulario": NORMALIZADO, "problemas": []}

    publicar_formulario(pesquisadora, pesquisa)
    r = pesquisadora.chamar("GET", f"{pesquisa}/formulario/exportar?formato=pdf&versao=1")
    assert r.headers["content-type"] == "application/pdf" and "questionario-v1.pdf" in r.headers["content-disposition"]
    texto = "".join(p.extract_text() for p in PdfReader(io.BytesIO(r.content)).pages)
    assert "Versão 1" in texto and "Responda somente se a questão 1 (q01) for «Sim»." in texto
    assert "versao: 1" in pesquisadora.chamar("GET", f"{pesquisa}/formulario/exportar?formato=md&versao=1").text
    assert pesquisadora.chamar("GET", f"{pesquisa}/formulario/exportar?formato=pdf&versao=7").status_code == 404
    assert pesquisadora.chamar("GET", f"{pesquisa}/formulario/exportar?formato=doc").status_code == 422


def test_importar_aponta_linhas(pesquisadora):
    lido = pesquisadora.ok("POST", "/formularios/importar", {"texto": "## a. Idade {tipo=inteiro min=x}\n"})
    assert [(p["linha"], p["codigo"]) for p in lido["problemas"]] == [(1, "md_numero"), (1, "titulo_vazio")]


def test_campo_ve_somente_o_publicado(pesquisadora, fabrica, pesquisa):
    campo = fabrica()
    pesquisadora.ok("POST", f"{pesquisa}/membros", {"email": campo.email, "papel": "campo"})
    salvar_formulario(pesquisadora, pesquisa)
    estado = campo.ok("GET", f"{pesquisa}/formulario")
    assert (estado["rascunho"], estado["publicada"], estado["pode_editar"]) == (None, None, False)
    assert "problemas" not in estado
    assert campo.chamar("GET", f"{pesquisa}/formulario/exportar?formato=md").status_code == 403
    r = campo.chamar("PUT", f"{pesquisa}/formulario", {"formulario": FORMULARIO, "revisao": 1})
    assert (r.status_code, r.json()["detail"]) == (
        403,
        "Só a coordenação e os pesquisadores da pesquisa podem fazer isto.",
    )
    publicar_formulario(pesquisadora, pesquisa)
    assert campo.ok("GET", f"{pesquisa}/formulario")["publicada"] == NORMALIZADO


def test_pesquisa_encerrada_congela_o_formulario(pesquisadora):
    p = f"/pesquisas/{nova(pesquisadora, municipios=METAS)}"
    publicar_formulario(pesquisadora, p)
    for situacao in ("em_coleta", "encerrada"):
        pesquisadora.ok("POST", f"{p}/situacao", {"situacao": situacao})
    estado = pesquisadora.ok("GET", f"{p}/formulario")
    assert not estado["pode_editar"] and not estado["pode_publicar"]
    assert (
        pesquisadora.chamar(
            "PUT", f"{p}/formulario", {"formulario": com(enunciado="Outro"), "revisao": estado["revisao"]}
        ).status_code
        == 409
    )
    assert pesquisadora.chamar("POST", f"{p}/formulario/publicar", {"revisao": estado["revisao"]}).status_code == 409
    assert pesquisadora.ok("GET", f"{p}/formulario/versoes/1")["definicao"] == NORMALIZADO


def test_versao_publicada_e_imutavel_no_banco(pesquisadora, pesquisa):
    publicar_formulario(pesquisadora, pesquisa)
    pesquisa_id = pesquisa.rsplit("/", 1)[1]
    for sql in (
        "update formulario_versao set definicao = '{}'::jsonb where pesquisa_id = :p",
        "delete from formulario_versao where pesquisa_id = :p",
    ):
        with pytest.raises(DBAPIError, match="não pode ser alterada"), motor().begin() as banco:
            executar(banco, sql, p=pesquisa_id)
    # Excluir a pesquisa em rascunho leva as versões junto (cascata).
    pesquisadora.ok("DELETE", pesquisa)
    with motor().begin() as banco:
        assert (
            linha(banco, "select count(*) as n from formulario_versao where pesquisa_id = :p", p=pesquisa_id)["n"] == 0
        )


def test_corpo_grande_demais(cliente):
    r = cliente.post("/api/v1/formularios/importar", content=b"x" * (2 * 1024 * 1024 + 1))
    assert (r.status_code, r.json()["detail"]) == (413, "Envio grande demais.")
