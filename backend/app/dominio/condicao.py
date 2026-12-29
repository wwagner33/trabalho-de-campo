"""Condições "Exibir somente se". Implementação gêmea de frontend/lib/formulario/condicao.ts.

Regras em compartilhado/README.md; as duas implementações passam pelos casos de compartilhado/casos-condicoes.json.
"""

import math
import re
from decimal import Decimal

OPERADORES = ("=", "!=", ">", ">=", "<", "<=", "contem")
PALAVRAS = {"e": "e", "ou": "ou", "contem": "contem", "contém": "contem", "respondida": "respondida"}
RESERVADAS = frozenset({"e", "ou", "contem", "respondida"})
VARIAVEL = re.compile(r"[a-z][a-z0-9_]*")
_PALAVRA = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿ_][A-Za-z0-9À-ÖØ-öø-ÿ_]*")
_NUMERO = re.compile(r"-?[0-9]+(\.[0-9]+)?")
_OPERADOR = re.compile(r"!=|>=|<=|=|>|<")
_DEPOIS_DO_NUMERO = re.compile(r"[A-Za-z0-9_.]")
MAX_DIGITOS = 15
# Aninhamento máximo: protege a leitura (recursiva) de textos e árvores enviados de fora.
MAX_PARENTESES = 10
MAX_GRUPOS = 2 * (MAX_PARENTESES + 1)  # cada nível de parênteses gera no máximo um "ou" dentro de um "e"


class ErroCondicao(ValueError):
    def __init__(self, mensagem: str, posicao: int = 0):
        super().__init__(mensagem)
        self.posicao = posicao


# ------------------------------------------------------------------------------------------------- leitura


def _tokenizar(texto: str) -> list[tuple[str, object, int]]:
    tokens, i = [], 0
    while i < len(texto):
        c = texto[i]
        if c in " \t\r\n":
            i += 1
        elif c in "()":
            tokens.append(("par", c, i))
            i += 1
        elif m := _OPERADOR.match(texto, i):
            tokens.append(("op", m.group(), i))
            i = m.end()
        elif c == '"':
            j, partes = i + 1, []
            while j < len(texto) and texto[j] != '"':
                if texto[j] == "\\" and j + 1 < len(texto):
                    partes.append(texto[j + 1])
                    j += 2
                else:
                    partes.append(texto[j])
                    j += 1
            if j >= len(texto):
                raise ErroCondicao("Texto sem as aspas de fechamento.", i)
            tokens.append(("txt", "".join(partes), i))
            i = j + 1
        elif (m := _NUMERO.match(texto, i)) and not _DEPOIS_DO_NUMERO.match(texto, m.end()):
            if sum(ch.isdigit() for ch in m.group()) > MAX_DIGITOS:
                raise ErroCondicao("Número com dígitos demais.", i)
            tokens.append(("num", _numero(m.group()), i))
            i = m.end()
        elif m := _PALAVRA.match(texto, i):
            palavra = m.group()
            if palavra.lower() in PALAVRAS:
                tokens.append(("pal", PALAVRAS[palavra.lower()], i))
            elif VARIAVEL.fullmatch(palavra):
                tokens.append(("var", palavra, i))
            else:
                raise ErroCondicao(
                    f"Nome de variável inválido: {palavra}. Use letras minúsculas sem acento, números e _.", i
                )
            i = m.end()
        else:
            raise ErroCondicao(f"Caractere inesperado: {c}", i)
    return tokens


def _numero(texto: str) -> int | float:
    if "." not in texto:
        return int(texto)
    valor = float(texto)
    return int(valor) if valor.is_integer() else valor


class _Leitor:
    def __init__(self, tokens, texto):
        self.tokens, self.i, self.fim = tokens, 0, len(texto)
        self.profundidade = 0

    def olhar(self):
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def posicao(self) -> int:
        token = self.olhar()
        return token[2] if token else self.fim

    def palavra(self, nome: str) -> bool:
        token = self.olhar()
        if token and token[0] == "pal" and token[1] == nome:
            self.i += 1
            return True
        return False

    def ou(self):
        itens = [self.e()]
        while self.palavra("ou"):
            itens.append(self.e())
        return _juntar("ou", itens)

    def e(self):
        itens = [self.fator()]
        while self.palavra("e"):
            itens.append(self.fator())
        return _juntar("e", itens)

    def fator(self):
        token = self.olhar()
        if token and token[:2] == ("par", "("):
            self.profundidade += 1
            if self.profundidade > MAX_PARENTESES:
                raise ErroCondicao(f"Parênteses demais: use até {MAX_PARENTESES} níveis.", self.posicao())
            self.i += 1
            no = self.ou()
            token = self.olhar()
            if not token or token[:2] != ("par", ")"):
                raise ErroCondicao("Falta fechar o parêntese.", self.posicao())
            self.i += 1
            self.profundidade -= 1
            return no
        if not token or token[0] != "var":
            raise ErroCondicao("Era esperado o nome de uma variável.", self.posicao())
        self.i += 1
        variavel = token[1]
        if self.palavra("respondida"):
            return {"var": variavel, "op": "respondida"}
        if self.palavra("contem"):
            return {"var": variavel, "op": "contem", "valor": self.valor()}
        token = self.olhar()
        if not token or token[0] != "op":
            raise ErroCondicao("Era esperado um operador (=, !=, >, >=, <, <=, contem ou respondida).", self.posicao())
        self.i += 1
        return {"var": variavel, "op": token[1], "valor": self.valor()}

    def valor(self):
        token = self.olhar()
        if not token or token[0] not in ("num", "txt"):
            raise ErroCondicao("Era esperado um número ou um texto entre aspas.", self.posicao())
        self.i += 1
        return token[1]


