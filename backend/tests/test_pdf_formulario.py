"""Questionário em PDF: A4, numeração, indicações de salto e paginação."""

import io

from pypdf import PdfReader

from app.dominio import formulario, pdf_formulario
from app.dominio import markdown_formulario as md
from tests.test_markdown_formulario import ESCAPES, EXEMPLO


def ler(pdf: bytes) -> tuple[PdfReader, str]:
    leitor = PdfReader(io.BytesIO(pdf))
    return leitor, "\n".join(pagina.extract_text() for pagina in leitor.pages)


def test_exemplo_do_plano():
    f, _ = md.importar(EXEMPLO)
    leitor, texto = ler(pdf_formulario.gerar(f, 4))
    a4 = (595.28, 841.89)  # pontos (ISO 216)
    for pagina in leitor.pages:
        assert abs(float(pagina.mediabox.width) - a4[0]) < 1 and abs(float(pagina.mediabox.height) - a4[1]) < 1
    assert leitor.metadata.title == f["titulo"]
    assert "Versão 4" in texto and f"Página 1 de {len(leitor.pages)}" in texto
    for trecho in (
        "1. Nome do(a) entrevistado(a) *",
        "Município:",
        "Entrevistador(a):",
        "Marque uma opção.",
        "Responda somente se a questão 4 (q10) for «Sim».",
        "mínimo 1900, máximo 2027",
        "Não  (2)  → vá para a questão 6",
    ):
        assert trecho in texto, trecho


def test_indicacao_de_salto():
    f, _ = md.importar(EXEMPLO)
    _, texto = ler(pdf_formulario.gerar(f, 1))
    assert "Sim  (1)  →" not in texto  # Sim segue para a questão seguinte
    fim = formulario.normalizar(
        {
            "secoes": [
                {
                    "perguntas": [
                        {
                            "variavel": "a",
                            "enunciado": "Continua?",
                            "tipo": "escolha_unica",
                            "opcoes": [{"valor": 1, "rotulo": "Sim"}, {"valor": 2, "rotulo": "Não"}],
                        },
                        {
                            "variavel": "b",
                            "enunciado": "Por quê?",
                            "tipo": "texto_curto",
                            "se": {"var": "a", "op": "=", "valor": 1},
                        },
                    ]
                }
            ]
        }
    )
    _, texto = ler(pdf_formulario.gerar(fim, 1))
    assert "Não  (2)  → vá para o fim do questionário" in texto


def test_rascunho_e_textos_dificeis():
    _, texto = ler(pdf_formulario.gerar(ESCAPES, None))
    assert "Rascunho (não publicado)" in texto
    assert "Orientação: abc. parece variável" in texto
    assert '«di"z \\ x»' in texto  # valor de texto da condição, sem escapes


def test_muitas_perguntas_quebram_pagina():
    perguntas = [{"variavel": f"p{i}", "enunciado": f"Pergunta número {i}", "tipo": "texto_longo"} for i in range(40)]
    f = formulario.normalizar({"titulo": "Longo", "secoes": [{"titulo": "Única", "perguntas": perguntas}]})
    leitor, texto = ler(pdf_formulario.gerar(f, 1))
    assert len(leitor.pages) > 5 and "40. Pergunta número 39" in texto


def test_formulario_vazio_nao_falha():
    _, texto = ler(pdf_formulario.gerar(formulario.vazio(), None))
    assert "Formulário sem título" in texto
