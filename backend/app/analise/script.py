"""Script de uma análise, para o botão "Ver script" (plano, seção 6.5.6).

O script lê o CSV exportado pela plataforma (formato "CSV para Excel em português", valores em códigos), aplica os
mesmos filtros e chama a mesma função de app/analise/calculos.py, cujo código vai copiado dentro dele. Rodado no
computador do pesquisador, imprime os mesmos números que a plataforma mostra (o teste automatizado confere).
"""

import inspect

from app.analise import calculos
from app.analise.conjunto import Conjunto
from app.analise.tecnicas import Pedido, Tecnica

CABECALHO = '''# {titulo}
#
# Gerado pela Plataforma Trabalho de Campo em {data}.
# Pesquisa: {pesquisa}
#
# Reproduz a análise sobre o arquivo de dados exportado pela plataforma, no formato
# "CSV para Excel em português" e com os valores em códigos.
#
# Requisitos: Python 3.10 ou mais novo, com pandas e SciPy (pip install pandas scipy).
# Uso: python {arquivo} dados.csv

import json
import sys
import warnings

import numpy as np
import pandas as pd
from scipy import stats

ARQUIVO = sys.argv[1] if len(sys.argv) > 1 else "dados.csv"
# Códigos desta pesquisa para "Não se aplica" e "Sem resposta": viram valores ausentes.
AUSENTES_NUMERO = [{nsa_numero!r}, {sr_numero!r}]
AUSENTES_TEXTO = [{nsa_texto!r}, {sr_texto!r}]

# Tudo é lido como texto; os números são convertidos coluna a coluna (vírgula decimal).
dados = pd.read_csv(ARQUIVO, sep=";", encoding="utf-8-sig", dtype=str, keep_default_na=False)


def numerica(nome):
    """A coluna como número, com os códigos de ausentes trocados por NaN."""
    x = pd.to_numeric(dados[nome].str.replace(",", ".", regex=False), errors="coerce")
    return x.mask(x.isin(AUSENTES_NUMERO))

'''

RODAPE = """

print(json.dumps(resultado, ensure_ascii=False, indent=2))
"""


def _comentario(texto: str) -> str:
    """Texto de uma linha só, para ir num comentário: quebras de linha e outros espaços viram um espaço.

    O nome da pesquisa é escrito pela coordenação e o script roda no computador de outra pessoa: nada dele pode sair
    do comentário e virar código.
    """
    return " ".join(str(texto).split())


def _filtros(c: Conjunto) -> str:
    f, linhas = c.filtros, []
    if f.municipio is not None:
        linhas.append(f'dados = dados[dados["municipio_codigo"] == {str(f.municipio)!r}]')
    if f.coletor is not None:
        linhas.append(f'dados = dados[dados["coletor_id"] == {str(f.coletor)!r}]')
    if f.inicio is not None:
        linhas.append(f'dados = dados[dados["finalizada_em"].str[:10] >= {f.inicio.isoformat()!r}]')
    if f.fim is not None:
        linhas.append(f'dados = dados[dados["finalizada_em"].str[:10] <= {f.fim.isoformat()!r}]')
    if f.variavel is not None:
        v = c.variavel(f.variavel)
        if v.numerica:
            linhas.append(f"dados = dados[numerica({v.nome!r}) == {float(f.valor)!r}]")
        else:
            linhas.append(f"dados = dados[dados[{v.nome!r}] == {str(f.valor)!r}]")
    if not linhas:
        return ""
    return "# Filtros aplicados na plataforma.\n" + "\n".join(linhas) + "\n"


def gerar(c: Conjunto, t: Tecnica, p: Pedido, titulo: str, data: str) -> tuple[str, str]:
    """Nome do arquivo e código do script."""
    variaveis = t.conferir(c, p)
    if t.chave == "frequencias":
        t.executar(c, p)  # escolhe entre frequências simples e múltipla escolha
    entrada = t.entrada(c, p, variaveis)
    funcoes = [calculos.numero, t.funcao]
    if t.funcao is calculos.cronbach:
        funcoes.insert(1, calculos._alfa)
    fontes = "\n\n".join(inspect.getsource(f) for f in funcoes)
    arquivo = f"analise_{t.chave}.py"
    a = c.ausentes
    cabecalho = CABECALHO.format(
        titulo=_comentario(titulo),
        data=_comentario(data),
        pesquisa=_comentario(c.pesquisa["nome"]),
        arquivo=arquivo,
        nsa_numero=a["nsa_numero"],
        sr_numero=a["sr_numero"],
        nsa_texto=a["nsa_texto"],
        sr_texto=a["sr_texto"],
    )
    corpo = "\n" + _filtros(c) + "\n" + fontes + "\n\n\n" + entrada.codigo
    return arquivo, cabecalho + corpo + RODAPE