def _juntar(tipo: str, itens: list[dict]) -> dict:
    if len(itens) == 1:
        return itens[0]
    planos = []
    for item in itens:
        planos.extend(item[tipo] if tipo in item else [item])
    return {tipo: planos}


def analisar(texto: str) -> dict:
    """Texto -> árvore. Levanta ErroCondicao com a posição do problema."""
    tokens = _tokenizar(texto)
    if not tokens:
        raise ErroCondicao("A condição está vazia.", 0)
    leitor = _Leitor(tokens, texto)
    no = leitor.ou()
    if leitor.olhar():
        raise ErroCondicao("Há texto sobrando depois da condição.", leitor.posicao())
    return no


# ------------------------------------------------------------------------------------------------- escrita


def formatar_numero(n: int | float) -> str:
    if isinstance(n, int) or float(n).is_integer():
        return str(int(n))
    return format(Decimal(repr(n)), "f")


def _formatar_valor(v) -> str:
    if isinstance(v, str):
        return '"' + v.replace("\\", "\\\\").replace('"', '\\"') + '"'
    return formatar_numero(v)


def formatar(no: dict, dentro: str | None = None) -> str:
    """Árvore -> texto canônico."""
    if "e" in no:
        return " e ".join(formatar(i, "e") for i in no["e"])
    if "ou" in no:
        texto = " ou ".join(formatar(i, "ou") for i in no["ou"])
        return f"({texto})" if dentro == "e" else texto
    if no["op"] == "respondida":
        return f"{no['var']} respondida"
    return f"{no['var']} {no['op']} {_formatar_valor(no['valor'])}"


def _eh_numero(x) -> bool:
    return isinstance(x, int | float) and not isinstance(x, bool) and math.isfinite(x)


def conferir(no, grupos_acima: int = 0) -> None:
    """Confere a forma de uma árvore recebida de fora (JSON). Levanta ErroCondicao."""
    if not isinstance(no, dict):
        raise ErroCondicao("Condição com formato inválido.")
    grupos = [k for k in ("e", "ou") if k in no]
    if grupos:
        itens = no[grupos[0]]
        if len(no) != 1 or not isinstance(itens, list) or len(itens) < 2 or grupos_acima >= MAX_GRUPOS:
            raise ErroCondicao("Condição com formato inválido.")
        for item in itens:
            conferir(item, grupos_acima + 1)
        return
    variavel, op = no.get("var"), no.get("op")
    if not isinstance(variavel, str) or not VARIAVEL.fullmatch(variavel) or variavel in RESERVADAS:
        raise ErroCondicao("Condição com formato inválido.")
    if op == "respondida":
        if set(no) != {"var", "op"}:
            raise ErroCondicao("Condição com formato inválido.")
    elif op not in OPERADORES or set(no) != {"var", "op", "valor"}:
        raise ErroCondicao("Condição com formato inválido.")
    elif not (isinstance(no["valor"], str) or _eh_numero(no["valor"])):
        raise ErroCondicao("Condição com formato inválido.")


def folhas(no: dict) -> list[dict]:
    if "e" in no or "ou" in no:
        return [f for item in no.get("e", no.get("ou")) for f in folhas(item)]
    return [no]


# ------------------------------------------------------------------------------------------------ avaliação


def respondida(v) -> bool:
    return v is not None and not (isinstance(v, str) and v == "") and not (isinstance(v, list) and not v)


def _igual(a, b) -> bool:
    if _eh_numero(a) and _eh_numero(b):
        return a == b
    if isinstance(a, str) and isinstance(b, str):
        return a == b
    return False


def _ordem(a, b) -> int | None:
    if (_eh_numero(a) and _eh_numero(b)) or (isinstance(a, str) and isinstance(b, str)):
        return (a > b) - (a < b)
    return None


def avaliar(no: dict, respostas: dict) -> bool:
    if "e" in no:
        return all(avaliar(i, respostas) for i in no["e"])
    if "ou" in no:
        return any(avaliar(i, respostas) for i in no["ou"])
    v, op = respostas.get(no["var"]), no["op"]
    if not respondida(v):
        return False
    if op == "respondida":
        return True
    c = no["valor"]
    if isinstance(v, list):
        return op == "contem" and any(_igual(x, c) for x in v)
    if op == "contem":
        return isinstance(v, str) and isinstance(c, str) and c in v
    if op == "=":
        return _igual(v, c)
    if op == "!=":
        return not _igual(v, c)
    ordem = _ordem(v, c)
    if ordem is None:
        return False
    return {">": ordem > 0, ">=": ordem >= 0, "<": ordem < 0, "<=": ordem <= 0}[op]
