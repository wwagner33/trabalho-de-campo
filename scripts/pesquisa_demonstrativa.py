"""Pesquisa demonstrativa do Apêndice B do plano, no Supabase LOCAL, com dados fictícios.

Uso: python scripts/pesquisa_demonstrativa.py [--formularios 500] [--semente 2026]

Cria:
- a equipe: coordenação, duas pessoas pesquisadoras e seis da equipe de campo, todas fictícias e com a mesma senha
  (o administrador é o que já existe);
- a pesquisa, com Caucaia (100), Brejo Santo (50) e Maranguape (20) e o formulário de
  docs/pesquisa-demonstrativa/formulario.md (25 perguntas, todos os tipos);
- formulários sintéticos (500 por padrão) com relações conhecidas entre as variáveis, enviados pelo mesmo caminho do
  aplicativo de coleta (POST /coleta/sincronizar), cada pessoa do campo com o seu aparelho.

Só roda no banco local (dados fictícios até a Fase 6, P2). Carregar no projeto remoto é outro passo, que exige a
confirmação do coordenador.

Relações conhecidas, para conferir as análises (docs/pesquisa-demonstrativa/README.md):
  R1  a renda (q14) cresce com a escolaridade (q05);
  R2  a área (q07) cresce com a renda (q14);
  R3  quem ocupa o imóvel há mais tempo (q08) tem título (q10 = 1) com mais frequência;
  R4  o acesso à água (q15) depende do município;
  R5  os quatro itens de avaliação (q17 a q20) medem a mesma satisfação;
  R6  a renda não depende do sexo (q04);
  R7  a idade (q03) cresce com o tempo de ocupação (q08).

Padrão Construtor (*builder*; GAMMA et al., 1994): `respostas` monta um formulário de cada vez, sempre igual para a
mesma semente, separado do envio; o teste confere as relações sem depender do banco, e a carga usa a mesma função.
"""

import argparse
import json
import random
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

RAIZ = Path(__file__).resolve().parent.parent
FORMULARIO_MD = RAIZ / "docs" / "pesquisa-demonstrativa" / "formulario.md"
NOME = "Pesquisa Demonstrativa — Situação Fundiária de Imóveis Rurais (dados fictícios)"
FUSO = ZoneInfo("America/Fortaleza")
SENHA = "demonstracao-ficticia"  # só no banco local; não é segredo
CAUCAIA, BREJO_SANTO, MARANGUAPE, FORTALEZA = 2303709, 2302503, 2307700, 2304400
METAS = {CAUCAIA: 100, BREJO_SANTO: 50, MARANGUAPE: 20}
EQUIPE = [
    ("pesquisador", "Coordenação Demonstrativa", "demo.coordenacao"),
    ("pesquisador", "Pesquisadora Demonstrativa", "demo.pesquisadora"),
    ("pesquisador", "Pesquisador Demonstrativo", "demo.pesquisador"),
    *(("campo", f"Pessoa de Campo {k}", f"demo.campo{k}") for k in range(1, 7)),
]
ESCOLARIDADE = (0.15, 0.40, 0.35, 0.10)  # Nenhuma, Fundamental, Médio, Superior
AGUA = {  # R4: Rede pública, Poço ou cisterna, Carro-pipa, Sem acesso regular
    CAUCAIA: (0.60, 0.25, 0.10, 0.05),
    MARANGUAPE: (0.55, 0.30, 0.10, 0.05),
    BREJO_SANTO: (0.15, 0.45, 0.30, 0.10),
}
MOTIVOS = (
    "Processo de regularização em andamento.",
    "A família não tem os documentos pedidos.",
    "Herança ainda não dividida entre os herdeiros.",
    "Não sabia como pedir o título.",
)


def _escolha(r: random.Random, pesos: tuple[float, ...]) -> int:
    return r.choices(range(1, len(pesos) + 1), weights=pesos)[0]


def cpf_ficticio(i: int) -> str:
    """CPF com dígitos verificadores válidos, a partir de um número qualquer (dado fictício, só números)."""
    base = [int(d) for d in f"{(i * 7919 + 300000007) % 10**9:09d}"]
    for n in (10, 11):
        soma = sum(d * (n - k) for k, d in enumerate(base))
        base.append(0 if soma % 11 < 2 else 11 - soma % 11)
    return "".join(map(str, base))


def municipio_de(i: int) -> int:
    """Distribui os formulários na proporção das metas (100 : 50 : 20)."""
    resto = i % 17
    return CAUCAIA if resto < 10 else BREJO_SANTO if resto < 15 else MARANGUAPE


