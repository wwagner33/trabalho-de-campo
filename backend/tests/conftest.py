import os
import secrets
from pathlib import Path

import httpx2 as httpx
import pytest
from dotenv import load_dotenv
from fastapi.testclient import TestClient

load_dotenv(Path(__file__).resolve().parents[2] / ".env.local")

from main import app  # noqa: E402

SENHA = "senha-ficticia-de-teste"
VARIAVEIS = ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "DATABASE_URL", "CHAVE_CIFRA_PESQUISAS")


@pytest.fixture
def cliente() -> TestClient:
    return TestClient(app)


class Pessoa:
    """Alguém com conta, sessão real no Supabase Auth local e atalhos para chamar a API."""

    def __init__(self, http: TestClient, usuario_id: str, email: str):
        self.http, self.id, self.email = http, usuario_id, email
        self.token = entrar(email)

    def chamar(self, metodo: str, rota: str, corpo: dict | None = None):
        return self.http.request(
            metodo, f"/api/v1{rota}", json=corpo, headers={"Authorization": f"Bearer {self.token}"}
        )

    def ok(self, metodo: str, rota: str, corpo: dict | None = None):
        r = self.chamar(metodo, rota, corpo)
        assert r.is_success, f"{metodo} {rota}: {r.status_code} {r.text}"
        return r.json() if r.content else None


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
def fabrica():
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

    http = TestClient(app)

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
