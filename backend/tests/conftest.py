import copy
import os
import secrets
from collections.abc import Iterator
from pathlib import Path

import httpx2 as httpx
import pytest
from dotenv import load_dotenv
from fastapi.testclient import TestClient

load_dotenv(Path(__file__).resolve().parents[2] / ".env.local")

from main import app  # noqa: E402

SENHA = "senha-ficticia-de-teste"
VARIAVEIS = (
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "DATABASE_URL",
    "CHAVE_CIFRA_PESQUISAS",
    "CHAVE_PSEUDONIMIZACAO",
)


@pytest.fixture(scope="session")
def http() -> Iterator[TestClient]:
    """Um só laço de eventos para a sessão inteira.

    Sem o `with`, o TestClient cria um laço asyncio a cada pedido, e cada laço abre um par de sockets. No Windows, que
    não tem `socketpair` nativo, o Python o emula com uma conexão TCP local, que às vezes se perde nesta máquina: o
    teste travava em `accept()` ou à espera do laço. No Linux (CI e Vercel) o par é nativo e o problema não ocorre.
    """
    with TestClient(app) as c:
        yield c


@pytest.fixture
def cliente(http) -> TestClient:
    return http


class Pessoa:
    """Alguém com conta, sessão real no Supabase Auth local e atalhos para chamar a API."""

    def __init__(self, http: TestClient, usuario_id: str, email: str):
        self.http, self.id, self.email = http, usuario_id, email
        self.token = entrar(email)
        self.cabecalhos: dict[str, str] = {}

    def chamar(self, metodo: str, rota: str, corpo: dict | None = None):
        return self.http.request(
            metodo, f"/api/v1{rota}", json=corpo, headers={"Authorization": f"Bearer {self.token}"} | self.cabecalhos
        )

    def com_aparelho(self, nome: str = "Celular de teste") -> "Pessoa":
        """Cópia desta pessoa (mesma sessão) com um aparelho habilitado, como o aplicativo de coleta."""
        d = self.ok("POST", "/coleta/dispositivos", {"nome": nome, "plataforma": "android"})
        outra = copy.copy(self)
        outra.cabecalhos = {"X-Aparelho": f"{d['id']}.{d['segredo']}"}
        outra.aparelho = d
        return outra

    def ok(self, metodo: str, rota: str, corpo: dict | None = None):
        r = self.chamar(metodo, rota, corpo)
        assert r.is_success, f"{metodo} {rota}: {r.status_code} {r.text}"
        return r.json() if r.content else None


# Formulário fictício mínimo e válido: q02 só aparece se q01 = 1 (Sim).
FORMULARIO = {
    "titulo": "Formulário fictício",
    "secoes": [
        {
            "titulo": "Imóvel",
            "perguntas": [
                {
                    "variavel": "q01",
                    "enunciado": "Possui título?",
                    "tipo": "escolha_unica",
                    "obrigatoria": True,
                    "opcoes": [{"valor": 1, "rotulo": "Sim"}, {"valor": 2, "rotulo": "Não"}],
                },
                {
                    "variavel": "q02",
                    "enunciado": "Ano do título",
                    "tipo": "inteiro",
                    "min": 1900,
                    "max": 2027,
                    "se": {"var": "q01", "op": "=", "valor": 1},
                },
            ],
        }
    ],
}


def salvar_formulario(pessoa: "Pessoa", pesquisa: str, f: dict = FORMULARIO) -> int:
    """Grava o rascunho a partir da revisão atual e devolve a nova revisão."""
    revisao = pessoa.ok("GET", f"{pesquisa}/formulario")["revisao"]
    return pessoa.ok("PUT", f"{pesquisa}/formulario", {"formulario": f, "revisao": revisao})["revisao"]


def publicar_formulario(pessoa: "Pessoa", pesquisa: str, f: dict = FORMULARIO) -> int:
    revisao = salvar_formulario(pessoa, pesquisa, f)
    return pessoa.ok("POST", f"{pesquisa}/formulario/publicar", {"revisao": revisao})["versao"]


def pedir_token(email: str, senha: str = SENHA):
    return httpx.post(
        f"{os.environ['SUPABASE_URL']}/auth/v1/token?grant_type=password",
        headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]},
        json={"email": email, "password": senha},
        timeout=20,
    )


def entrar(email: str, senha: str = SENHA) -> str:
    r = pedir_token(email, senha)
    assert r.is_success, r.text
    return r.json()["access_token"]


def email_novo(rotulo: str = "pessoa") -> str:
    return f"{rotulo}-{secrets.token_hex(5)}@exemplo.br"


@pytest.fixture(scope="session")
def fabrica(http):
    """Cria pessoas pelo mesmo caminho da aplicação: convite, link e senha. Exige o Supabase LOCAL."""
    faltam = [v for v in VARIAVEIS if not os.environ.get(v)]
    if faltam:
        if os.environ.get("CI"):
            pytest.fail(f"Variáveis ausentes na CI: {faltam}")
        pytest.skip("Supabase local não configurado (scripts/preparar_local.py)")
    if not any(h in os.environ["DATABASE_URL"] for h in ("127.0.0.1", "localhost")):
        pytest.fail("Os testes gravam dados: só rodam no banco local.")

    from app import convites
    from app.banco import motor

    def criar(perfil: str = "campo", nome: str = "Pessoa Fictícia") -> Pessoa:
        email = email_novo(perfil)
        with motor().begin() as banco:
            usuario_id, codigo = convites.convidar(banco, nome, email, None, perfil=perfil)
        r = http.post("/api/v1/acesso/definir-senha", json={"codigo": codigo, "senha": SENHA})
        assert r.is_success, r.text
        return Pessoa(http, usuario_id, email)

    return criar


@pytest.fixture(scope="session")
def admin(fabrica):
    return fabrica("administrador")


@pytest.fixture(scope="session")
def pesquisadora(fabrica):
    return fabrica("pesquisador")


@pytest.fixture(scope="session")
def campo(fabrica):
    return fabrica("campo")
