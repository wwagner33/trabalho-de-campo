"""Esquema do formulário: forma canônica, validação, saltos e dicionário de variáveis.

Implementação gêmea de frontend/lib/formulario/esquema.ts; casos em compartilhado/casos-formulario.json.
"""

import math
import re

from app.dominio import condicao
from app.dominio.condicao import ErroCondicao

TIPOS = (
    "texto_curto",
    "texto_longo",
    "inteiro",
    "decimal",
    "escolha_unica",
    "multipla_escolha",
    "escala",
    "data",
    "hora",
    "imagem",
    "audio",
    "video",
    "nota",
)
COM_OPCOES = frozenset({"escolha_unica", "multipla_escolha"})
MIDIA = frozenset({"imagem", "audio", "video"})
TEXTO = frozenset({"texto_curto", "texto_longo"})
NUMERICOS = frozenset({"inteiro", "decimal", "escala", "escolha_unica"})
COM_LIMITES = frozenset({"inteiro", "decimal", "escala", "texto_curto", "texto_longo"})
LIMITE_INTEIRO = frozenset({"inteiro", "escala", "texto_curto", "texto_longo"})
# Tipo -> (mensuração padrão, mensurações aceitas).
MENSURACAO = {
    "escolha_unica": ("nominal", ("nominal", "ordinal")),
    "multipla_escolha": ("nominal", ("nominal",)),
    "escala": ("ordinal", ("ordinal", "escalar")),
    "inteiro": ("escalar", ("escalar",)),
    "decimal": ("escalar", ("escalar",)),
    "data": ("escalar", ("escalar",)),
    "hora": ("escalar", ("escalar",)),
}
SENSIVEL = ("hash", "remover", "generalizar")
GENERALIZAVEIS = frozenset({"inteiro", "decimal", "data"})
NOME_VARIAVEL = re.compile(r"[a-z][a-z0-9_]{0,31}")
MAX_PERGUNTAS = 500
MAX_SECOES = 100
MAX_OPCOES = 300
# Tamanho máximo dos textos (caracteres). O construtor limita os campos com os mesmos números.
TAMANHOS = {
    "titulo": 200,
    "descricao": 4000,
    "secao": 200,
    "variavel": 64,
    "enunciado": 1000,
    "ajuda": 4000,
    "rotulo": 300,
    "padrao": 300,
}
_NOMES = {
    "titulo": "O título",
    "descricao": "A descrição",
    "secao": "O título da seção",
    "variavel": "O nome da variável",
    "enunciado": "O enunciado",
    "ajuda": "O texto de ajuda",
    "rotulo": "Cada rótulo",
    "padrao": "O formato",
}


# --------------------------------------------------------------------------------------- forma canônica


def _texto(v) -> str:
    return v.strip() if isinstance(v, str) else ""


def _linha(v) -> str:
    return " ".join(_texto(v).split())


def _paragrafos(v) -> str:
    linhas = [linha.rstrip() for linha in (v if isinstance(v, str) else "").replace("\r\n", "\n").split("\n")]
    while linhas and not linhas[0]:
        linhas.pop(0)
    while linhas and not linhas[-1]:
        linhas.pop()
    return "\n".join(linhas)


def _numero(v):
    """Números ficam; texto fica para a validação apontar o erro; o resto (booleano, lista, NaN) vira ausente."""
    if isinstance(v, str):
        return v.strip() or None
    if isinstance(v, bool) or not isinstance(v, int | float) or (isinstance(v, float) and not math.isfinite(v)):
        return None
    return int(v) if isinstance(v, float) and v.is_integer() else v


def _digitos(v: int | float) -> int:
    """Dígitos do número escrito por extenso: acima de 15 ele não cabe nas condições nem no Markdown."""
    return sum(c.isdigit() for c in condicao.formatar_numero(v))


def _opcional(v, uma_linha: bool = False) -> str | None:
    if not isinstance(v, str):
        return None
    if uma_linha:
        v = v.replace("\r", "").replace("\n", "")
    return v.strip() or None


