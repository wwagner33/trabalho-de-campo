"""Documento A4 com a identidade visual do CCTERRA (seção 7), comum ao questionário e ao relatório de análise.

Padrão Método-modelo (GAMMA et al., 1994): o fpdf2 chama `header` e `footer` a cada página; esta classe os define uma
só vez (marca, nome do projeto, rótulo à direita, filete amarelo, numeração) e as subclasses só escrevem o conteúdo.
"""

from pathlib import Path

from fpdf import FPDF
from fpdf.enums import XPos, YPos

RECURSOS = Path(__file__).resolve().parent.parent / "recursos"
TERRA = (135, 47, 18)
TEXTO = (98, 33, 11)
CINZA = (110, 90, 80)
AMARELO = (252, 182, 3)


class DocumentoPdf(FPDF):
    def __init__(self, titulo: str, rotulo: str):
        super().__init__(format="A4")
        self.titulo_doc, self.rotulo = titulo, rotulo
        for estilo, arquivo in (("", "Regular"), ("B", "Bold"), ("I", "Italic")):
            self.add_font("Montserrat", estilo, str(RECURSOS / f"Montserrat-{arquivo}.ttf"))
        self.set_margins(18, 16, 18)
        self.set_auto_page_break(True, margin=18)
        self.set_title(titulo)
        self.set_creator("Plataforma Trabalho de Campo")

    @property
    def largura_util(self) -> float:
        return self.w - self.l_margin - self.r_margin

    def header(self):
        self.image(str(RECURSOS / "marca-ccterra.png"), x=18, y=9, h=10)
        self.set_xy(31, 9)
        self.set_font("Montserrat", "B", 9)
        self.set_text_color(*TERRA)
        self.cell(110, 5, "Projeto Cientista Chefe Terra · Trabalho de Campo")
        self.set_font("Montserrat", "", 8)
        self.cell(0, 5, self.rotulo, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.set_x(31)
        self.set_text_color(*CINZA)
        self.cell(0, 5, self.titulo_doc[:90])
        self.set_draw_color(*AMARELO)
        self.set_line_width(0.8)
        self.line(18, 21, self.w - 18, 21)
        self.set_line_width(0.2)
        self.set_y(25)

    def footer(self):
        self.set_y(-12)
        self.set_font("Montserrat", "", 8)
        self.set_text_color(*CINZA)
        self.cell(0, 5, f"Página {self.page_no()} de {{nb}}", align="C")

    def texto(self, tamanho: float, conteudo: str, estilo: str = "", cor=TEXTO, altura: float = 5.5, recuo: float = 0):
        self.set_font("Montserrat", estilo, tamanho)
        self.set_text_color(*cor)
        self.set_x(self.l_margin + recuo)
        self.multi_cell(0, altura, conteudo, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
