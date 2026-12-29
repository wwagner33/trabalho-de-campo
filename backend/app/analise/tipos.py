"""Tipos e limites da análise que a API precisa ao iniciar, sem bibliotecas científicas.

A API carrega pandas, SciPy e Matplotlib só quando uma rota de análise é chamada (ADR 0004): as rotas de
sincronização e de gestão não pagam esse custo na partida a frio. Por isso, os modelos de entrada da API usam estes
tipos, e os módulos pesados (conjunto, exportar, graficos) os reexportam.
"""

from typing import Literal

TipoGrafico = Literal["barras", "setores", "histograma", "caixa", "dispersao", "linha", "likert"]
Formato = Literal["csv", "tsv", "xlsx"]
Coordenadas = Literal["exatas", "arredondadas", "municipio", "removidas"]
LIMITE_BYTES = 4_000_000  # a resposta de uma função da Vercel tem limite de 4,5 MB
