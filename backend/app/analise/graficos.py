"""Gráficos gerados no servidor com Matplotlib (plano, seção 6.5.3): SVG para a tela, PNG para o relatório.

Todo gráfico vem com a tabela dos dados que desenha e com um texto alternativo. Padrão Estratégia: cada tipo é uma
função que recebe o conjunto e devolve a figura e a tabela; `GRAFICOS` os registra pelo nome.

Cores (ADR 0010), conferidas com o validador de paletas: uma série em azul #257de0; setores com as cores categóricas
em ordem fixa (até 6 fatias, inclusive o par entre a última e a primeira; acima disso, 5 fatias e "Outras" em cinza),
sempre com rótulo direto e tabela, porque algumas cores têm contraste abaixo de 3:1; escala Likert divergente, com
braços vermelho e azul de mesma luminosidade (passos 250, 450 e 650; vermelhos #ee9c92, #d04a42, #89231f, calculados em
OKLab com a luminosidade dos azuis) e cinza no ponto neutro. Texto em #191919 e #666666, grade #e7e7e7, eixo #c2c2c2.
Barras separadas por um filete branco. Os textos dos rótulos viram desenho (não texto) no SVG.

O pyplot guarda estado global e não é seguro entre linhas de execução; as rotas síncronas do FastAPI rodam num grupo
de linhas. Por isso as figuras são criadas com `matplotlib.figure.Figure`, sem o pyplot (como no exemplo de servidor
web do Matplotlib), e o desenho passa por uma trava (exclusão mútua): um gráfico por vez em cada instância.
"""

import io
import math
import threading
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd
from fastapi import HTTPException

from app.analise.conjunto import ESCALAR, NOMINAL, OPCAO, ORDINAL, Conjunto
from app.analise.tecnicas import valores_da_variavel

RECURSOS = Path(__file__).resolve().parent.parent / "recursos"
AZUL = "#257de0"
CATEGORICAS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
VERMELHOS = ["#ee9c92", "#d04a42", "#89231f"]  # claro -> escuro
AZUIS = ["#84b9f3", "#257de0", "#0f4a96"]
NEUTRO = "#efefef"
OUTRAS = "#d9d9d9"  # cinza de contexto, fora da lista categórica
TEXTO, TEXTO_2, GRADE, EIXO = "#191919", "#666666", "#e7e7e7", "#c2c2c2"
MAX_FATIAS = 6
MAX_PONTOS_TABELA = 1000
TRAVA = threading.RLock()

Tipo = Literal["barras", "setores", "histograma", "caixa", "dispersao", "linha", "likert"]


@dataclass(frozen=True)
class PedidoGrafico:
    tipo: Tipo
    variaveis: tuple[str, ...] = ()
    grupo: str | None = None


@dataclass
class Grafico:
    titulo: str
    descricao: str  # texto alternativo
    tabela: dict
    figura: object

    def svg(self) -> str:
        saida = io.StringIO()
        with TRAVA:
            self.figura.savefig(saida, format="svg", bbox_inches="tight")
        return saida.getvalue()

    def png(self, dpi: int = 200) -> bytes:
        saida = io.BytesIO()
        with TRAVA:
            self.figura.savefig(saida, format="png", dpi=dpi, bbox_inches="tight", facecolor="white")
        return saida.getvalue()


@cache
def _mpl():
    """Matplotlib só é carregado quando um gráfico é pedido (partida a frio das outras rotas; seção 8.4)."""
    import matplotlib
    from matplotlib import font_manager

    for arquivo in ("Montserrat-Regular.ttf", "Montserrat-Bold.ttf"):
        font_manager.fontManager.addfont(str(RECURSOS / arquivo))
    matplotlib.rcParams.update(
        {
            "font.family": ["Montserrat", "DejaVu Sans"],  # DejaVu (do Matplotlib) para letras gregas
            "font.size": 10,
            "text.color": TEXTO,
            "axes.labelcolor": TEXTO_2,
            "axes.edgecolor": EIXO,
            "axes.titlesize": 12,
            "axes.titleweight": "bold",
            "axes.titlelocation": "left",
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.grid": True,
            "grid.color": GRADE,
            "grid.linewidth": 0.8,
            "axes.axisbelow": True,
            "xtick.color": TEXTO_2,
            "ytick.color": TEXTO_2,
            "legend.frameon": False,
            "svg.hashsalt": "trabalho-de-campo",  # SVG igual para os mesmos dados
            "figure.dpi": 100,
        }
    )
    return matplotlib


