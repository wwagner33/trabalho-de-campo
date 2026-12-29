"""Pseudonimização das variáveis sensíveis (plano, seção 6.5.4; ADR 0010).

- `hash`: código HMAC-SHA-256 (KRAWCZYK; BELLARE; CANETTI, 1997) com uma chave própria da pesquisa. A chave da
  pesquisa é derivada da chave mestra (variável CHAVE_PSEUDONIMIZACAO, só no servidor) por HKDF-SHA-256 (RFC 5869),
  com o identificador da pesquisa como informação de contexto. O mesmo CPF gera o mesmo código dentro da pesquisa e
  códigos diferentes em pesquisas diferentes. Sem a chave, testar o bilhão de CPFs possíveis não revela nada.
- `remover`: a variável sai do conjunto.
- `generalizar`: números em faixas de 10 (pensadas para idade) e datas reduzidas ao ano.

Padrão Estratégia: cada tratamento é uma função com a mesma assinatura, escolhida pelo nome gravado no formulário.
"""

import hashlib
import hmac
import math
import re
import unicodedata
from collections.abc import Callable
from uuid import UUID

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from fastapi import HTTPException

from app.config import obter

CONTEXTO = b"trabalho-de-campo/pseudonimizacao/pesquisa/"
TAMANHO_CODIGO = 16  # caracteres hexadecimais: 64 bits; colisão improvável (menos de 1 em 10^9 com 100 mil valores)
LARGURA_FAIXA = 10
MINIMO_MESTRA = 32  # scripts/preparar_local.py gera 43 caracteres (32 bytes aleatórios)
_SO_DIGITOS = re.compile(r"[\d.\-/\s]+")


def chave_da_pesquisa(pesquisa_id: UUID | str, mestra: str | None = None) -> bytes:
    """Chave HMAC da pesquisa: HKDF-SHA-256 sobre a chave mestra, com o identificador da pesquisa no contexto.

    Uma chave mestra curta (por exemplo, uma palavra) poderia ser adivinhada, e com ela os CPFs: abaixo de
    MINIMO_MESTRA caracteres, o serviço recusa, como se a variável faltasse.
    """
    segredo = (mestra or obter("CHAVE_PSEUDONIMIZACAO")).encode()
    if len(segredo) < MINIMO_MESTRA:
        raise HTTPException(
            503,
            f"Serviço ainda não configurado (variável CHAVE_PSEUDONIMIZACAO com menos de {MINIMO_MESTRA} caracteres).",
        )
    kdf = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=CONTEXTO + str(pesquisa_id).encode())
    return kdf.derive(segredo)


def normalizar(valor) -> str:
    """Mesma pessoa, mesmo texto: sem acentos compostos diferentes, espaços extras ou maiúsculas.

    Um valor só com dígitos e pontuação (CPF, telefone) vira apenas os dígitos: "123.456.789-09" e "12345678909"
    geram o mesmo código.
    """
    texto = " ".join(unicodedata.normalize("NFKC", str(valor)).split()).casefold()
    if _SO_DIGITOS.fullmatch(texto) and any(c.isdigit() for c in texto):
        return "".join(c for c in texto if c.isdigit())
    return texto


def codigo(chave: bytes, valor) -> str:
    return hmac.new(chave, normalizar(valor).encode(), hashlib.sha256).hexdigest()[:TAMANHO_CODIGO]


def faixa(valor: float) -> int:
    """Limite inferior da faixa de 10 que contém o valor (37 -> 30; -3 -> -10)."""
    return int(math.floor(valor / LARGURA_FAIXA) * LARGURA_FAIXA)


def rotulo_da_faixa(inicio: int, inteiro: bool) -> str:
    if inteiro:
        return f"{inicio} a {inicio + LARGURA_FAIXA - 1}"
    return f"{inicio} a menos de {inicio + LARGURA_FAIXA}"


def ano(valor: str) -> int:
    """'2026-12-28' -> 2026."""
    return int(str(valor)[:4])


Tratamento = Callable[[object], object]


def tratamentos(chave: bytes, tipo: str) -> dict[str, Tratamento]:
    """Estratégias por nome, para uma pergunta do tipo dado. `remover` não transforma: a coluna sai antes."""
    generalizar: Tratamento = ano if tipo == "data" else faixa
    return {"hash": lambda v: codigo(chave, v), "generalizar": generalizar}
