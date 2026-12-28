"""Arquivo da cópia de segurança (D20, D24). Gêmeo do escritor em frontend/lib/coleta/copia.ts.

Formato (números em big-endian):

    "TDC1" | tamanho do cabeçalho (4 bytes) | cabeçalho (JSON, UTF-8) | conteúdo cifrado

O cabeçalho, legível, diz de que pesquisa é a cópia, qual parte é e traz a chave do conteúdo (AES-256-GCM, 32 bytes)
cifrada com a chave pública da pesquisa (RSA-OAEP com SHA-256). O conteúdo é cifrado com dados autenticados iguais
aos bytes que o antecedem: alterar o cabeçalho também invalida o arquivo. Só o servidor, com a chave privada, o abre.

Conteúdo decifrado: tamanho do manifesto (4 bytes) | manifesto (JSON) | bytes das mídias, um após o outro.
O manifesto traz os formulários e relatórios no mesmo formato da sincronização e, para cada mídia, onde começa e
quantos bytes tem. A soma SHA-256 do conteúdo decifrado vai no cabeçalho.
"""

import base64
import hashlib
import json
import os
import struct

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

MAGICO = b"TDC1"
FORMATO = 1
MAX_CABECALHO = 64 * 1024
OAEP = padding.OAEP(mgf=padding.MGF1(algorithm=hashes.SHA256()), algorithm=hashes.SHA256(), label=None)


class CopiaInvalida(ValueError):
    pass


def _b64(dados: bytes) -> str:
    return base64.urlsafe_b64encode(dados).decode().rstrip("=")


def _de_b64(texto: str) -> bytes:
    return base64.urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


def ler_cabecalho(dados: bytes) -> tuple[dict, bytes, bytes]:
    """Cabeçalho, bytes autenticados (tudo antes do conteúdo) e conteúdo cifrado."""
    if len(dados) < 8 or dados[:4] != MAGICO:
        raise CopiaInvalida("Este arquivo não é uma cópia de segurança da coleta.")
    (tamanho,) = struct.unpack(">I", dados[4:8])
    if tamanho > MAX_CABECALHO or len(dados) < 8 + tamanho:
        raise CopiaInvalida("A cópia está incompleta ou danificada.")
    try:
        cabecalho = json.loads(dados[8 : 8 + tamanho].decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as erro:
        raise CopiaInvalida("A cópia está incompleta ou danificada.") from erro
    if not isinstance(cabecalho, dict) or cabecalho.get("formato") != FORMATO:
        raise CopiaInvalida("Formato de cópia desconhecido. Atualize o aplicativo e salve a cópia de novo.")
    return cabecalho, dados[: 8 + tamanho], dados[8 + tamanho :]


def abrir(dados: bytes, privada: rsa.RSAPrivateKey, pesquisa_id: str) -> tuple[dict, dict, bytes]:
    """Cabeçalho, manifesto e bytes das mídias. Levanta CopiaInvalida com mensagem para a pessoa."""
    cabecalho, autenticados, cifrado = ler_cabecalho(dados)
    if str(cabecalho.get("pesquisa_id")) != str(pesquisa_id):
        raise CopiaInvalida("Esta cópia é de outra pesquisa.")
    try:
        chave = privada.decrypt(_de_b64(cabecalho["chave"]), OAEP)
        conteudo = AESGCM(chave).decrypt(_de_b64(cabecalho["iv"]), cifrado, autenticados)
    except (KeyError, TypeError, ValueError, InvalidTag) as erro:
        raise CopiaInvalida("A cópia foi alterada ou está danificada.") from erro
    if hashlib.sha256(conteudo).hexdigest() != cabecalho.get("sha256"):
        raise CopiaInvalida("A cópia foi alterada ou está danificada.")
    if len(conteudo) < 4:
        raise CopiaInvalida("A cópia está incompleta ou danificada.")
    (tamanho,) = struct.unpack(">I", conteudo[:4])
    try:
        manifesto = json.loads(conteudo[4 : 4 + tamanho].decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as erro:
        raise CopiaInvalida("A cópia está incompleta ou danificada.") from erro
    return cabecalho, manifesto, conteudo[4 + tamanho :]


def midia(corpo: bytes, item: dict) -> bytes | None:
    inicio, tamanho = item.get("inicio"), item.get("tamanho")
    if not (isinstance(inicio, int) and isinstance(tamanho, int)) or inicio < 0 or tamanho <= 0:
        return None
    if inicio + tamanho > len(corpo):
        return None
    return corpo[inicio : inicio + tamanho]


def criar(publica_pem: str, cabecalho: dict, manifesto: dict, midias: dict[str, bytes]) -> bytes:
    """Escreve uma cópia como o aplicativo a escreve. Usado nos testes."""
    corpo, itens = b"", []
    for id_, dados in midias.items():
        itens.append({"id": id_, "inicio": len(corpo), "tamanho": len(dados)})
        corpo += dados
    texto = json.dumps(manifesto | {"midias": itens}, ensure_ascii=False).encode()
    conteudo = struct.pack(">I", len(texto)) + texto + corpo
    chave, iv = AESGCM.generate_key(256), os.urandom(12)
    publica = serialization.load_pem_public_key(publica_pem.encode())
    cab = cabecalho | {
        "formato": FORMATO,
        "chave": _b64(publica.encrypt(chave, OAEP)),
        "iv": _b64(iv),
        "sha256": hashlib.sha256(conteudo).hexdigest(),
    }
    bruto = json.dumps(cab).encode()
    autenticados = MAGICO + struct.pack(">I", len(bruto)) + bruto
    return autenticados + AESGCM(chave).encrypt(iv, conteudo, autenticados)