def _figura(largura: float = 7.5, altura: float = 4.2):
    from matplotlib.figure import Figure

    figura = Figure(figsize=(largura, altura), layout="constrained")
    return figura, figura.subplots()


def _tabela(colunas, formatos, linhas, nota: str | None = None) -> dict:
    return {"titulo": None, "colunas": colunas, "formatos": formatos, "linhas": linhas, "nota": nota}


def _br(x: float, casas: int = 1) -> str:
    return f"{x:.{casas}f}".replace(".", ",")


def _eixo(eixo, contagem: bool = False) -> None:
    """Números do eixo com vírgula decimal; contagens só em inteiros."""
    from matplotlib.ticker import FuncFormatter, MaxNLocator

    if contagem:
        eixo.set_major_locator(MaxNLocator(integer=True))
    eixo.set_major_formatter(FuncFormatter(lambda v, _: f"{v:.10g}".replace(".", ",")))


def _validos(c: Conjunto, nome: str) -> pd.Series:
    return pd.to_numeric(c.valores[nome], errors="coerce").dropna()


def _uma(c: Conjunto, p: PedidoGrafico, papeis: tuple[str, ...]):
    if len(p.variaveis) != 1:
        raise HTTPException(422, "Este gráfico pede uma variável.")
    v = c.variavel(p.variaveis[0])
    if v.papel not in papeis:
        raise HTTPException(422, f"{v.nome} não serve para este gráfico.")
    return v


def _contagens(c: Conjunto, v) -> tuple[list[str], list[int]]:
    x = _validos(c, v.nome)
    valores = valores_da_variavel(c, v)
    return [v.rotulo(a) for a in valores], [int((x == a).sum()) for a in valores]


# ------------------------------------------------------------------------------------------- tipos


def barras(c: Conjunto, p: PedidoGrafico) -> Grafico:
    v = _uma(c, p, (NOMINAL, ORDINAL, OPCAO, ESCALAR))
    rotulos, contagens = _contagens(c, v)
    n = sum(contagens)
    fig, ax = _figura(7.5, max(2.4, 0.42 * len(rotulos) + 1.2))
    posicoes = np.arange(len(rotulos))[::-1]
    ax.barh(posicoes, contagens, color=AZUL, height=0.7, edgecolor="white", linewidth=1.5)
    ax.set_yticks(posicoes, rotulos)
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("Formulários")
    _eixo(ax.xaxis, contagem=True)
    if len(rotulos) <= 12:
        for y, valor in zip(posicoes, contagens, strict=True):
            texto = f"{valor} ({_br(100 * valor / n)}%)" if n else "0"
            ax.annotate(
                texto, (valor, y), xytext=(4, 0), textcoords="offset points", va="center", color=TEXTO, fontsize=9
            )
    ax.set_xlim(0, max(contagens + [1]) * 1.18)
    ax.set_title(f"{v.nome}: {v.enunciado[:70]}")
    linhas = [[r, k, 100 * k / n if n else None] for r, k in zip(rotulos, contagens, strict=True)]
    descricao = f"Barras horizontais com as frequências de {v.nome} ({n} casos válidos)."
    return Grafico(
        f"Barras de {v.nome}",
        descricao,
        _tabela(["Resposta", "Frequência", "%"], ["texto", "inteiro", "percentual"], linhas),
        fig,
    )