def normalizar_pergunta(p: dict) -> dict:
    tipo = p.get("tipo") if isinstance(p.get("tipo"), str) else "texto_curto"
    padrao_m, aceitas = MENSURACAO.get(tipo, (None, (None,)))
    mensuracao = _opcional(p.get("mensuracao"))
    if len(aceitas) == 1 or mensuracao is None:
        mensuracao = padrao_m
    se = p.get("se")
    if se is not None:
        condicao.conferir(se)
        se = condicao.analisar(condicao.formatar(se))  # forma canônica (grupos achatados)
    return {
        "variavel": "" if tipo == "nota" else _texto(p.get("variavel")),
        "enunciado": _linha(p.get("enunciado")),
        "tipo": tipo,
        "ajuda": _paragrafos(p.get("ajuda")),
        "obrigatoria": bool(p.get("obrigatoria")) and tipo != "nota",
        "opcoes": [
            {"valor": _numero(o.get("valor")), "rotulo": _linha(o.get("rotulo"))}
            for o in (p.get("opcoes") or [])
            if isinstance(o, dict)
        ]
        if tipo in COM_OPCOES
        else [],
        "min": _numero(p.get("min")) if tipo in COM_LIMITES else None,
        "max": _numero(p.get("max")) if tipo in COM_LIMITES else None,
        "padrao": _opcional(p.get("padrao"), uma_linha=True) if tipo == "texto_curto" else None,
        "rotulo_min": (_linha(p.get("rotulo_min")) or None) if tipo == "escala" else None,
        "rotulo_max": (_linha(p.get("rotulo_max")) or None) if tipo == "escala" else None,
        "mensuracao": mensuracao,
        "sensivel": _opcional(p.get("sensivel")),
        "se": se,
    }


def normalizar(dados: dict) -> dict:
    """Forma canônica: todas as chaves presentes, sem espaços sobrando. Levanta ValueError se a forma for inválida."""
    if not isinstance(dados, dict) or not isinstance(dados.get("secoes", []), list):
        raise ValueError("Formulário com formato inválido.")
    secoes = []
    for s in dados.get("secoes", []):
        if not isinstance(s, dict) or not isinstance(s.get("perguntas", []), list):
            raise ValueError("Seção com formato inválido.")
        perguntas = []
        for p in s.get("perguntas", []):
            if not isinstance(p, dict):
                raise ValueError("Pergunta com formato inválido.")
            perguntas.append(normalizar_pergunta(p))
        secoes.append({"titulo": _linha(s.get("titulo")), "perguntas": perguntas})
    f = {"titulo": _linha(dados.get("titulo")), "descricao": _paragrafos(dados.get("descricao")), "secoes": secoes}
    _conferir_tamanhos(f)
    return f


def _conferir_tamanhos(f: dict) -> None:
    def medir(campo: str, texto) -> None:
        if isinstance(texto, str) and len(texto) > TAMANHOS[campo]:
            raise ValueError(f"{_NOMES[campo]} pode ter até {TAMANHOS[campo]} caracteres.")

    if len(f["secoes"]) > MAX_SECOES:
        raise ValueError(f"O formulário pode ter no máximo {MAX_SECOES} seções.")
    if sum(len(s["perguntas"]) for s in f["secoes"]) > MAX_PERGUNTAS:
        raise ValueError(f"O formulário pode ter no máximo {MAX_PERGUNTAS} perguntas.")
    medir("titulo", f["titulo"])
    medir("descricao", f["descricao"])
    for secao in f["secoes"]:
        medir("secao", secao["titulo"])
        for p in secao["perguntas"]:
            if len(p["opcoes"]) > MAX_OPCOES:
                raise ValueError(f"Cada pergunta pode ter no máximo {MAX_OPCOES} opções.")
            for campo in ("variavel", "enunciado", "ajuda", "padrao"):
                medir(campo, p[campo])
            for texto in [o["rotulo"] for o in p["opcoes"]] + [p["rotulo_min"], p["rotulo_max"]]:
                medir("rotulo", texto)


def vazio(titulo: str = "") -> dict:
    return {"titulo": titulo, "descricao": "", "secoes": [{"titulo": "", "perguntas": []}]}


# --------------------------------------------------------------------------------------------- consulta


def perguntas(f: dict):
    """(seção, posição, pergunta), numeradas a partir de 1."""
    for s, secao in enumerate(f["secoes"], 1):
        for q, p in enumerate(secao["perguntas"], 1):
            yield s, q, p


def colunas(p: dict) -> list[str]:
    """Variáveis que a pergunta gera no conjunto de dados (múltipla escolha: uma por opção)."""
    if p["tipo"] == "nota" or not p["variavel"]:
        return []
    if p["tipo"] == "multipla_escolha":
        return [f"{p['variavel']}_{o['valor']}" for o in p["opcoes"] if _eh_inteiro(o["valor"])]
    return [p["variavel"]]


def _eh_numero(x) -> bool:
    return isinstance(x, int | float) and not isinstance(x, bool) and math.isfinite(x)


def _eh_inteiro(x) -> bool:
    return _eh_numero(x) and float(x).is_integer()


