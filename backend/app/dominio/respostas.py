"""Conferência das respostas de um formulário preenchido. Gêmeo de frontend/lib/formulario/esquema.ts
(conferirResposta e conferirRespostas); casos em compartilhado/casos-respostas.json.

O aparelho confere tudo antes de finalizar; o servidor confere de novo, porque só ele é confiável. As respostas
das perguntas que a condição esconde são descartadas: gravam-se apenas as efetivas.
"""

import re

import regex

from app.dominio import condicao
from app.dominio.formulario import _eh_inteiro, _eh_numero, perguntas

LIMITE_TEXTO = {"texto_curto": 1000, "texto_longo": 20000}
MIDIA = {"imagem": "a foto", "audio": "o áudio", "video": "o vídeo"}
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
DATA = re.compile(r"(\d{4})-(\d{2})-(\d{2})")
HORA = re.compile(r"([01]\d|2[0-3]):[0-5]\d")
# O padrão do campo "formato" é escrito pela coordenação. Um padrão mal escrito pode demorar sem fim
# (retrocesso catastrófico): passado o prazo, a conferência fica com a do aparelho, que já foi feita.
PRAZO_PADRAO = 0.05
DESCONHECIDA = "Esta pergunta não existe nesta versão do formulário."


def _num(n) -> str:
    return condicao.formatar_numero(n)


def data_valida(v) -> bool:
    m = DATA.fullmatch(v) if isinstance(v, str) else None
    if not m:
        return False
    ano, mes, dia = (int(x) for x in m.groups())
    if ano < 1 or not 1 <= mes <= 12 or dia < 1:
        return False
    bissexto = (ano % 4 == 0 and ano % 100 != 0) or ano % 400 == 0
    dias = [31, 29 if bissexto else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1]
    return dia <= dias


def _no_formato(padrao: str, v: str) -> bool:
    try:
        return regex.fullmatch(f"(?:{padrao})", v, flags=regex.V0 | regex.ASCII, timeout=PRAZO_PADRAO) is not None
    except regex.error:
        return True  # padrão que não compila não é conferido (como no navegador)
    except TimeoutError:
        return True


def conferir_resposta(p: dict, v) -> str | None:
    """Mensagem de erro de uma resposta exibida, ou None."""
    if not condicao.respondida(v):
        return "Resposta obrigatória." if p["obrigatoria"] else None
    tipo = p["tipo"]
    if tipo in ("inteiro", "decimal", "escala"):
        if not _eh_numero(v):
            return "Digite um número."
        if tipo != "decimal" and not _eh_inteiro(v):
            return "Digite um número inteiro."
        minimo = p["min"] if p["min"] is not None or tipo != "escala" else 1
        maximo = p["max"] if p["max"] is not None or tipo != "escala" else 5
        if minimo is not None and v < minimo:
            return f"O menor valor aceito é {_num(minimo)}."
        if maximo is not None and v > maximo:
            return f"O maior valor aceito é {_num(maximo)}."
        return None
    if tipo in LIMITE_TEXTO:
        if not isinstance(v, str):
            return "Escreva um texto."
        n = len(v)  # pontos de código, como Array.from no navegador
        teto = min(p["max"], LIMITE_TEXTO[tipo]) if p["max"] is not None else LIMITE_TEXTO[tipo]
        if p["min"] is not None and n < p["min"]:
            return f"Escreva pelo menos {_num(p['min'])} caracteres."
        if n > teto:
            return f"Escreva no máximo {_num(teto)} caracteres."
        if p["padrao"] and not _no_formato(p["padrao"], v):
            return "A resposta não está no formato pedido."
        return None
    valores = [o["valor"] for o in p["opcoes"]]
    if tipo == "escolha_unica":
        return None if _eh_numero(v) and v in valores else "Escolha uma das opções."
    if tipo == "multipla_escolha":
        ok = isinstance(v, list) and all(_eh_numero(x) and x in valores for x in v) and len(set(v)) == len(v)
        return None if ok else "Escolha entre as opções."
    if tipo == "data":
        return None if data_valida(v) else "Informe uma data válida."
    if tipo == "hora":
        return None if isinstance(v, str) and HORA.fullmatch(v) else "Informe uma hora válida."
    if tipo in MIDIA:
        return None if isinstance(v, str) and UUID.fullmatch(v) else f"Anexe {MIDIA[tipo]} de novo."
    return None


def _percorrer(f: dict, respostas: dict) -> tuple[list[dict], dict]:
    """Perguntas exibidas e respostas efetivas, na ordem do formulário (regras em compartilhado/README.md)."""
    exibidas, saida = [], {}
    for _, _, p in perguntas(f):
        if p["tipo"] == "nota" or not p["variavel"]:
            continue
        if p["se"] is None or condicao.avaliar(p["se"], saida):
            exibidas.append(p)
            if p["variavel"] in respostas:
                saida[p["variavel"]] = respostas[p["variavel"]]
    return exibidas, saida


def efetivas(f: dict, respostas: dict) -> dict:
    """Só as respostas das perguntas exibidas."""
    return _percorrer(f, respostas)[1]


def conferir_respostas(f: dict, respostas: dict) -> dict[str, str]:
    """Erros por variável: perguntas inexistentes e respostas inválidas das perguntas exibidas."""
    conhecidas = {p["variavel"] for _, _, p in perguntas(f) if p["variavel"]}
    erros = {k: DESCONHECIDA for k in respostas if k not in conhecidas}
    for p in _percorrer(f, respostas)[0]:
        erro = conferir_resposta(p, respostas.get(p["variavel"]))
        if erro:
            erros[p["variavel"]] = erro
    return erros


def midias_das_respostas(f: dict, respostas: dict) -> dict[str, tuple[str, str]]:
    """Identificador da mídia -> (variável, tipo), para as perguntas de foto, áudio e vídeo respondidas."""
    saida = {}
    for _, _, p in perguntas(f):
        v = respostas.get(p["variavel"]) if p["variavel"] else None
        if p["tipo"] in MIDIA and isinstance(v, str):
            saida[v] = (p["variavel"], p["tipo"])
    return saida
