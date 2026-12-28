"""Dados fictícios no Supabase LOCAL para monitoramento.spec.ts (critérios de aceite da Fase 4).

    preparar         duas pesquisas em coleta e imprime JSON:
                     - 170 formulários (90 em Caucaia, 50 em Brejo Santo, 30 em Maranguape), um deles declarado em
                       Caucaia com o GPS em Fortaleza, e o aparelho da Ana informando 3 formulários à espera;
                     - 500 formulários espalhados por 25 municípios, para medir a fluidez do mapa.
    enviar PID EMAIL um formulário a mais em Maranguape, enviado por EMAIL por um aparelho novo

Os formulários passam pelo mesmo caminho do aplicativo de coleta (POST /coleta/sincronizar), com aparelho habilitado.
"""

import json
import os
import secrets
import sys
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

RAIZ = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RAIZ / "backend"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(RAIZ / ".env.local")
if not any(h in os.environ["DATABASE_URL"] for h in ("127.0.0.1", "localhost")):
    raise SystemExit("Só no banco local.")

from app.banco import linhas, motor  # noqa: E402

SENHA = "senha-ficticia-de-campo"
FUSO = ZoneInfo("America/Fortaleza")
CAUCAIA, BREJO_SANTO, MARANGUAPE, FORTALEZA = 2303709, 2302503, 2307700, 2304400
FORMULARIO = {
    "titulo": "Formulário fictício de monitoramento",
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
                }
            ],
        }
    ],
}


def agora() -> datetime:
    return datetime.now(FUSO)


def pontos_em(codigo: int, quantos: int, semente: int = 1) -> list[dict]:
    """Pontos dentro do município, sorteados pelo PostGIS na própria malha do banco (sempre os mesmos)."""
    with motor().connect() as banco:
        return linhas(
            banco,
            "select extensions.st_y(p.geom) as latitude, extensions.st_x(p.geom) as longitude"
            " from municipio m, lateral extensions.st_dump(extensions.st_generatepoints(m.geom, :n, :s)) p"
            " where m.codigo = :c",
            c=codigo,
            n=quantos,
            s=semente,
        )


def formulario(pid: str, municipio: int, gps: dict, quando: datetime) -> dict:
    return {
        "id": str(uuid4()),
        "pesquisa_id": pid,
        "versao": 1,
        "iniciada_em": (quando - timedelta(minutes=10)).isoformat(),
        "finalizada_em": quando.isoformat(),
        "gps": gps | {"precisao": 12.5, "em": quando.isoformat()},
        "revisoes": [
            {
                "id": str(uuid4()),
                "respostas": {"q01": 2},
                "comentario": "",
                "municipio": municipio,
                "localidade": "Sítio Fictício",
                "motivo": None,
                "base_id": None,
                "criada_em": quando.isoformat(),
            }
        ],
        "midias": [],
    }


class Sessao:
    """Uma pessoa com sessão real no Supabase Auth local; com `aparelho()`, também com um aparelho habilitado."""

    def __init__(self, http, email: str):
        import httpx2 as httpx

        r = httpx.post(
            f"{os.environ['SUPABASE_URL']}/auth/v1/token?grant_type=password",
            headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]},
            json={"email": email, "password": SENHA},
            timeout=30,
        )
        r.raise_for_status()
        self.http, self.email = http, email
        self.cabecalhos = {"Authorization": f"Bearer {r.json()['access_token']}"}

    def ok(self, metodo: str, rota: str, corpo: dict | None = None):
        r = self.http.request(metodo, f"/api/v1{rota}", json=corpo, headers=self.cabecalhos)
        assert r.is_success, f"{metodo} {rota}: {r.status_code} {r.text}"
        return r.json() if r.content else None

    def aparelho(self) -> "Sessao":
        d = self.ok("POST", "/coleta/dispositivos", {"nome": "Celular fictício", "plataforma": "android"})
        self.cabecalhos = self.cabecalhos | {"X-Aparelho": f"{d['id']}.{d['segredo']}"}
        return self

    def enviar(self, formularios: list[dict]) -> None:
        for i in range(0, len(formularios), 50):
            lote = {"envios": formularios[i : i + 50], "relatorios": [], "relogio": agora().isoformat()}
            situacoes = {e["situacao"] for e in self.ok("POST", "/coleta/sincronizar", lote)["envios"]}
            assert situacoes == {"aceito"}, situacoes


