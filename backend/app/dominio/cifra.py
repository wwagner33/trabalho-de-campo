"""Par de chaves de cada pesquisa (decisão D24).

A chave pública segue para os aparelhos. A privada fica no servidor, cifrada com AES-256-GCM e um segredo da
aplicação (CHAVE_CIFRA_PESQUISAS). O identificador da pesquisa entra como dado autenticado: uma chave privada
copiada para outra pesquisa não abre.
"""

import base64
import binascii
import os

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

BITS = 3072
TAMANHO_NONCE = 12


def ler_segredo(texto: str) -> bytes:
    try:
        segredo = base64.b64decode(texto, altchars=b"-_", validate=True)
    except (binascii.Error, ValueError) as erro:
        raise ValueError("CHAVE_CIFRA_PESQUISAS deve estar em base64.") from erro
    if len(segredo) != 32:
        raise ValueError("CHAVE_CIFRA_PESQUISAS deve ter 32 bytes.")
    return segredo


def gerar_par(segredo: bytes, pesquisa_id: str) -> tuple[str, bytes]:
    """Devolve a chave pública (PEM) e a privada cifrada (nonce + texto cifrado)."""
    privada = rsa.generate_private_key(public_exponent=65537, key_size=BITS)
    publica = privada.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    der = privada.private_bytes(
        serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    nonce = os.urandom(TAMANHO_NONCE)
    return publica.decode(), nonce + AESGCM(segredo).encrypt(nonce, der, pesquisa_id.encode())


def abrir_privada(segredo: bytes, pesquisa_id: str, cifrada: bytes) -> rsa.RSAPrivateKey:
    der = AESGCM(segredo).decrypt(cifrada[:TAMANHO_NONCE], cifrada[TAMANHO_NONCE:], pesquisa_id.encode())
    return serialization.load_der_private_key(der, password=None)