def setores(c: Conjunto, p: PedidoGrafico) -> Grafico:
    v = _uma(c, p, (NOMINAL, ORDINAL, OPCAO))
    rotulos, contagens = _contagens(c, v)
    pares = [(r, k) for r, k in zip(rotulos, contagens, strict=True) if k > 0]
    n = sum(k for _, k in pares)
    if not pares:
        raise HTTPException(422, f"{v.nome} não tem casos válidos para o gráfico de setores.")
    nota, cores = None, CATEGORICAS[: len(pares)]
    if len(pares) > MAX_FATIAS:
        pares = sorted(pares, key=lambda x: -x[1])
        outras = sum(k for _, k in pares[MAX_FATIAS - 1 :])
        pares = pares[: MAX_FATIAS - 1] + [("Outras", outras)]
        cores = CATEGORICAS[: MAX_FATIAS - 1] + [OUTRAS]
        nota = f'As respostas menos frequentes foram somadas em "Outras" (setores com no máximo {MAX_FATIAS} fatias).'
    fig, ax = _figura(6.5, 4.2)
    ax.grid(False)
    cunhas, _ = ax.pie(
        [k for _, k in pares],
        colors=cores,
        startangle=90,
        counterclock=False,
        wedgeprops={"edgecolor": "white", "linewidth": 2},
    )
    for cunha, (rotulo, k) in zip(cunhas, pares, strict=True):
        angulo = math.radians((cunha.theta1 + cunha.theta2) / 2)
        x, y = math.cos(angulo), math.sin(angulo)
        ax.annotate(
            f"{rotulo}: {_br(100 * k / n)}%",
            (0.98 * x, 0.98 * y),
            xytext=(1.25 * x, 1.18 * y),
            ha="left" if x >= 0 else "right",
            va="center",
            fontsize=9,
            arrowprops={"arrowstyle": "-", "color": EIXO, "linewidth": 0.8},
        )
    ax.set_aspect("equal")
    ax.set_title(f"{v.nome}: {v.enunciado[:60]}")
    linhas = [[r, k, 100 * k / n] for r, k in pares]
    descricao = f"Setores com a distribuição de {v.nome} ({n} casos válidos)."
    tabela = _tabela(["Resposta", "Frequência", "%"], ["texto", "inteiro", "percentual"], linhas, nota)
    return Grafico(f"Setores de {v.nome}", descricao, tabela, fig)


def histograma(c: Conjunto, p: PedidoGrafico) -> Grafico:
    v = _uma(c, p, (ESCALAR,))
    x = _validos(c, v.nome).to_numpy()
    if len(x) == 0:
        raise HTTPException(422, f"{v.nome} não tem casos válidos para o histograma.")
    bordas = np.histogram_bin_edges(x, bins="auto")
    contagens, bordas = np.histogram(x, bins=bordas)
    fig, ax = _figura()
    ax.bar(bordas[:-1], contagens, width=np.diff(bordas), align="edge", color=AZUL, edgecolor="white", linewidth=1.5)
    ax.grid(axis="x", visible=False)
    ax.set_xlabel(v.nome)
    ax.set_ylabel("Formulários")
    _eixo(ax.xaxis)
    _eixo(ax.yaxis, contagem=True)
    ax.set_title(f"{v.nome}: {v.enunciado[:70]}")
    linhas = [
        [f"De {_br(a, 2)} a {'menos de ' if i < len(contagens) - 1 else ''}{_br(b, 2)}", int(k)]
        for i, (a, b, k) in enumerate(zip(bordas[:-1], bordas[1:], contagens, strict=True))
    ]
    nota = "A última faixa inclui o limite superior."
    descricao = f"Histograma de {v.nome} com {len(contagens)} faixas ({len(x)} casos válidos)."
    tabela = _tabela(["Faixa", "Frequência"], ["texto", "inteiro"], linhas, nota)
    return Grafico(f"Histograma de {v.nome}", descricao, tabela, fig)