def pessoa(http, perfil: str, nome: str) -> Sessao:
    from app import convites

    email = f"{perfil}-{secrets.token_hex(5)}@exemplo.br"
    with motor().begin() as banco:
        _, codigo = convites.convidar(banco, nome, email, None, perfil=perfil)
    http.post("/api/v1/acesso/definir-senha", json={"codigo": codigo, "senha": SENHA}).raise_for_status()
    return Sessao(http, email)


def pesquisa_em_coleta(coordenacao: Sessao, nome: str, metas: dict[int, int], equipe: list[Sessao]) -> str:
    hoje = agora().date()
    pid = coordenacao.ok(
        "POST",
        "/pesquisas",
        {
            "nome": nome,
            "descricao": "",
            "inicio": str(hoje - timedelta(days=5)),
            "fim": str(hoje + timedelta(days=30)),
            "municipios": [{"codigo": c, "meta": m} for c, m in metas.items()],
        },
    )["id"]
    for membro in equipe:
        coordenacao.ok("POST", f"/pesquisas/{pid}/membros", {"email": membro.email, "papel": "campo"})
    revisao = coordenacao.ok("GET", f"/pesquisas/{pid}/formulario")["revisao"]
    revisao = coordenacao.ok("PUT", f"/pesquisas/{pid}/formulario", {"formulario": FORMULARIO, "revisao": revisao})[
        "revisao"
    ]
    coordenacao.ok("POST", f"/pesquisas/{pid}/formulario/publicar", {"revisao": revisao})
    coordenacao.ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})
    return pid


def preparar() -> dict:
    from fastapi.testclient import TestClient

    from main import app

    with TestClient(app) as http:
        coordenacao = pessoa(http, "pesquisador", "Coordenadora Fictícia")
        ana = pessoa(http, "campo", "Ana Fictícia")
        bia = pessoa(http, "campo", "Bia Fictícia")

        # 170 formulários: 90 + 50 + 30, nos últimos três dias, metade de cada pessoa.
        pid = pesquisa_em_coleta(
            coordenacao,
            "Pesquisa fictícia de monitoramento",
            {CAUCAIA: 100, BREJO_SANTO: 50, MARANGUAPE: 20},
            [ana, bia],
        )
        plano = [CAUCAIA] * 90 + [BREJO_SANTO] * 50 + [MARANGUAPE] * 30
        sorteio = {c: iter(pontos_em(c, plano.count(c))) for c in set(plano)}
        envios: dict[str, list[dict]] = {"ana": [], "bia": []}
        for i, codigo in enumerate(plano):
            gps = next(sorteio[codigo])
            # Um dos formulários de Caucaia tem o GPS no meio de Fortaleza.
            if i == 0:
                gps = pontos_em(FORTALEZA, 1)[0]
            quando = agora() - timedelta(days=i % 3, minutes=i)
            envios["ana" if i % 2 == 0 else "bia"].append(formulario(pid, codigo, gps, quando))
        ana.aparelho().enviar(envios["ana"])
        bia.aparelho().enviar(envios["bia"])
        pendencias = {"pesquisas": [{"pesquisa_id": pid, "formularios": 3, "relatorios": 0}]}
        ana.ok("POST", "/coleta/aparelho/pendencias", pendencias)

        # 500 formulários em 25 municípios (os de menor código), para a fluidez do mapa.
        with motor().connect() as banco:
            codigos = [m["codigo"] for m in linhas(banco, "select codigo from municipio order by codigo limit 25")]
        grande = pesquisa_em_coleta(coordenacao, "Pesquisa fictícia com 500 pontos", dict.fromkeys(codigos, 20), [ana])
        muitos = [
            formulario(grande, c, gps, agora() - timedelta(days=i % 5, minutes=n))
            for n, c in enumerate(codigos)
            for i, gps in enumerate(pontos_em(c, 20, semente=n + 1))
        ]
        ana.enviar(muitos)
    return {
        "pesquisa": pid,
        "grande": grande,
        "coordenacao": coordenacao.email,
        "campo": ana.email,
        "outra": bia.email,
        "senha": SENHA,
    }


def enviar(pid: str, email: str) -> dict:
    from fastapi.testclient import TestClient

    from main import app

    with TestClient(app) as http:
        gps = pontos_em(MARANGUAPE, 1, semente=99)[0]
        Sessao(http, email).aparelho().enviar([formulario(pid, MARANGUAPE, gps, agora())])
    return {"ok": True}


if __name__ == "__main__":
    comando, *argumentos = sys.argv[1:]
    print(json.dumps({"preparar": preparar, "enviar": enviar}[comando](*argumentos), default=str))
