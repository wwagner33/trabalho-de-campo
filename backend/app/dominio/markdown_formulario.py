"""Formato Markdown do formulário (plano, seção 6.2.4): importação com problemas por linha e exportação canônica.

A exportação seguida de importação devolve exatamente o mesmo formulário (teste de ida e volta).
"""

import re

from app.dominio import condicao, formulario
from app.dominio.condicao import ErroCondicao

TITULO = re.compile(r"^(#{1,6})(?:[ \t]+(.*?))?[ \t]*$")
OPCAO = re.compile(r"^[-*+][ \t]+(?:\([ \t]*(-?\d+)?[ \t]*\)|\[[ \t]*(-?\d+|[xX])?[ \t]*\])(?:[ \t]+(.*))?$")
ITEM_DE_LISTA = re.compile(r"^[-*+][ \t]")
PREFIXO = re.compile(r"^([a-z][a-z0-9_]*)\.(?:[ \t]+(.*))?$")
CHAVE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
VALOR_SIMPLES = re.compile(r"[^\s\"{}]+")
SEM_ASPAS = re.compile(r"[A-Za-z0-9_.\-]+")
NUMERO = re.compile(r"-?\d+(\.\d+)?")
ESCAPAVEIS = "\\`*_{}[]()#+-.!"
GUARDA_DE_LINHA = "#-*+\\"
ATRIBUTOS = ("tipo", "obrigatoria", "min", "max", "padrao", "rotulo_min", "rotulo_max", "mensuracao", "sensivel", "se")


# ------------------------------------------------------------------------------------------- escapes


def _desescapar(texto: str) -> str:
    return re.sub(r"\\([" + re.escape(ESCAPAVEIS) + "])", r"\1", texto)


def _escapar_enunciado(texto: str, sem_variavel: bool) -> str:
    texto = texto.replace("\\", "\\\\").replace("{", "\\{")
    if texto.endswith("*"):
        texto = texto[:-1] + "\\*"
    if sem_variavel and PREFIXO.match(texto):
        texto = "\\" + texto  # para não ser lido como "variável. enunciado"
    return texto


def _aspas(valor: str) -> str:
    """Valor de atributo entre aspas. Só \\" e \\\\ são escapes; os demais \\ ficam como estão (ex.: \\d{11})."""
    saida = []
    for i, c in enumerate(valor):
        if c == '"':
            saida.append('\\"')
        elif c == "\\":
            seguinte = valor[i + 1 : i + 2]
            saida.append("\\\\" if seguinte in ('"', "\\", "") else "\\")
        else:
            saida.append(c)
    return '"' + "".join(saida) + '"'


def _ler_aspas(texto: str, inicio: int) -> tuple[str, int] | None:
    """Lê um valor entre aspas a partir de texto[inicio] == '"'. Devolve (valor, posição depois das aspas)."""
    i, partes = inicio + 1, []
    while i < len(texto):
        c = texto[i]
        if c == "\\" and texto[i + 1 : i + 2] in ('"', "\\"):
            partes.append(texto[i + 1])
            i += 2
        elif c == '"':
            return "".join(partes), i + 1
        else:
            partes.append(c)
            i += 1
    return None


def _yaml(valor: str) -> str:
    return '"' + valor.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


def _ler_yaml(valor: str) -> str:
    valor = valor.strip()
    if len(valor) >= 2 and valor[0] == valor[-1] == '"':
        return re.sub(r'\\([\\"n])', lambda m: "\n" if m.group(1) == "n" else m.group(1), valor[1:-1])
    if len(valor) >= 2 and valor[0] == valor[-1] == "'":
        return valor[1:-1].replace("''", "'")
    return valor


# ------------------------------------------------------------------------------------------- exportação


def _valor_atributo(valor) -> str:
    if isinstance(valor, str):
        return valor if SEM_ASPAS.fullmatch(valor) and not NUMERO.fullmatch(valor) else _aspas(valor)
    return condicao.formatar_numero(valor)