def caixa(c: Conjunto, p: PedidoGrafico) -> Grafico:
    v = _uma(c, p, (ESCALAR, ORDINAL))
    rotulos, series = [], []
    if p.grupo:
        g = c.variavel(p.grupo)
        if g.papel not in (NOMINAL, ORDINAL, OPCAO):
            raise HTTPException(422, f"{g.nome} não serve para separar grupos.")
        validos = c.valores[v.nome].notna() & c.valores[g.nome].notna()
        for a in valores_da_variavel(c, g):
            parte = pd.to_numeric(c.valores[v.nome][validos & (c.valores[g.nome] == a)]).to_numpy()
            if len(parte):
                rotulos.append(g.rotulo(a))
                series.append(parte)
    else:
        rotulos, series = [v.nome], [_validos(c, v.nome).to_numpy()]
    if not series or not any(len(s) for s in series):
        raise HTTPException(422, f"{v.nome} não tem casos válidos para o diagrama de caixa.")
    fig, ax = _figura(7.5, max(2.6, 0.55 * len(series) + 1.4))
    ax.boxplot(
        series,
        orientation="horizontal",
        tick_labels=rotulos,
        widths=0.5,
        patch_artist=True,
        boxprops={"facecolor": "#cce3fd", "edgecolor": AZUL, "linewidth": 1.5},
        medianprops={"color": "#0f4a96", "linewidth": 2},
        whiskerprops={"color": AZUL, "linewidth": 1.2},
        capprops={"color": AZUL, "linewidth": 1.2},
        flierprops={"marker": "o", "markersize": 5, "markerfacecolor": AZUL, "markeredgecolor": "white", "alpha": 0.8},
    )
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel(v.nome)
    _eixo(ax.xaxis)
    ax.set_title(f"{v.nome}{' por ' + p.grupo if p.grupo else ''}")
    linhas = []
    for r, s in zip(rotulos, series, strict=True):
        q1, m, q3 = np.percentile(s, [25, 50, 75])
        linhas.append([r, len(s), float(s.min()), float(q1), float(m), float(q3), float(s.max())])
    nota = "A caixa vai do 1º ao 3º quartil; a linha é a mediana; os bigodes vão até 1,5 amplitude interquartil."
    descricao = f"Diagrama de caixa de {v.nome}{' por ' + p.grupo if p.grupo else ''}."
    tabela = _tabela(
        ["Grupo", "Casos", "Mínimo", "1º quartil", "Mediana", "3º quartil", "Máximo"],
        ["texto", "inteiro", "decimal", "decimal", "decimal", "decimal", "decimal"],
        linhas,
        nota,
    )
    return Grafico(f"Caixa de {v.nome}", descricao, tabela, fig)


def dispersao(c: Conjunto, p: PedidoGrafico) -> Grafico:
    if len(p.variaveis) != 2:
        raise HTTPException(422, "A dispersão pede duas variáveis numéricas.")
    vx, vy = (c.variavel(n) for n in p.variaveis)
    for v in (vx, vy):
        if v.papel not in (ESCALAR, ORDINAL):
            raise HTTPException(422, f"{v.nome} não serve para a dispersão.")
    dados = pd.DataFrame({"x": pd.to_numeric(c.valores[vx.nome]), "y": pd.to_numeric(c.valores[vy.nome])}).dropna()
    if dados.empty:
        raise HTTPException(422, "Não há casos com as duas variáveis respondidas.")
    fig, ax = _figura()
    ax.scatter(dados.x, dados.y, s=40, color=AZUL, alpha=0.75, edgecolors="white", linewidths=1)
    ax.set_xlabel(vx.nome)
    ax.set_ylabel(vy.nome)
    _eixo(ax.xaxis)
    _eixo(ax.yaxis)
    ax.set_title(f"{vy.nome} e {vx.nome}")
    linhas = dados.head(MAX_PONTOS_TABELA).to_numpy().tolist()
    nota = f"Mostrados os primeiros {MAX_PONTOS_TABELA} pontos." if len(dados) > MAX_PONTOS_TABELA else None
    descricao = f"Dispersão de {vy.nome} (vertical) por {vx.nome} (horizontal), {len(dados)} casos."
    return Grafico(
        f"Dispersão de {vy.nome} e {vx.nome}",
        descricao,
        _tabela([vx.nome, vy.nome], ["decimal", "decimal"], linhas, nota),
        fig,
    )


