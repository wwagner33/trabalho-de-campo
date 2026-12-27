"""Questionário imprimível em A4 (plano, seção 6.2.5): documenta o instrumento e serve de contingência em papel."""

from pathlib import Path

from fpdf import FPDF
from fpdf.enums import XPos, YPos

from app.dominio import condicao, formulario

RECURSOS = Path(__file__).resolve().parent.parent / "recursos"
TERRA = (135, 47, 18)
TEXTO = (98, 33, 11)
CINZA = (110, 90, 80)
OPERADORES = {
    "=": "for",
    "!=": "não for",
    ">": "for maior que",
    ">=": "for maior ou igual a",
    "<": "for menor que",
    "<=": "for menor ou igual a",
    "contem": "incluir",
}
AREA = {
    "imagem": "Foto: registrar no aplicativo de coleta.",
    "audio": "Áudio: registrar no aplicativo de coleta.",
    "video": "Vídeo: registrar no aplicativo de coleta.",
}


class _Questionario(FPDF):
    def __init__(self, titulo: str, rotulo_versao: str):
        super().__init__(format="A4")
        self.titulo_doc, self.rotulo_versao = titulo, rotulo_versao
        for estilo, arquivo in (("", "Regular"), ("B", "Bold"), ("I", "Italic")):
            self.add_font("Montserrat", estilo, str(RECURSOS / f"Montserrat-{arquivo}.ttf"))
        self.set_margins(18, 16, 18)
        self.set_auto_page_break(True, margin=18)
        self.set_title(titulo)
        self.set_creator("Plataforma Trabalho de Campo")

    def header(self):
        self.image(str(RECURSOS / "marca-ccterra.png"), x=18, y=9, h=10)
        self.set_xy(31, 9)
        self.set_font("Montserrat", "B", 9)
        self.set_text_color(*TERRA)
        self.cell(110, 5, "Projeto Cientista Chefe Terra · Trabalho de Campo")
        self.set_font("Montserrat", "", 8)
        self.cell(0, 5, self.rotulo_versao, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.set_x(31)
        self.set_text_color(*CINZA)
        self.cell(0, 5, self.titulo_doc[:90])
        self.set_draw_color(252, 182, 3)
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

    def caixa(self, x: float, y: float, lado: float = 4):
        self.set_draw_color(*TEXTO)
        self.rect(x, y, lado, lado)

    def linhas_de_resposta(self, quantidade: int, recuo: float = 6):
        self.set_draw_color(*CINZA)
        for _ in range(quantidade):
            self.ln(7)
            self.line(self.l_margin + recuo, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(3)


def _descrever(no: dict, numeros: dict, rotulos: dict, dentro: str | None = None) -> str:
    if "e" in no or "ou" in no:
        tipo = "e" if "e" in no else "ou"
        texto = f" {tipo} ".join(_descrever(i, numeros, rotulos, tipo) for i in no[tipo])
        return f"({texto})" if tipo == "ou" and dentro == "e" else texto
    ref = f"a questão {numeros[no['var']]} ({no['var']})" if no["var"] in numeros else no["var"]
    if no["op"] == "respondida":
        return f"{ref} tiver sido respondida"
    valor = no["valor"]
    rotulo = rotulos.get(no["var"], {}).get(valor)
    escrito = f"«{rotulo}»" if rotulo else (f"«{valor}»" if isinstance(valor, str) else condicao.formatar_numero(valor))
    return f"{ref} {OPERADORES[no['op']]} {escrito}"


def _saltos(f: dict, numeros: dict) -> dict:
    """(variável, valor da opção) -> "vá para a questão N", quando a opção pula a pergunta seguinte.

    Só entram condições que dependem apenas da própria pergunta; as demais deixam a pergunta seguinte em aberto.
    """
    lista = [p for _, _, p in formulario.perguntas(f) if p["tipo"] != "nota" and p["variavel"] in numeros]
    saltos = {}
    for i, p in enumerate(lista):
        if p["tipo"] != "escolha_unica":
            continue
        for o in p["opcoes"]:
            destino = None
            for seguinte in lista[i + 1 :]:
                se = seguinte["se"]
                if se is None or {n["var"] for n in condicao.folhas(se)} != {p["variavel"]}:
                    destino = seguinte
                    break
                if condicao.avaliar(se, {p["variavel"]: o["valor"]}):
                    destino = seguinte
                    break
            if destino is None:
                saltos[(p["variavel"], o["valor"])] = "vá para o fim do questionário"
            elif lista[i + 1] is not destino:
                saltos[(p["variavel"], o["valor"])] = f"vá para a questão {numeros[destino['variavel']]}"
    return saltos


def _altura_estimada(p: dict) -> float:
    base = 14 + 5 * (len(p["enunciado"]) // 80)
    if p["opcoes"]:
        return base + 6.5 * len(p["opcoes"])
    return base + {"texto_longo": 30, "escala": 18}.get(p["tipo"], 10)


def gerar(f: dict, versao: int | None) -> bytes:
    pdf = _Questionario(f["titulo"] or "Formulário", f"Versão {versao}" if versao else "Rascunho (não publicado)")
    pdf.add_page()
    pdf.texto(16, f["titulo"] or "Formulário sem título", "B", TERRA, 8)
    if f["descricao"]:
        pdf.texto(10, f["descricao"])
    pdf.ln(2)
    # Identificação do formulário em papel.
    pdf.set_font("Montserrat", "", 9)
    pdf.set_text_color(*TEXTO)
    largura = (pdf.w - pdf.l_margin - pdf.r_margin) / 2
    for par in (("Município", "Localidade"), ("Entrevistador(a)", "Data e hora")):
        y = pdf.get_y()
        for i, rotulo in enumerate(par):
            x = pdf.l_margin + i * largura
            pdf.set_xy(x, y)
            pdf.cell(largura, 6, f"{rotulo}:")
            pdf.set_draw_color(*CINZA)
            pdf.line(x + 30, y + 5.5, x + largura - 4, y + 5.5)
        pdf.set_y(y + 9)
    pdf.ln(2)
    pdf.texto(8.5, "Marque com X. Perguntas com * são obrigatórias. Siga as indicações de salto.", "I", CINZA)

    numeros, rotulos, n = {}, {}, 0
    for _, _, p in formulario.perguntas(f):
        if p["tipo"] != "nota" and p["variavel"]:
            n += 1
            numeros[p["variavel"]] = n
            rotulos[p["variavel"]] = {o["valor"]: o["rotulo"] for o in p["opcoes"]}
    saltos = _saltos(f, numeros)

    for secao in f["secoes"]:
        if secao["titulo"]:
            if pdf.will_page_break(24):
                pdf.add_page()
            pdf.ln(4)
            pdf.set_fill_color(255, 248, 241)
            pdf.set_font("Montserrat", "B", 12)
            pdf.set_text_color(*TERRA)
            pdf.cell(0, 8, secao["titulo"], fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.ln(1)
        for p in secao["perguntas"]:
            if pdf.will_page_break(_altura_estimada(p)):
                pdf.add_page()
            pdf.ln(3)
            if p["tipo"] == "nota":
                pdf.set_fill_color(255, 248, 241)
                pdf.set_font("Montserrat", "I", 9.5)
                pdf.set_text_color(*TEXTO)
                pdf.multi_cell(0, 5.5, f"Orientação: {p['enunciado']}", fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
                if p["se"]:
                    pdf.texto(8.5, f"(Somente se {_descrever(p['se'], numeros, rotulos)}.)", "I", CINZA)
                continue
            marca = " *" if p["obrigatoria"] else ""
            pdf.texto(10.5, f"{numeros.get(p['variavel'], '?')}. {p['enunciado']}{marca}", "B", altura=5.5)
            detalhes = [p["variavel"]]
            if p["sensivel"]:
                detalhes.append("dado pessoal")
            pdf.texto(7.5, " · ".join(detalhes), cor=CINZA, altura=4, recuo=6)
            if p["se"]:
                pdf.texto(8.5, f"Responda somente se {_descrever(p['se'], numeros, rotulos)}.", "I", TERRA, recuo=6)
            if p["ajuda"]:
                pdf.texto(8.5, p["ajuda"], "I", CINZA, 4.5, recuo=6)
            _area(pdf, p, saltos)
    return bytes(pdf.output())


def _area(pdf: _Questionario, p: dict, saltos: dict) -> None:
    tipo, x0 = p["tipo"], pdf.l_margin + 6
    pdf.set_font("Montserrat", "", 9.5)
    pdf.set_text_color(*TEXTO)
    if p["opcoes"]:
        dica = "Marque todas as que se aplicam." if tipo == "multipla_escolha" else "Marque uma opção."
        pdf.texto(8, dica, "I", CINZA, 4.5, recuo=6)
        for o in p["opcoes"]:
            y = pdf.get_y() + 1
            pdf.caixa(x0, y + 0.5)
            pdf.set_xy(x0 + 6, y)
            pdf.set_font("Montserrat", "", 9.5)
            texto = f"{o['rotulo']}  ({condicao.formatar_numero(o['valor'])})"
            if salto := saltos.get((p["variavel"], o["valor"])):
                texto += f"  → {salto}"
            pdf.multi_cell(0, 5, texto, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.ln(1)
    elif tipo == "escala":
        pontos = list(range(int(p["min"] or 1), int(p["max"] or 5) + 1))
        y = pdf.get_y() + 2
        for i, ponto in enumerate(pontos):
            x = x0 + i * 12
            pdf.caixa(x, y, 5)
            pdf.set_xy(x - 1, y + 5.5)
            pdf.set_font("Montserrat", "", 8)
            pdf.cell(7, 4, str(ponto), align="C")
        pdf.set_y(y + 10)
        extremos = " · ".join(
            t
            for t in (
                p["rotulo_min"] and f"{pontos[0]} = {p['rotulo_min']}",
                p["rotulo_max"] and f"{pontos[-1]} = {p['rotulo_max']}",
            )
            if t
        )
        if extremos:
            pdf.texto(8, extremos, "I", CINZA, 4.5, recuo=6)
    elif tipo in ("inteiro", "decimal"):
        limites = []
        if p["min"] is not None:
            limites.append(f"mínimo {condicao.formatar_numero(p['min'])}")
        if p["max"] is not None:
            limites.append(f"máximo {condicao.formatar_numero(p['max'])}")
        pdf.set_x(x0)
        pdf.cell(
            0,
            9,
            "Resposta: ____________" + (f"   ({', '.join(limites)})" if limites else ""),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
    elif tipo == "data":
        pdf.set_x(x0)
        pdf.cell(0, 9, "Data: ____ / ____ / ________", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    elif tipo == "hora":
        pdf.set_x(x0)
        pdf.cell(0, 9, "Hora: ____ : ____", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    elif tipo in AREA:
        pdf.texto(9, AREA[tipo], "I", CINZA, recuo=6)
    else:
        pdf.linhas_de_resposta(4 if tipo == "texto_longo" else 1)