def aplicar_saltos(f: dict, respostas: dict) -> tuple[list[str], list[str]]:
    """Variáveis exibidas e variáveis que recebem "Não se aplica", na ordem do formulário."""
    efetivas, visiveis, nsa = {}, [], []
    for _, _, p in perguntas(f):
        exibida = p["se"] is None or condicao.avaliar(p["se"], efetivas)
        if p["tipo"] == "nota" or not p["variavel"]:
            continue
        if exibida:
            visiveis.append(p["variavel"])
            if p["variavel"] in respostas:
                efetivas[p["variavel"]] = respostas[p["variavel"]]
        else:
            nsa.append(p["variavel"])
    return visiveis, nsa


# --------------------------------------------------------------------------------------------- validação


def validar(f: dict) -> list[dict]:
    """Problemas do formulário canônico: {gravidade, codigo, secao, pergunta, mensagem} (posições a partir de 1)."""
    problemas: list[dict] = []
    vistos: set[tuple] = set()

    def add(gravidade, codigo, mensagem, s=None, q=None):
        if (codigo, s, q) not in vistos:
            vistos.add((codigo, s, q))
            problemas.append(
                {"gravidade": gravidade, "codigo": codigo, "secao": s, "pergunta": q, "mensagem": mensagem}
            )

    if not f["titulo"]:
        add("aviso", "titulo_vazio", "O formulário está sem título.")
    todas = {p["variavel"] for _, _, p in perguntas(f) if p["variavel"]}
    nomes: set[str] = set()
    anteriores: dict[str, dict] = {}
    com_variavel = 0

    for s, q, p in perguntas(f):
        tipo = p["tipo"]
        if tipo not in TIPOS:
            add("erro", "tipo_invalido", f"Tipo de pergunta desconhecido: {tipo}.", s, q)
            continue
        if not p["enunciado"]:
            add("erro", "enunciado_vazio", "Escreva o enunciado da pergunta.", s, q)
        variavel = p["variavel"]
        valida = False
        if tipo != "nota":
            if not variavel:
                add("erro", "variavel_vazia", "Dê um nome à variável.", s, q)
            elif not NOME_VARIAVEL.fullmatch(variavel):
                add(
                    "erro",
                    "variavel_invalida",
                    f"Nome de variável inválido: {variavel}. Use até 32 letras minúsculas sem acento, números e _,"
                    " começando por letra.",
                    s,
                    q,
                )
            elif variavel in condicao.RESERVADAS:
                add("erro", "variavel_reservada", f"{variavel} é uma palavra reservada das condições.", s, q)
            else:
                valida = True
                repetidas = [c for c in [variavel, *colunas(p)] if c in nomes]
                if repetidas:
                    add("erro", "variavel_repetida", f"Variável repetida: {repetidas[0]}.", s, q)
                nomes.update([variavel, *colunas(p)])

        if tipo in COM_OPCOES:
            valores = [o["valor"] for o in p["opcoes"]]
            if len(p["opcoes"]) < 2:
                add("erro", "sem_opcoes", "Inclua pelo menos duas opções.", s, q)
            if any(not (_eh_inteiro(v) and 0 <= v <= 9999) for v in valores):
                add(
                    "erro",
                    "opcao_valor_invalido",
                    "O valor de cada opção deve ser um número inteiro de 0 a 9999.",
                    s,
                    q,
                )
            if any(not o["rotulo"] for o in p["opcoes"]):
                add("erro", "opcao_sem_rotulo", "Toda opção precisa de um rótulo.", s, q)
            if len({v for v in valores if _eh_numero(v)}) < len([v for v in valores if _eh_numero(v)]):
                add("erro", "opcao_repetida", "Há opções com o mesmo valor.", s, q)

        if tipo in COM_LIMITES:
            limites = [p["min"], p["max"]]
            invalido = any(
                v is not None
                and (
                    not _eh_numero(v)
                    or _digitos(v) > condicao.MAX_DIGITOS
                    or (tipo in LIMITE_INTEIRO and not _eh_inteiro(v))
                    or (tipo in TEXTO and v < 0)
                )
                for v in limites
            )
            if invalido:
                add(
                    "erro",
                    "limite_invalido",
                    "Mínimo e máximo devem ser números de até 15 dígitos (inteiros, exceto em decimal).",
                    s,
                    q,
                )
            elif tipo == "escala":
                if p["min"] is None or p["max"] is None or not 1 <= p["max"] - p["min"] <= 10:
                    add("erro", "escala_invalida", "A escala precisa de mínimo e máximo, com 2 a 11 pontos.", s, q)
            elif None not in limites and p["min"] > p["max"]:
                add("erro", "limites_invertidos", "O mínimo é maior que o máximo.", s, q)

        if p["padrao"] is not None:
            try:
                re.compile(p["padrao"])
            except (re.error, TypeError):
                add("erro", "padrao_invalido", "O formato (expressão regular) não é válido.", s, q)

        if p["mensuracao"] not in MENSURACAO.get(tipo, (None, (None,)))[1]:
            add("erro", "mensuracao_invalida", "Nível de mensuração incompatível com o tipo.", s, q)

        sensivel = p["sensivel"]
        if sensivel is not None and (
            sensivel not in SENSIVEL
            or tipo == "nota"
            or (tipo in MIDIA and sensivel != "remover")
            or (sensivel == "generalizar" and tipo not in GENERALIZAVEIS)
        ):
            add("erro", "sensivel_invalido", "Tratamento de dado sensível incompatível com o tipo.", s, q)

        if p["se"] is not None:
            _validar_condicao(p["se"], anteriores, todas, add, s, q)

        if tipo != "nota":
            com_variavel += 1
            if valida and variavel not in anteriores:
                anteriores[variavel] = p

    if not com_variavel:
        add("erro", "sem_perguntas", "O formulário ainda não tem perguntas.")
    return problemas


