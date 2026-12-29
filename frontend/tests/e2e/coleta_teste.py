"""Dados fictícios no Supabase LOCAL para coleta-app.spec.ts.

    preparar               pesquisa em coleta (Caucaia e Maranguape), coordenação e equipe de campo; imprime JSON
    periodo PID INICIO FIM muda as datas da pesquisa (AAAA-MM-DD)
    contar PID             formulários, revisões e arquivos recebidos pelo servidor; imprime JSON
"""

import json
import os
import secrets
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

RAIZ = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RAIZ / "backend"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(RAIZ / ".env.local")
if not any(h in os.environ["DATABASE_URL"] for h in ("127.0.0.1", "localhost")):
    raise SystemExit("Só no banco local.")

from app.banco import executar, linha, motor  # noqa: E402

SENHA = "senha-ficticia-de-campo"
CAUCAIA, MARANGUAPE = 2303709, 2307700
FORMULARIO = {
    "titulo": "Formulário fictício de campo",
    "descricao": "",
    "secoes": [
        {
            "titulo": "Imóvel",
            "perguntas": [
                {
                    "variavel": "q01",
                    "enunciado": "Possui título do imóvel?",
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
                {"variavel": "q03", "enunciado": "Foto da frente do imóvel", "tipo": "imagem", "obrigatoria": True},
                {"variavel": "q04", "enunciado": "Nome de quem respondeu", "tipo": "texto_curto", "sensivel": "hash"},
                {"variavel": "q05", "enunciado": "Vídeo do acesso", "tipo": "video"},
            ],
        }
    ],
}


def preparar() -> dict:
    import httpx2 as httpx
    from fastapi.testclient import TestClient

    from app import convites
    from main import app

    hoje = datetime.now(ZoneInfo("America/Fortaleza")).date()
    with TestClient(app) as http:

        def pessoa(perfil: str, nome: str) -> tuple[str, str]:
            email = f"{perfil}-{secrets.token_hex(5)}@exemplo.br"
            with motor().begin() as banco:
                _, codigo = convites.convidar(banco, nome, email, None, perfil=perfil)
            http.post("/api/v1/acesso/definir-senha", json={"codigo": codigo, "senha": SENHA}).raise_for_status()
            r = httpx.post(
                f"{os.environ['SUPABASE_URL']}/auth/v1/token?grant_type=password",
                headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]},
                json={"email": email, "password": SENHA},
                timeout=30,
            )
            r.raise_for_status()
            return email, r.json()["access_token"]

        coordenacao, token = pessoa("pesquisador", "Coordenadora Fictícia")
        campo, _ = pessoa("campo", "Joana Fictícia")

        def ok(metodo: str, rota: str, corpo: dict | None = None):
            r = http.request(metodo, f"/api/v1{rota}", json=corpo, headers={"Authorization": f"Bearer {token}"})
            assert r.is_success, f"{metodo} {rota}: {r.status_code} {r.text}"
            return r.json() if r.content else None

        pid = ok(
            "POST",
            "/pesquisas",
            {
                "nome": "Pesquisa fictícia de campo",
                "descricao": "",
                "inicio": str(hoje - timedelta(days=2)),
                "fim": str(hoje + timedelta(days=30)),
                "municipios": [{"codigo": CAUCAIA, "meta": 100}, {"codigo": MARANGUAPE, "meta": 20}],
            },
        )["id"]
        ok("POST", f"/pesquisas/{pid}/membros", {"email": campo, "papel": "campo"})
        revisao = ok("GET", f"/pesquisas/{pid}/formulario")["revisao"]
        revisao = ok("PUT", f"/pesquisas/{pid}/formulario", {"formulario": FORMULARIO, "revisao": revisao})["revisao"]
        ok("POST", f"/pesquisas/{pid}/formulario/publicar", {"revisao": revisao})
        ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})
    return {"pesquisa": pid, "coordenacao": coordenacao, "campo": campo, "senha": SENHA}


def periodo(pid: str, inicio: str, fim: str) -> dict:
    with motor().begin() as banco:
        executar(banco, "update pesquisa set inicio = :i, fim = :f where id = :p", i=inicio, f=fim, p=pid)
    return {"ok": True}


def contar(pid: str) -> dict:
    with motor().connect() as banco:
        return linha(
            banco,
            """
            select (select count(*) from submissao where pesquisa_id = :p) as formularios,
                   (select count(*) from submissao_revisao r join submissao s on s.id = r.submissao_id
                     where s.pesquisa_id = :p) as revisoes,
                   (select count(*) from midia m join submissao s on s.id = m.submissao_id
                     where s.pesquisa_id = :p and m.confirmada_em is not null) as arquivos,
                   (select count(*) from submissao where pesquisa_id = :p and origem = 'copia') as da_copia
            """,
            p=pid,
        )


if __name__ == "__main__":
    comando, *argumentos = sys.argv[1:]
    print(json.dumps({"preparar": preparar, "periodo": periodo, "contar": contar}[comando](*argumentos), default=str))