def _atributos(p: dict) -> list[str]:
    saida = [f"tipo={_valor_atributo(p['tipo'])}"]
    if p["obrigatoria"]:
        saida.append("obrigatoria")
    for chave in ("min", "max"):
        if p[chave] is not None:
            saida.append(f"{chave}={_valor_atributo(p[chave])}")
    for chave in ("padrao", "rotulo_min", "rotulo_max"):
        if p[chave] is not None:
            saida.append(f"{chave}={_aspas(p[chave])}")
    for chave in ("mensuracao", "sensivel"):
        if p[chave] is not None:
            saida.append(f"{chave}={_valor_atributo(p[chave])}")
    if p["se"] is not None:
        saida.append(f"se={_aspas(condicao.formatar(p['se']))}")
    return saida


def exportar(f: dict, versao: int | None = None) -> str:
    """Forma canônica, com todos os atributos explícitos."""
    linhas = ["---", f"titulo: {_yaml(f['titulo'])}"]
    if f["descricao"]:
        linhas.append(f"descricao: {_yaml(f['descricao'])}")
    if versao is not None:
        linhas.append(f"versao: {versao}")
    linhas += ["---", ""]
    for i, secao in enumerate(f["secoes"]):
        if i > 0 or secao["titulo"] or not secao["perguntas"]:
            linhas += [f"# {secao['titulo'].replace(chr(92), chr(92) * 2)}".rstrip(), ""]
        for p in secao["perguntas"]:
            enunciado = _escapar_enunciado(p["enunciado"], not p["variavel"])
            cabecalho = f"{p['variavel']}. {enunciado}" if p["variavel"] else enunciado
            linhas += [f"## {cabecalho} {{{' '.join(_atributos(p))}}}".replace("##  {", "## {"), ""]
            if p["ajuda"]:
                for linha in p["ajuda"].split("\n"):
                    linhas.append("\\" + linha if linha[:1] and linha[0] in GUARDA_DE_LINHA else linha)
                linhas.append("")
            if p["opcoes"]:
                abre, fecha = ("[", "]") if p["tipo"] == "multipla_escolha" else ("(", ")")
                for o in p["opcoes"]:
                    valor = o["valor"] if isinstance(o["valor"], int | float) else ""
                    numero = condicao.formatar_numero(valor) if valor != "" else ""
                    linhas.append(f"- {abre}{numero}{fecha} {o['rotulo']}".rstrip())
                linhas.append("")
    return "\n".join(linhas).rstrip("\n") + "\n"


# ------------------------------------------------------------------------------------------- importação


class _Leitura:
    def __init__(self):
        self.problemas: list[dict] = []
        self.secoes: list[dict] = []
        self.linhas_perguntas: dict[tuple[int, int], int] = {}
        self.atual: dict | None = None

    def problema(self, linha: int, gravidade: str, codigo: str, mensagem: str) -> None:
        self.problemas.append({"linha": linha, "gravidade": gravidade, "codigo": codigo, "mensagem": mensagem})


def _separar_atributos(conteudo: str, linha: int, leitura: _Leitura) -> tuple[str, list[tuple[str, str | None]]]:
    candidatos = [j for j, c in enumerate(conteudo) if c == "{" and (j == 0 or conteudo[j - 1] in " \t")]
    for j in candidatos:
        atributos = _ler_atributos(conteudo, j + 1)
        if atributos is not None:
            return conteudo[:j].rstrip(), atributos
    if candidatos and conteudo.rstrip().endswith("}"):
        leitura.problema(linha, "erro", "md_atributos", "Atributos mal escritos. Exemplo: {tipo=inteiro min=0}.")
    elif candidatos and "}" not in conteudo[candidatos[-1] :]:
        leitura.problema(linha, "aviso", "md_atributos", "A chave { não foi fechada: o texto ficou no enunciado.")
    return conteudo, []


def _ler_atributos(texto: str, i: int) -> list[tuple[str, str | None]] | None:
    atributos = []
    while True:
        while i < len(texto) and texto[i] in " \t":
            i += 1
        if i < len(texto) and texto[i] == "}":
            return atributos if not texto[i + 1 :].strip() else None
        m = CHAVE.match(texto, i)
        if not m:
            return None
        chave, i, valor = m.group(), m.end(), None
        if texto[i : i + 1] == "=":
            i += 1
            if texto[i : i + 1] == '"':
                lido = _ler_aspas(texto, i)
                if lido is None:
                    return None
                valor, i = lido
            else:
                m = VALOR_SIMPLES.match(texto, i)
                if not m:
                    return None
                valor, i = m.group(), m.end()
        if i < len(texto) and texto[i] not in " \t}":
            return None
        atributos.append((chave, valor))