def linha(c: Conjunto, p: PedidoGrafico) -> Grafico:
    """Série temporal: formulários finalizados por dia."""
    dias = pd.to_datetime(c.meta["finalizada_em"].str[:10])
    if dias.empty:
        raise HTTPException(422, "Nenhum formulário com os filtros escolhidos.")
    contagem = dias.value_counts().sort_index()
    todos = pd.date_range(contagem.index.min(), contagem.index.max(), freq="D")
    contagem = contagem.reindex(todos, fill_value=0)
    fig, ax = _figura()
    ax.plot(
        contagem.index, contagem.to_numpy(), color=AZUL, linewidth=2, marker="o", markersize=5, markeredgecolor="white"
    )
    ax.set_ylim(bottom=0)
    ax.set_ylabel("Formulários")
    _eixo(ax.yaxis, contagem=True)
    ax.grid(axis="x", visible=False)
    from matplotlib.dates import AutoDateLocator, DateFormatter

    ax.xaxis.set_major_locator(AutoDateLocator(maxticks=10))
    ax.xaxis.set_major_formatter(DateFormatter("%d/%m"))
    ax.set_title("Formulários por dia")
    linhas = [[d.strftime("%d/%m/%Y"), int(k)] for d, k in contagem.items()]
    descricao = f"Linha com os formulários finalizados por dia, de {linhas[0][0]} a {linhas[-1][0]}."
    return Grafico("Formulários por dia", descricao, _tabela(["Dia", "Formulários"], ["texto", "inteiro"], linhas), fig)


def _rampa(claro: str, escuro: str, passos: int) -> list[str]:
    """Passos de claro a escuro, interpolados em OKLab (luminosidade crescente)."""
    if passos == 1:
        return [escuro]
    a, b = _oklab(claro), _oklab(escuro)
    return [_hex([a[i] + (b[i] - a[i]) * t / (passos - 1) for i in range(3)]) for t in range(passos)]


def _cores_likert(k: int) -> list[str]:
    """k pontos: vermelhos (discordância) à esquerda, cinza no meio se k for ímpar, azuis à direita."""
    braco = k // 2
    vermelhos = _rampa(VERMELHOS[0], VERMELHOS[2], braco) if braco > 1 else [VERMELHOS[1]] * braco
    azuis = _rampa(AZUIS[0], AZUIS[2], braco) if braco > 1 else [AZUIS[1]] * braco
    return list(reversed(vermelhos)) + ([NEUTRO] if k % 2 else []) + azuis


