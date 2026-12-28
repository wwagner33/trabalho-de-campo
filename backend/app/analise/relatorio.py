"""Relatório em PDF da sessão de análise (plano, seção 6.5.5).

A tela envia a lista do que o pesquisador marcou ("Incluir no relatório"): pedidos de análise e de gráfico, com os
filtros da sessão. O servidor refaz cada item sobre o conjunto pseudonimizado e monta o documento, de modo que o
relatório nunca traz um número que o servidor não tenha calculado (D52: relatório sem estado guardado).

Usa o documento-base com a identidade visual (app/dominio/pdf_base.py, padrão Método-modelo). As letras gregas dos
tamanhos de efeito (η², ε², α) vêm da DejaVu Sans, que acompanha o Matplotlib, como fonte de reserva.
"""

import io
import math
import os
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from fpdf.enums import XPos, YPos
from fpdf.fonts import FontFace

from app.analise.graficos import Grafico
from app.dominio.pdf_base import CINZA, TERRA, TEXTO, DocumentoPdf

MAX_LINHAS = 60
FUNDO_CABECALHO = (253, 240, 226)
VERMELHO_AVISO = (137, 35, 31)


@dataclass
class Item:
    """Resultado de análise (de tecnicas.Tecnica.executar) ou gráfico, com os filtros em que foi feito."""

    filtros: list[str]
    formularios: int
    analise: dict | None = None
    grafico: Grafico | None = None


def _fixo(valor: float, casas: int) -> str:
    """Como Number.prototype.toFixed: arredonda o valor binário exato, com empate para longe do zero."""
    return str(Decimal(valor).quantize(Decimal(1).scaleb(-casas), rounding=ROUND_HALF_UP)).replace(".", ",")


def formatar(valor, formato: str) -> str:
    """Números como na tela (casos em compartilhado/casos-numeros.json): vírgula decimal, valor-p abaixo de 0,001
    escrito "< 0,001", percentuais com uma casa."""
    if valor is None or (isinstance(valor, float) and not math.isfinite(valor)):
        return "—"
    if formato == "texto" or isinstance(valor, str):
        return str(valor)
    if formato == "inteiro":
        return _fixo(valor, 0)
    if formato == "percentual":
        return _fixo(valor, 1) + "%"
    if formato == "p":
        return "< 0,001" if valor < 0.001 else _fixo(valor, 3)
    if float(valor).is_integer() and abs(valor) < 1e16:
        return str(int(valor))
    if abs(valor) < 1e16:
        return _fixo(valor, 4)
    return f"{valor:.5e}".replace(".", ",")


def _texto_do_teste(t: dict) -> str:
    gl = t["gl"]
    if isinstance(gl, list | tuple):
        gl_texto = f"({', '.join(formatar(g, 'decimal') for g in gl)})"
    elif gl is not None:
        gl_texto = f"({formatar(gl, 'decimal')})"
    else:
        gl_texto = ""
    partes = [f"{t['nome']}: {t['simbolo']}{gl_texto} = {formatar(t['estatistica'], 'decimal')}"]
    if t["p"] is not None:
        p = formatar(t["p"], "p")
        partes.append(f"p {p}" if p.startswith("<") else f"p = {p}")
    if t.get("efeito"):
        partes.append(f"{t['efeito']['nome']} = {formatar(t['efeito']['valor'], 'decimal')}")
    return "; ".join(partes)