def _numero(valor: str | None):
    if valor is None or not NUMERO.fullmatch(valor):
        return None
    return condicao.analisar(f"x = {valor}")["valor"]


def _ler_pergunta(conteudo: str, linha: int, leitura: _Leitura) -> dict:
    texto, atributos = _separar_atributos(conteudo, linha, leitura)
    p: dict = {"linha": linha, "variavel": "", "obrigatoria": False, "opcoes": [], "marcas": set(), "ajuda": []}
    m = PREFIXO.match(texto)
    if m:
        p["variavel"], texto = m.group(1), m.group(2) or ""
    elif texto[:1] == "\\" and texto[1:2].isalpha():
        texto = texto[1:]
    barras = len(texto[:-1]) - len(texto[:-1].rstrip("\\")) if texto.endswith("*") else 0
    if texto.endswith("*") and barras % 2 == 0:
        p["obrigatoria"], texto = True, texto[:-1].rstrip()
    p["enunciado"] = _desescapar(texto)

    for chave, valor in atributos:
        if chave == "tipo":
            p["tipo"] = valor or ""
        elif chave == "obrigatoria":
            if valor is None or valor.lower() in ("sim", "true", "1"):
                p["obrigatoria"] = True
            elif valor.lower() in ("nao", "não", "false", "0"):
                p["obrigatoria"] = False
            else:
                leitura.problema(linha, "erro", "md_valor", f"Valor inválido para obrigatoria: {valor}.")
        elif chave in ("min", "max"):
            numero = _numero(valor)
            if numero is None:
                leitura.problema(linha, "erro", "md_numero", f"{chave} deve ser um número (use ponto nos decimais).")
            else:
                p[chave] = numero
        elif chave in ("padrao", "rotulo_min", "rotulo_max", "mensuracao", "sensivel"):
            if valor is None:
                leitura.problema(linha, "erro", "md_valor", f"Informe o valor de {chave}.")
            else:
                p[chave] = valor
        elif chave == "se":
            try:
                p["se"] = condicao.analisar(valor or "")
            except ErroCondicao as erro:
                leitura.problema(linha, "erro", "md_condicao", f"Condição inválida ({erro}).")
        else:
            leitura.problema(linha, "aviso", "md_atributo_desconhecido", f"Atributo desconhecido ignorado: {chave}.")
    return p


def _fechar(leitura: _Leitura) -> None:
    p, leitura.atual = leitura.atual, None
    if p is None:
        return
    marcas = p.pop("marcas")
    if "tipo" not in p:
        if len(marcas) > 1:
            leitura.problema(p["linha"], "erro", "md_opcoes", "Não misture ( ) e [ ] nas opções de uma pergunta.")
        p["tipo"] = "multipla_escolha" if "[" in marcas else "escolha_unica" if "(" in marcas else "texto_curto"
    elif p["opcoes"] and p["tipo"] not in formulario.COM_OPCOES:
        leitura.problema(p["linha"], "aviso", "md_opcoes_ignoradas", "Opções ignoradas: o tipo não tem opções.")
    usados = {o["valor"] for o in p["opcoes"] if o["valor"] is not None}
    proximo = 1
    for o in p["opcoes"]:
        if o["valor"] is None:
            while proximo in usados:
                proximo += 1
            o["valor"] = proximo
            usados.add(proximo)
    ajuda = [
        linha[1:] if linha[:1] == "\\" and linha[1:2] and linha[1] in GUARDA_DE_LINHA else linha for linha in p["ajuda"]
    ]
    p["ajuda"] = "\n".join(ajuda)
    if not leitura.secoes:
        leitura.secoes.append({"titulo": "", "perguntas": []})
    secao = leitura.secoes[-1]
    secao["perguntas"].append(p)
    leitura.linhas_perguntas[(len(leitura.secoes), len(secao["perguntas"]))] = p.pop("linha")