def _validar_condicao(no, anteriores, todas, add, s, q) -> None:
    try:
        condicao.conferir(no)
    except ErroCondicao:
        add("erro", "condicao_invalida", "A condição não é válida.", s, q)
        return
    for folha in condicao.folhas(no):
        var, op = folha["var"], folha["op"]
        ref = anteriores.get(var)
        if ref is None:
            if var in todas:
                add(
                    "erro",
                    "condicao_variavel_posterior",
                    f"A condição só pode citar perguntas anteriores ({var}).",
                    s,
                    q,
                )
            else:
                add(
                    "erro",
                    "condicao_variavel_inexistente",
                    f"A condição cita uma variável que não existe: {var}.",
                    s,
                    q,
                )
            continue
        tipo = ref["tipo"]
        if op == "respondida":
            continue
        permitido = {
            "multipla_escolha": op == "contem",
            "texto_curto": True,
            "texto_longo": True,
        }.get(tipo, op != "contem" and tipo not in MIDIA)
        if not permitido:
            add("erro", "condicao_operador_invalido", f"Operador {op} não serve para a pergunta {var}.", s, q)
            continue
        numerico = tipo in NUMERICOS or tipo == "multipla_escolha"
        if numerico != _eh_numero(folha["valor"]):
            add(
                "erro",
                "condicao_tipo_valor",
                f"O valor comparado com {var} deve ser {'um número' if numerico else 'um texto'}.",
                s,
                q,
            )
        elif tipo in COM_OPCOES and folha["valor"] not in [o["valor"] for o in ref["opcoes"]]:
            add("aviso", "condicao_opcao_inexistente", f"{var} não tem opção com o valor {folha['valor']}.", s, q)


def variaveis_removidas(antiga: dict, nova: dict) -> list[str]:
    """Colunas da versão anterior que somem na nova (renomear também conta): o construtor avisa (seção 6.2.6)."""
    novas = {c for _, _, p in perguntas(nova) for c in colunas(p)}
    return [c for _, _, p in perguntas(antiga) for c in colunas(p) if c not in novas]


def erros(problemas: list[dict]) -> list[dict]:
    return [p for p in problemas if p["gravidade"] == "erro"]


# --------------------------------------------------------------------------------------- dicionário


def dicionario(f: dict) -> list[dict]:
    """Uma linha por variável gerada, como na folha "survey" do XLSForm (plano, seção 6.2.2)."""
    linhas = []
    for _, _, p in perguntas(f):
        if p["tipo"] == "nota" or not p["variavel"]:
            continue
        base = {
            "enunciado": p["enunciado"],
            "tipo": p["tipo"],
            "mensuracao": p["mensuracao"],
            "obrigatoria": p["obrigatoria"],
            "condicao": condicao.formatar(p["se"]) if p["se"] else "",
            "sensivel": p["sensivel"] or "",
        }
        if p["tipo"] == "multipla_escolha":
            for o, coluna in zip(p["opcoes"], colunas(p), strict=False):
                linhas.append(
                    base | {"variavel": coluna, "origem": p["variavel"], "valores": f"1 = {o['rotulo']}; 0 = não"}
                )
        else:
            valores = "; ".join(f"{o['valor']} = {o['rotulo']}" for o in p["opcoes"])
            linhas.append(base | {"variavel": p["variavel"], "origem": p["variavel"], "valores": valores})
    return linhas
