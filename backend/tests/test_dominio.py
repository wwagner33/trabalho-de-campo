import base64
import itertools

import pytest
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

from app.dominio import cifra, permissoes

SEGREDO = bytes(range(32))


def test_par_de_chaves_abre_o_que_a_publica_cifrou():
    publica, cifrada = cifra.gerar_par(SEGREDO, "pesquisa-a")
    chave = serialization.load_pem_public_key(publica.encode())
    assert chave.key_size == 3072
    oaep = padding.OAEP(padding.MGF1(hashes.SHA256()), hashes.SHA256(), None)
    assert (
        cifra.abrir_privada(SEGREDO, "pesquisa-a", cifrada).decrypt(chave.encrypt(b"chave do arquivo", oaep), oaep)
        == b"chave do arquivo"
    )
    with pytest.raises(InvalidTag):
        cifra.abrir_privada(SEGREDO, "pesquisa-b", cifrada)
    with pytest.raises(InvalidTag):
        cifra.abrir_privada(bytes(32), "pesquisa-a", cifrada)


@pytest.mark.parametrize("texto", ["curta", "!!!", base64.b64encode(bytes(31)).decode()])
def test_segredo_invalido_e_recusado(texto):
    with pytest.raises(ValueError):
        cifra.ler_segredo(texto)


def test_somente_mudancas_previstas():
    situacoes = ("rascunho", "em_coleta", "encerrada", "arquivada")
    permitidas = {p for p in itertools.product(situacoes, repeat=2) if permissoes.pode_mudar(*p)}
    assert permitidas == {("rascunho", "em_coleta"), ("em_coleta", "encerrada"), ("encerrada", "arquivada")}