def _gerar_variaveis(secoes: list[dict]) -> None:
    """Gera q01, q02, ... para as perguntas sem variável, sem repetir nomes existentes."""
    usados = {p["variavel"] for s in secoes for p in s["perguntas"] if p["variavel"]}
    for s in secoes:
        for p in s["perguntas"]:
            if p["opcoes"] and p.get("tipo") == "multipla_escolha" and p["variavel"]:
                usados.update(f"{p['variavel']}_{o['valor']}" for o in p["opcoes"])
    posicao = 0
    for s in secoes:
        for p in s["perguntas"]:
            if p.get("tipo") == "nota":
                continue
            posicao += 1
            if not p["variavel"]:
                n = posicao
                while f"q{n:02d}" in usados:
                    n += 1
                p["variavel"] = f"q{n:02d}"
                usados.add(p["variavel"])


def importar(texto: str) -> tuple[dict, list[dict]]:
    """Markdown -> (formulário canônico, problemas com o número da linha)."""
    leitura = _Leitura()
    linhas = texto.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    cabecalho, inicio = {}, 0
    if linhas and linhas[0].strip() == "---":
        fim = next((i for i in range(1, len(linhas)) if linhas[i].strip() == "---"), None)
        if fim is None:
            leitura.problema(1, "erro", "md_cabecalho", "O cabeçalho aberto com --- não foi fechado.")
        else:
            for n in range(1, fim):
                if not linhas[n].strip():
                    continue
                chave, sep, valor = linhas[n].partition(":")
                chave = chave.strip()
                if not sep:
                    leitura.problema(n + 1, "erro", "md_cabecalho", "Use chave: valor no cabeçalho.")
                elif chave in ("titulo", "descricao"):
                    cabecalho[chave] = _ler_yaml(valor)
                elif chave != "versao":
                    leitura.problema(
                        n + 1, "aviso", "md_atributo_desconhecido", f"Campo do cabeçalho ignorado: {chave}."
                    )
            inicio = fim + 1

    solto = False
    for n in range(inicio, len(linhas)):
        linha, numero = linhas[n], n + 1
        if m := TITULO.match(linha):
            _fechar(leitura)
            nivel, conteudo = len(m.group(1)), m.group(2) or ""
            if nivel == 1:
                leitura.secoes.append({"titulo": _desescapar(conteudo), "perguntas": []})
            elif nivel == 2:
                leitura.atual = _ler_pergunta(conteudo, numero, leitura)
            else:
                leitura.problema(numero, "erro", "md_titulo", "Use # para seções e ## para perguntas.")
            continue
        p = leitura.atual
        if p is None:
            if linha.strip() and not solto:
                solto = True
                leitura.problema(numero, "aviso", "md_texto_solto", "Texto fora de uma pergunta foi ignorado.")
            continue
        if m := OPCAO.match(linha):
            redonda = linha.lstrip("-*+ \t")[0] == "("
            bruto = m.group(1) if redonda else m.group(2)
            p["marcas"].add("(" if redonda else "[")
            valor = int(bruto) if bruto and bruto.lstrip("-").isdigit() else None
            p["opcoes"].append({"valor": valor, "rotulo": (m.group(3) or "").strip()})
        elif ITEM_DE_LISTA.match(linha):
            leitura.problema(numero, "erro", "md_opcao", "Opção mal escrita. Use - ( ) Rótulo ou - [ ] Rótulo.")
        else:
            p["ajuda"].append(linha)
    _fechar(leitura)

    if not leitura.secoes:
        leitura.secoes.append({"titulo": "", "perguntas": []})
    _gerar_variaveis(leitura.secoes)
    f = formulario.normalizar({**cabecalho, "secoes": leitura.secoes})
    for problema in formulario.validar(f):
        chave = (problema["secao"], problema["pergunta"])
        leitura.problema(
            leitura.linhas_perguntas.get(chave, 1), problema["gravidade"], problema["codigo"], problema["mensagem"]
        )
    leitura.problemas.sort(key=lambda p: (p["linha"], p["gravidade"] != "erro"))
    return f, leitura.problemas