def likert(c: Conjunto, p: PedidoGrafico) -> Grafico:
    """Barras empilhadas centradas no ponto neutro, uma por item da escala."""
    from matplotlib.patches import Rectangle

    if not 1 <= len(p.variaveis) <= 20:
        raise HTTPException(422, "Escolha de 1 a 20 itens da escala.")
    itens = [c.variavel(n) for n in p.variaveis]
    for v in itens:
        if v.tipo != "escala":
            raise HTTPException(422, f"{v.nome} não é uma escala.")
    pontos = sorted({x for v in itens for x in valores_da_variavel(c, v)})
    if len(pontos) < 2:
        raise HTTPException(422, "A escala precisa de ao menos dois pontos com respostas.")
    cores = _cores_likert(len(pontos))
    rotulos_pontos = [itens[0].rotulo(x) for x in pontos]
    fig, ax = _figura(7.5, max(2.4, 0.55 * len(itens) + 1.6))
    linhas = []
    meio = (len(pontos) - 1) / 2
    for i, v in enumerate(itens):
        x = _validos(c, v.nome)
        n = len(x)
        percentuais = [100 * (x == a).sum() / n if n else 0 for a in pontos]
        # Começa à esquerda do zero com o total do lado da discordância e metade do ponto neutro.
        esquerda = -sum(percentuais[j] for j in range(len(pontos)) if j < meio) - (
            percentuais[int(meio)] / 2 if len(pontos) % 2 else 0
        )
        y = len(itens) - 1 - i
        for pc, cor in zip(percentuais, cores, strict=True):
            ax.barh(y, pc, left=esquerda, color=cor, height=0.62, edgecolor="white", linewidth=1.5)
            if pc >= 8:
                tinta = "white" if cor in (VERMELHOS[1], VERMELHOS[2], AZUIS[1], AZUIS[2]) or _escura(cor) else TEXTO
                ax.text(esquerda + pc / 2, y, f"{pc:.0f}%", ha="center", va="center", fontsize=8, color=tinta)
            esquerda += pc
        linhas.append([v.nome, n] + percentuais)
    ax.axvline(0, color=EIXO, linewidth=1)
    ax.set_yticks(range(len(itens))[::-1], [v.nome for v in itens])
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("% de quem respondeu (à esquerda do zero, os pontos abaixo do neutro)")
    limite = max(100, ax.get_xlim()[1])
    ax.set_xlim(-limite, limite)
    ax.xaxis.set_major_formatter(lambda valor, _: f"{abs(valor):.0f}%")
    ax.legend(
        handles=[Rectangle((0, 0), 1, 1, color=cor) for cor in cores],
        labels=rotulos_pontos,
        loc="lower center",
        bbox_to_anchor=(0.5, 1.02),
        ncol=min(len(pontos), 6),
        fontsize=8,
    )
    ax.set_title("Itens da escala", pad=34 if len(pontos) <= 6 else 48)
    descricao = f"Barras empilhadas divergentes de {len(itens)} itens de escala com {len(pontos)} pontos."
    tabela = _tabela(
        ["Item", "Casos"] + rotulos_pontos,
        ["texto", "inteiro"] + ["percentual"] * len(pontos),
        linhas,
    )
    return Grafico("Escala (barras empilhadas)", descricao, tabela, fig)


def _escura(cor: str) -> bool:
    return _oklab(cor)[0] < 0.62


# Conversão sRGB <-> OKLab (OTTOSSON, 2020).
def _lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _gam(c: float) -> float:
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def _oklab(cor: str) -> list[float]:
    r, g, b = (_lin(int(cor[i : i + 2], 16) / 255) for i in (1, 3, 5))
    lc = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    mc = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    sc = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return [
        0.2104542553 * lc + 0.793617785 * mc - 0.0040720468 * sc,
        1.9779984951 * lc - 2.428592205 * mc + 0.4505937099 * sc,
        0.0259040371 * lc + 0.7827717662 * mc - 0.808675766 * sc,
    ]


def _hex(lab: list[float]) -> str:
    l_, a, b = lab
    lc = (l_ + 0.3963377774 * a + 0.2158037573 * b) ** 3
    mc = (l_ - 0.1055613458 * a - 0.0638541728 * b) ** 3
    sc = (l_ - 0.0894841775 * a - 1.291485548 * b) ** 3
    rgb = [
        4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
        -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
        -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
    ]
    return "#" + "".join(f"{round(min(1, max(0, _gam(x))) * 255):02x}" for x in rgb)


GRAFICOS = {
    "barras": barras,
    "setores": setores,
    "histograma": histograma,
    "caixa": caixa,
    "dispersao": dispersao,
    "linha": linha,
    "likert": likert,
}


def gerar(c: Conjunto, p: PedidoGrafico) -> Grafico:
    if p.tipo not in GRAFICOS:
        raise HTTPException(422, "Tipo de gráfico desconhecido.")
    _mpl()
    with TRAVA:
        return GRAFICOS[p.tipo](c, p)