def respostas(i: int, r: random.Random, municipio: int, hoje: date) -> dict:
    """Respostas de um formulário fictício, com as relações R1 a R7."""
    escolaridade = _escolha(r, ESCOLARIDADE)
    tempo = r.randint(1, 60)
    titulo = 1 if r.random() < 0.15 + 0.7 * tempo / 60 else 2  # R3
    renda = max(0.0, round(900 + 650 * (escolaridade - 1) + r.gauss(0, 350), 2))  # R1 (e R6: sexo não entra)
    satisfacao = r.gauss(0, 1)  # R5: uma só satisfação por trás dos quatro itens
    x = {
        "q01": f"Pessoa Fictícia {i + 1:03d}",
        "q02": cpf_ficticio(i),
        "q03": min(99, 18 + tempo // 2 + r.randint(0, 40)),  # R7
        "q04": 3 if r.random() < 0.05 else r.choice((1, 2)),
        "q05": escolaridade,
        "q06": r.randint(1, 8),
        "q07": round(max(0.5, 2 + renda / 400 + r.gauss(0, 1.5)), 2),  # R2
        "q08": tempo,
        "q10": titulo,
        "q13": [k for k, p in ((1, 0.6), (2, 0.55), (3, 0.4), (4, 0.35)) if r.random() < p],
        "q15": _escolha(r, AGUA[municipio]),
        "q16": 1 if r.random() < 0.9 else 2,
        "q24": f"{r.randint(8, 17):02d}:{r.choice((0, 15, 30, 45)):02d}",
    }
    for k, variavel in enumerate(("q17", "q18", "q19", "q20")):
        x[variavel] = min(5, max(1, round(3 + 1.1 * satisfacao + r.gauss(0, 0.6) - 0.1 * k)))
    if r.random() < 0.92:  # o resto fica "Sem resposta"
        x["q14"] = renda
    if r.random() < 0.7:
        x["q09"] = (hoje - timedelta(days=r.randint(30, 1100))).isoformat()
    if titulo == 1:
        x["q11"] = max(1900, hoje.year - r.randint(0, tempo))
    else:
        x["q12"] = r.choice(MOTIVOS)
    if r.random() < 0.5:
        x["q25"] = r.choice(("Entrevista tranquila.", "Família receptiva.", "Chuva atrasou a visita."))
    return x


def _agora() -> datetime:
    return datetime.now(FUSO)


def _pontos(codigo: int, quantos: int, semente: int) -> list[dict]:
    """Pontos dentro do município, sorteados pelo PostGIS na malha do banco (sempre os mesmos para a semente)."""
    from app.banco import linhas, motor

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


class Pessoa:
    """Alguém da equipe com sessão no Supabase Auth local e, se pedido, um aparelho habilitado."""

    def __init__(self, http, email: str):
        import os

        import httpx2 as httpx

        r = httpx.post(
            f"{os.environ['SUPABASE_URL']}/auth/v1/token?grant_type=password",
            headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]},
            json={"email": email, "password": SENHA},
            timeout=30,
        )
        if r.status_code != 200:
            raise SystemExit(f"Não foi possível entrar como {email}: a conta existe com outra senha?")
        self.http, self.email = http, email
        self.cabecalhos = {"Authorization": f"Bearer {r.json()['access_token']}"}

    def ok(self, metodo: str, rota: str, corpo: dict | None = None):
        r = self.http.request(metodo, f"/api/v1{rota}", json=corpo, headers=self.cabecalhos)
        if not r.is_success:
            raise SystemExit(f"{metodo} {rota}: {r.status_code} {r.text}")
        return r.json() if r.content else None

    def aparelho(self) -> "Pessoa":
        d = self.ok("POST", "/coleta/dispositivos", {"nome": "Celular da demonstração", "plataforma": "android"})
        self.cabecalhos = self.cabecalhos | {"X-Aparelho": f"{d['id']}.{d['segredo']}"}
        return self


def _pessoa(http, perfil: str, nome: str, email: str) -> Pessoa:
    """Usa a conta, se já existir (o script pode rodar mais de uma vez), ou a cria pelo convite."""
    from app import convites
    from app.banco import linha, motor

    with motor().begin() as banco:
        if not linha(banco, "select 1 from usuario where email = :e", e=email):
            _, codigo = convites.convidar(banco, nome, email, None, perfil=perfil)
        else:
            codigo = None
    if codigo:
        http.post("/api/v1/acesso/definir-senha", json={"codigo": codigo, "senha": SENHA}).raise_for_status()
    return Pessoa(http, email)