class _Relatorio(DocumentoPdf):
    def __init__(self, titulo: str, rotulo: str):
        super().__init__(titulo, rotulo)
        import matplotlib

        self.add_font("DejaVu", "", os.path.join(matplotlib.get_data_path(), "fonts", "ttf", "DejaVuSans.ttf"))
        self.set_fallback_fonts(["DejaVu"])

    def subtitulo(self, conteudo: str, espaco: float = 45):
        """Título do item; se o que vem logo abaixo (espaco, em mm) não couber, o item começa na página seguinte."""
        if self.get_y() + espaco > self.page_break_trigger:
            self.add_page()
        self.ln(2)
        self.texto(12, conteudo, "B", TERRA, 6.5)

    def tabela(self, t: dict):
        if t.get("titulo"):
            self.texto(9, t["titulo"], "B", TEXTO, 5)
        linhas = t["linhas"]
        nota = t.get("nota")
        if len(linhas) > MAX_LINHAS:
            cortadas = len(linhas) - MAX_LINHAS
            linhas = linhas[:MAX_LINHAS]
            nota = (nota + " " if nota else "") + f"Mais {cortadas} linhas na tela e na exportação."
        colunas = len(t["colunas"])
        tamanho = 8 if colunas <= 6 else 7 if colunas <= 9 else 6
        self.set_font("Montserrat", "", tamanho)
        self.set_text_color(*TEXTO)
        self.set_draw_color(*CINZA)
        alinhamento = ["LEFT" if f == "texto" else "RIGHT" for f in t["formatos"]]
        primeira = min(0.4, 1.6 / colunas) if colunas > 1 else 1
        larguras = [primeira] + [(1 - primeira) / (colunas - 1)] * (colunas - 1) if colunas > 1 else [1]
        with self.table(
            col_widths=[w * 100 for w in larguras],
            text_align=alinhamento,
            line_height=tamanho * 0.55,
            headings_style=FontFace(emphasis="BOLD", color=TEXTO, fill_color=FUNDO_CABECALHO),
            borders_layout="HORIZONTAL_LINES",
            width=self.largura_util,
        ) as tabela:
            cabecalho = tabela.row()
            for nome in t["colunas"]:
                cabecalho.cell(str(nome))
            for linha in linhas:
                r = tabela.row()
                for valor, formato in zip(linha, t["formatos"], strict=True):
                    r.cell(formatar(valor, formato))
        if nota:
            self.texto(8, nota, "I", CINZA, 4.5)
        self.ln(2)

    def recorte(self, item: Item):
        filtros = "; ".join(item.filtros) if item.filtros else "nenhum"
        self.texto(8, f"Formulários com os filtros: {item.formularios}. Filtros: {filtros}.", "I", CINZA, 4.5)

    def resultado(self, item: Item):
        r = item.analise
        self.subtitulo(r["titulo"])
        self.recorte(item)
        self.texto(9, f"Método: {r['metodo']}", "", TEXTO, 5)
        ausentes = ", ".join(
            f"{a['nome']}: {a['nsa']} não se aplica e {a['sr']} sem resposta"
            for a in r["ausentes"]
            if a["nsa"] or a["sr"]
        )
        self.texto(
            9, f"Casos válidos: {r['n']}." + (f" Fora da análise: {ausentes}." if ausentes else ""), "", TEXTO, 5
        )
        self.ln(1)
        if r["estatisticas"]:
            self.tabela(
                {
                    "titulo": None,
                    "colunas": ["Medida", "Valor"],
                    "formatos": ["texto", "texto"],
                    "linhas": [[e["nome"], formatar(e["valor"], e["formato"])] for e in r["estatisticas"]],
                }
            )
        for t in r["tabelas"]:
            self.tabela(t)
        if r["teste"]:
            self.texto(9, _texto_do_teste(r["teste"]), "B", TEXTO, 5)
        for aviso in r["avisos"]:
            self.texto(9, f"Atenção: {aviso}", "", VERMELHO_AVISO, 5)
        self.ln(3)

    def grafico(self, item: Item):
        g = item.grafico
        polegadas_x, polegadas_y = g.figura.get_size_inches()
        largura = self.largura_util
        altura = largura * polegadas_y / polegadas_x
        self.subtitulo(g.titulo, espaco=altura + 16)  # título, filtros e figura na mesma página
        self.recorte(item)
        png = g.png()
        self.image(io.BytesIO(png), x=self.l_margin, w=largura, alt_text=g.descricao)
        self.ln(2)
        self.tabela(g.tabela)
        self.ln(3)


def gerar(pesquisa: dict, versoes: list[int], itens: list[Item], por: str, gerado_em: str) -> bytes:
    pdf = _Relatorio(f"Relatório de análise — {pesquisa['nome']}", f"Gerado em {gerado_em}")
    pdf.set_author(por)
    pdf.set_lang("pt-BR")
    pdf.add_page()
    pdf.texto(16, "Relatório de análise", "B", TERRA, 8)
    pdf.texto(12, pesquisa["nome"], "B", TEXTO, 6.5)
    if pesquisa.get("descricao"):
        pdf.texto(10, pesquisa["descricao"])
    pdf.ln(2)
    linhas = [
        f"Gerado em {gerado_em} por {por}.",
        f"Versões do formulário: {', '.join(map(str, versoes))}; de cada formulário, vale a revisão mais recente.",
        "Dados pseudonimizados: variáveis sensíveis com código, removidas ou generalizadas, conforme o formulário.",
        'Ausentes: "Não se aplica" (pergunta não exibida ou inexistente na versão respondida) e "Sem resposta" '
        "ficam fora de cada análise; a quantidade aparece junto ao resultado.",
    ]
    for linha in linhas:
        pdf.texto(9, linha, "", TEXTO, 5)
    pdf.texto(
        8,
        'Cada análise pode ser refeita com o script da tela ("Ver script") sobre o CSV exportado com esses filtros.',
        "I",
        CINZA,
        4.5,
    )
    pdf.ln(3)
    for item in itens:
        if item.analise is not None:
            pdf.resultado(item)
        elif item.grafico is not None:
            pdf.grafico(item)
    pdf.set_font("Montserrat", "", 8)
    pdf.set_text_color(*CINZA)
    pdf.cell(0, 5, "Fim do relatório.", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    return bytes(pdf.output())