def _envio(pid: str, municipio: int, gps: dict | None, quando: datetime, x: dict) -> dict:
    return {
        "id": str(uuid4()),
        "pesquisa_id": pid,
        "versao": 1,
        "iniciada_em": (quando - timedelta(minutes=25)).isoformat(),
        "finalizada_em": quando.isoformat(),
        "gps": None if gps is None else gps | {"precisao": 8.0, "em": quando.isoformat()},
        "revisoes": [
            {
                "id": str(uuid4()),
                "respostas": x,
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


def carregar(http, formularios: int = 500, semente: int = 2026) -> dict:
    """Cria a equipe e a pesquisa e envia os formulários. Devolve os e-mails, a pesquisa e as respostas enviadas."""
    from app.dominio import markdown_formulario

    r = random.Random(semente)  # noqa: S311 — sequência reprodutível de dados fictícios, não criptografia
    hoje = _agora().date()
    pessoas = [_pessoa(http, perfil, nome, f"{apelido}@exemplo.br") for perfil, nome, apelido in EQUIPE]
    coordenacao, pesquisadores, campo = pessoas[0], pessoas[1:3], pessoas[3:]

    pid = coordenacao.ok(
        "POST",
        "/pesquisas",
        {
            "nome": NOME,
            "descricao": "Demonstração do Apêndice B do plano. Todas as respostas são inventadas.",
            "inicio": str(hoje - timedelta(days=20)),
            "fim": str(hoje + timedelta(days=10)),
            "municipios": [{"codigo": c, "meta": m} for c, m in METAS.items()],
        },
    )["id"]
    for p in pesquisadores:
        coordenacao.ok("POST", f"/pesquisas/{pid}/membros", {"email": p.email, "papel": "pesquisador"})
    for p in campo:
        coordenacao.ok("POST", f"/pesquisas/{pid}/membros", {"email": p.email, "papel": "campo"})
    formulario, problemas = markdown_formulario.importar(FORMULARIO_MD.read_text(encoding="utf-8"))
    if problemas:
        raise SystemExit(f"O formulário demonstrativo tem problemas: {problemas}")
    revisao = coordenacao.ok("GET", f"/pesquisas/{pid}/formulario")["revisao"]
    corpo = {"formulario": formulario, "revisao": revisao}
    revisao = coordenacao.ok("PUT", f"/pesquisas/{pid}/formulario", corpo)["revisao"]
    coordenacao.ok("POST", f"/pesquisas/{pid}/formulario/publicar", {"revisao": revisao})
    coordenacao.ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})

    planos = [municipio_de(i) for i in range(formularios)]
    pontos = {c: iter(_pontos(c, planos.count(c), semente)) for c in METAS}
    fora = iter(_pontos(FORTALEZA, formularios, semente))
    lotes: list[list[dict]] = [[] for _ in campo]
    enviadas = []
    for i, municipio in enumerate(planos):
        x = respostas(i, r, municipio, hoje)
        gps = next(pontos[municipio])
        if i % 50 == 7:  # sinal de qualidade: ponto fora do município informado
            gps = next(fora)
        elif i % 50 == 31:  # sinal de qualidade: sem localização
            gps = None
        dia = r.randint(0, 19)
        quando = datetime.combine(hoje - timedelta(days=dia), datetime.min.time(), FUSO) + timedelta(
            hours=r.randint(7, 16), minutes=r.randint(0, 59)
        )
        quando = min(quando, _agora() - timedelta(minutes=5))
        lotes[i % len(campo)].append(_envio(pid, municipio, gps, quando, x))
        enviadas.append({"municipio": municipio} | x)
    for pessoa, lote in zip(campo, lotes, strict=True):
        pessoa.aparelho()
        for k in range(0, len(lote), 50):
            corpo = {"envios": lote[k : k + 50], "relatorios": [], "relogio": _agora().isoformat()}
            situacoes = {e["situacao"] for e in pessoa.ok("POST", "/coleta/sincronizar", corpo)["envios"]}
            if situacoes != {"aceito"}:
                raise SystemExit(f"Envio recusado: {situacoes}")
    return {
        "pesquisa": pid,
        "coordenacao": coordenacao.email,
        "pesquisadores": [p.email for p in pesquisadores],
        "campo": [p.email for p in campo],
        "senha": SENHA,
        "respostas": enviadas,
    }


def principal() -> None:
    argumentos = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    argumentos.add_argument("--formularios", type=int, default=500)
    argumentos.add_argument("--semente", type=int, default=2026)
    argumentos.add_argument("--site", default="http://localhost:3000")
    argumentos.add_argument("--json", action="store_true", help="só a pesquisa e a conta da coordenação, em JSON")
    a = argumentos.parse_args()

    sys.path.insert(0, str(RAIZ / "backend"))
    import os

    from dotenv import load_dotenv

    load_dotenv(RAIZ / ".env.local")
    if not any(h in os.environ.get("DATABASE_URL", "") for h in ("127.0.0.1", "localhost")):
        raise SystemExit("Só no banco local: carregar no projeto remoto exige a confirmação do coordenador.")
    from fastapi.testclient import TestClient

    from main import app

    with TestClient(app) as http:
        d = carregar(http, a.formularios, a.semente)
    if a.json:  # para o teste de desempenho (frontend/tests/e2e/desempenho.spec.ts)
        print(json.dumps({"pesquisa": d["pesquisa"], "coordenacao": d["coordenacao"], "senha": d["senha"]}))
        return
    print(f"Pesquisa: {a.site.rstrip('/')}/pesquisas/{d['pesquisa']}")
    print(f"{len(d['respostas'])} formulários fictícios enviados por {len(d['campo'])} pessoas de campo.")
    print(f"Senha de todas as contas: {d['senha']}")
    for rotulo, emails in (
        ("Coordenação", [d["coordenacao"]]),
        ("Pesquisadores", d["pesquisadores"]),
        ("Campo", d["campo"]),
    ):
        print(f"{rotulo}: {', '.join(emails)}")


if __name__ == "__main__":
    principal()
