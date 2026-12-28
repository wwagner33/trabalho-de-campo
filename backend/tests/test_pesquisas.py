"""Pesquisas, metas, situações e a matriz de permissões da seção 5.6 do plano, rota por rota."""

from datetime import date, timedelta
from uuid import uuid4

import pytest

from app.banco import executar, linha, motor
from tests.conftest import FORMULARIO, Pessoa, email_novo, publicar_formulario, salvar_formulario

CAUCAIA, BREJO_SANTO, MARANGUAPE = 2303709, 2302503, 2307700
METAS = [{"codigo": CAUCAIA, "meta": 100}, {"codigo": BREJO_SANTO, "meta": 50}, {"codigo": MARANGUAPE, "meta": 20}]


def dados(**mudancas) -> dict:
    hoje = date.today()
    return {
        "nome": "Pesquisa fictícia",
        "descricao": "",
        "inicio": str(hoje - timedelta(days=2)),
        "fim": str(hoje + timedelta(days=30)),
    } | mudancas


def nova(pessoa, municipios=METAS, **mudancas) -> str:
    return pessoa.ok("POST", "/pesquisas", dados(**mudancas) | {"municipios": municipios})["id"]


def test_municipios_do_ibge(campo):
    lista = campo.ok("GET", "/municipios")
    assert len(lista) == 184
    assert {"codigo": CAUCAIA, "nome": "Caucaia"} in lista
    with motor().connect() as banco:
        r = linha(
            banco,
            """
            select count(*) filter (where not extensions.st_isvalid(geom)) as invalidos,
                   sum(extensions.st_area(geom::extensions.geography)) / 1e6 as km2
            from municipio
            """,
        )
        assert r["invalidos"] == 0
        assert r["km2"] == pytest.approx(148_900, rel=0.02)  # área do Ceará, em km²
        # Um ponto no centro da cidade cai no município esperado (base da conferência da Fase 4).
        achado = linha(
            banco,
            "select nome from municipio where extensions.st_contains(geom,"
            " extensions.st_setsrid(extensions.st_makepoint(-38.6531, -3.7361), 4326))",
        )
        assert achado["nome"] == "Caucaia"


def test_meta_total_do_exemplo_e_170(pesquisadora):
    pesquisa = pesquisadora.ok("GET", f"/pesquisas/{nova(pesquisadora)}")
    assert pesquisa["meta_total"] == 170
    assert [(m["nome"], m["meta"]) for m in pesquisa["municipios"]] == [
        ("Brejo Santo", 50),
        ("Caucaia", 100),
        ("Maranguape", 20),
    ]
    assert pesquisa["situacao"] == "rascunho" and pesquisa["papel"] == "coordenador"
    assert pesquisa["chave_publica"].startswith("-----BEGIN PUBLIC KEY-----")
    resumo = next(p for p in pesquisadora.ok("GET", "/pesquisas") if p["id"] == pesquisa["id"])
    assert (resumo["municipios"], resumo["meta_total"]) == (3, 170)


@pytest.mark.parametrize(
    ("mudanca", "trecho"),
    [
        ({"fim": "2020-01-01"}, "fim do período"),
        ({"municipios": [METAS[0], METAS[0]]}, "repetido"),
        ({"municipios": [{"codigo": 3550308, "meta": 1}]}, "Ceará"),
        ({"municipios": [{"codigo": CAUCAIA, "meta": 0}]}, "meta"),
        ({"nome": "  "}, "nome"),
    ],
)
def test_dados_invalidos_sao_recusados(pesquisadora, mudanca, trecho):
    r = pesquisadora.chamar("POST", "/pesquisas", dados() | {"municipios": METAS} | mudanca)
    assert r.status_code == 422
    assert trecho in r.json()["detail"]


def test_ciclo_de_situacoes(pesquisadora):
    p = f"/pesquisas/{nova(pesquisadora, municipios=[])}"

    def mudar(situacao):
        return pesquisadora.chamar("POST", f"{p}/situacao", {"situacao": situacao}).status_code

    assert mudar("em_coleta") == 409  # sem município
    pesquisadora.ok("PUT", f"{p}/municipios", {"municipios": METAS})
    assert mudar("arquivada") == 409
    r = pesquisadora.chamar("POST", f"{p}/situacao", {"situacao": "em_coleta"})
    assert (r.status_code, r.json()["detail"]) == (409, "Publique o formulário antes de iniciar a coleta.")
    publicar_formulario(pesquisadora, p)
    assert mudar("em_coleta") == 200
    assert pesquisadora.chamar("DELETE", p).status_code == 409
    assert pesquisadora.chamar("PUT", f"{p}/municipios", {"municipios": []}).status_code == 409
    assert mudar("encerrada") == 200
    assert pesquisadora.chamar("PATCH", p, dados()).status_code == 409
    assert mudar("arquivada") == 200
    assert pesquisadora.ok("GET", p)["situacao"] == "arquivada"


def test_fim_do_periodo_encerra_e_pode_ser_prorrogado(pesquisadora):
    p = f"/pesquisas/{nova(pesquisadora)}"
    publicar_formulario(pesquisadora, p)
    pesquisadora.ok("POST", f"{p}/situacao", {"situacao": "em_coleta"})
    # Dois dias de folga: o teste não depende do fuso do computador.
    pesquisadora.ok("PATCH", p, dados(inicio="2026-01-01", fim=str(date.today() - timedelta(days=2))))
    vencida = pesquisadora.ok("GET", p)
    assert (vencida["situacao"], vencida["editavel"]) == ("encerrada", True)
    pesquisadora.ok("PATCH", p, dados())
    assert pesquisadora.ok("GET", p)["situacao"] == "em_coleta"


def test_excluir_rascunho(pesquisadora):
    p = f"/pesquisas/{nova(pesquisadora)}"
    pesquisadora.ok("DELETE", p)
    assert pesquisadora.chamar("GET", p).status_code == 404


def test_equipe_convite_pela_coordenacao(pesquisadora, admin, fabrica, cliente):
    p = f"/pesquisas/{nova(pesquisadora)}"
    email = email_novo()
    assert pesquisadora.chamar("POST", f"{p}/membros", {"email": email, "papel": "campo"}).status_code == 422
    convite = pesquisadora.ok("POST", f"{p}/membros", {"email": email, "papel": "campo", "nome": "Nova Fictícia"})
    assert convite["codigo"]
    link = f"{p}/membros/{convite['usuario_id']}/link"
    novo = pesquisadora.ok("POST", link)
    assert cliente.post("/api/v1/acesso/consultar", json={"codigo": convite["codigo"]}).status_code == 410
    # Se a administração refez o link, a coordenação não pode mais tomá-lo para si.
    admin.ok("POST", f"/admin/usuarios/{convite['usuario_id']}/link")
    assert pesquisadora.chamar("POST", link).status_code == 409
    assert novo["codigo"] != convite["codigo"]

    existente = fabrica()
    inclusao = pesquisadora.ok("POST", f"{p}/membros", {"email": existente.email, "papel": "pesquisador"})
    assert inclusao["codigo"] is None
    # Quem já tem conta ativa nunca recebe link por este caminho: seria uma forma de tomar a conta.
    assert pesquisadora.chamar("POST", f"{p}/membros/{existente.id}/link").status_code == 409


def test_sempre_resta_um_coordenador(pesquisadora, fabrica):
    p = f"/pesquisas/{nova(pesquisadora)}"
    eu = f"{p}/membros/{pesquisadora.id}"
    assert pesquisadora.chamar("DELETE", eu).status_code == 409
    assert pesquisadora.chamar("PATCH", eu, {"papel": "campo"}).status_code == 409
    outra = fabrica()
    pesquisadora.ok("POST", f"{p}/membros", {"email": outra.email, "papel": "coordenador"})
    pesquisadora.ok("DELETE", eu)
    assert pesquisadora.chamar("GET", p).status_code == 404


# ------------------------------------------------------------------------------------------ matriz de permissões


@pytest.fixture(scope="module")
def papeis(pesquisadora, admin, fabrica) -> dict[str, Pessoa]:
    return {
        "coordenador": pesquisadora,
        "pesquisador": fabrica(),
        "campo": fabrica(),
        "de_fora": fabrica("pesquisador"),
        "administrador": admin,
    }


FREQUENCIAS = {"tecnica": "frequencias", "variaveis": ["q01"]}
NA_PESQUISA = {
    "ver": ("GET", "", None, {"coordenador", "pesquisador", "campo"}),
    "editar dados": ("PATCH", "", dados(), {"coordenador"}),
    "editar metas": ("PUT", "/municipios", {"municipios": METAS}, {"coordenador"}),
    "incluir membro": ("POST", "/membros", "novo", {"coordenador"}),
    "mudar papel": ("PATCH", "/membros/{alvo}", {"papel": "campo"}, {"coordenador"}),
    "refazer convite": ("POST", "/membros/{convidado}/link", None, {"coordenador"}),
    "remover membro": ("DELETE", "/membros/{alvo}", None, {"coordenador"}),
    "iniciar coleta": ("POST", "/situacao", {"situacao": "em_coleta"}, {"coordenador"}),
    "excluir": ("DELETE", "", None, {"coordenador"}),
    "ver formulário": ("GET", "/formulario", None, {"coordenador", "pesquisador", "campo"}),
    "salvar rascunho": ("PUT", "/formulario", {"formulario": FORMULARIO, "revisao": 0}, {"coordenador", "pesquisador"}),
    "publicar formulário": ("POST", "/formulario/publicar", {"revisao": 1}, {"coordenador"}),
    "ver versão": ("GET", "/formulario/versoes/1", None, {"coordenador", "pesquisador", "campo"}),
    "exportar versão": (
        "GET",
        "/formulario/exportar?formato=pdf&versao=1",
        None,
        {"coordenador", "pesquisador", "campo"},
    ),
    "exportar rascunho": ("GET", "/formulario/exportar?formato=md", None, {"coordenador", "pesquisador"}),
    # Fase 3. A equipe de campo vê só os próprios envios e relatórios (test_coleta.py).
    "ver envios": ("GET", "/envios", None, {"coordenador", "pesquisador", "campo"}),
    "ver relatórios de campo": ("GET", "/relatorios-campo", None, {"coordenador", "pesquisador", "campo"}),
    "enviar cópia": ("POST", "/copias", None, {"coordenador", "pesquisador", "campo"}),
    "ajustar coleta": (
        "PUT",
        "/ajustes",
        {"limite_pendentes": 50, "lembrete_copia_formularios": 10, "lembrete_copia_horas": 12, "cota_video_mb": 100},
        {"coordenador"},
    ),
    # Fase 4. A equipe de campo vê só o próprio progresso (test_monitoramento.py).
    "ver monitoramento": ("GET", "/monitoramento", None, {"coordenador", "pesquisador", "campo"}),
    "ver pontos do mapa": ("GET", "/monitoramento/pontos", None, {"coordenador", "pesquisador", "campo"}),
    # Fase 5. A exportação identificada é só da coordenação (test_analise.py confere a auditoria).
    "preparar análise": ("GET", "/analise", None, {"coordenador", "pesquisador"}),
    "analisar": ("POST", "/analises", {"pedido": FREQUENCIAS}, {"coordenador", "pesquisador"}),
    "ver script": ("POST", "/analises/script", {"pedido": FREQUENCIAS}, {"coordenador", "pesquisador"}),
    "gráfico": (
        "POST",
        "/graficos",
        {"pedido": {"tipo": "barras", "variaveis": ["q01"]}},
        {"coordenador", "pesquisador"},
    ),
    "relatório": ("POST", "/relatorios", {"itens": [{"analise": FREQUENCIAS}]}, {"coordenador", "pesquisador"}),
    "exportar pseudonimizados": ("POST", "/exportacoes", {}, {"coordenador", "pesquisador"}),
    "exportar identificados": ("POST", "/exportacoes", {"identificada": True}, {"coordenador"}),
    "ajustar ausentes": (
        "PUT",
        "/ausentes",
        {"nsa_numero": -77, "sr_numero": -99, "nsa_texto": "NA", "sr_texto": ""},
        {"coordenador"},
    ),
}
# O que precisa existir antes da ação (feito pela coordenação).
PREPARO = {
    "publicar formulário": salvar_formulario,
    "ver versão": publicar_formulario,
    "exportar versão": publicar_formulario,
    "iniciar coleta": publicar_formulario,
    **{
        acao: publicar_formulario
        for acao in (
            "preparar análise",
            "analisar",
            "ver script",
            "gráfico",
            "relatório",
            "exportar pseudonimizados",
            "exportar identificados",
        )
    },
}


@pytest.mark.parametrize("papel", ["coordenador", "pesquisador", "campo", "de_fora", "administrador"])
@pytest.mark.parametrize("acao", NA_PESQUISA)
def test_matriz_na_pesquisa(papeis, fabrica_alvo, papel, acao):
    metodo, sufixo, corpo, permitidos = NA_PESQUISA[acao]
    coordenacao = papeis["coordenador"]
    pesquisa = nova(coordenacao)
    p = f"/pesquisas/{pesquisa}"
    for membro in ("pesquisador", "campo"):
        coordenacao.ok("POST", f"{p}/membros", {"email": papeis[membro].email, "papel": membro})
    coordenacao.ok("POST", f"{p}/membros", {"email": fabrica_alvo.email, "papel": "campo"})
    convidado = ""
    if "{convidado}" in sufixo:
        convite = {"email": email_novo(), "papel": "campo", "nome": "Convidada Fictícia"}
        convidado = coordenacao.ok("POST", f"{p}/membros", convite)["usuario_id"]
    if corpo == "novo":
        corpo = {"email": email_novo(), "papel": "campo", "nome": "Nova Fictícia"}
    if acao in PREPARO:
        PREPARO[acao](coordenacao, p)
    rota = p + sufixo.format(alvo=fabrica_alvo.id, convidado=convidado)
    r = papeis[papel].chamar(metodo, rota, corpo)
    if papel in permitidos:
        assert r.is_success, r.text
    else:
        # Quem não é membro, inclusive a administração, nem fica sabendo que a pesquisa existe.
        assert r.status_code == (403 if papel in ("pesquisador", "campo") else 404), r.text


@pytest.fixture(scope="module")
def fabrica_alvo(fabrica) -> Pessoa:
    return fabrica()


def test_campo_nao_ve_a_equipe(pesquisadora, papeis):
    p = f"/pesquisas/{nova(pesquisadora)}"
    for papel in ("pesquisador", "campo"):
        pesquisadora.ok("POST", f"{p}/membros", {"email": papeis[papel].email, "papel": papel})
    assert papeis["campo"].ok("GET", p)["equipe"] is None
    assert len(papeis["pesquisador"].ok("GET", p)["equipe"]) == 3


@pytest.mark.parametrize(("papel", "esperado"), [("campo", 403), ("coordenador", 201), ("administrador", 201)])
def test_quem_cria_pesquisa(papeis, papel, esperado):
    r = papeis[papel].chamar("POST", "/pesquisas", dados() | {"municipios": []})
    assert r.status_code == esperado


ADMINISTRACAO = [
    ("POST", "/convites", {"nome": "Fulana", "email": "fulana@exemplo.br"}),
    ("GET", "/admin/usuarios", None),
    ("PATCH", f"/admin/usuarios/{uuid4()}", {"perfil": "administrador"}),
    ("POST", f"/admin/usuarios/{uuid4()}/link", None),
    ("DELETE", f"/admin/usuarios/{uuid4()}/segundo-fator", None),
    ("GET", "/admin/solicitacoes", None),
    ("PATCH", "/admin/solicitacoes/1", {"aprovar": True}),
    ("GET", "/admin/configuracao", None),
    ("PATCH", "/admin/configuracao", {"aceite_pesquisador": "manual"}),
    ("GET", "/admin/pesquisas", None),
    ("POST", f"/admin/pesquisas/{uuid4()}/entrar", {"papel": "coordenador"}),
    ("GET", "/admin/auditoria", None),
]


@pytest.mark.parametrize(("metodo", "rota", "corpo"), ADMINISTRACAO)
def test_administracao_so_para_administradores(papeis, cliente, metodo, rota, corpo):
    for papel in ("coordenador", "campo"):
        assert papeis[papel].chamar(metodo, rota, corpo).status_code == 403
    assert cliente.request(metodo, f"/api/v1{rota}", json=corpo).status_code == 401


def test_toda_rota_tem_dono(cliente):
    """Nenhuma rota nova fica aberta por esquecimento: sem token, só estas respondem."""
    abertas = {"/saude", "/diagnostico/partida", "/diagnostico/bibliotecas", "/configuracao-publica"}
    abertas |= {"/acesso/consultar", "/acesso/definir-senha", "/coleta/aparelho/situacao"}
    for rota, metodos in cliente.get("/api/v1/openapi.json").json()["paths"].items():
        curta = rota.removeprefix("/api/v1")
        if curta in abertas:
            continue
        for metodo in metodos:
            for nome in (
                "pesquisa_id",
                "membro_id",
                "usuario_id",
                "dispositivo_id",
                "midia_id",
                "submissao_id",
                "copia_id",
            ):
                rota = rota.replace(f"{{{nome}}}", str(uuid4()))
            for nome in ("solicitacao_id", "numero"):
                rota = rota.replace(f"{{{nome}}}", "1")
            r = cliente.request(metodo.upper(), rota)
            assert r.status_code == 401, f"{metodo} {curta}: {r.status_code}"


def test_administrador_entra_na_pesquisa_com_registro(pesquisadora, admin):
    pesquisa = nova(pesquisadora)
    assert admin.chamar("GET", f"/pesquisas/{pesquisa}").status_code == 404
    admin.ok("POST", f"/admin/pesquisas/{pesquisa}/entrar", {"papel": "pesquisador"})
    assert admin.ok("GET", f"/pesquisas/{pesquisa}")["papel"] == "pesquisador"
    with motor().connect() as banco:
        assert linha(
            banco, "select 1 from auditoria where acao = 'administrador_entrou' and entidade_id = :p", p=pesquisa
        )


def test_ultimo_administrador_nao_sai(admin):
    """Dentro de uma transação desfeita, deixa um só administrador e confere a recusa."""
    from fastapi import HTTPException

    from app.api.admin import UsuarioMudanca, alterar_usuario

    with motor().connect() as banco:
        executar(
            banco, "update usuario set situacao = 'desativado' where perfil = 'administrador' and id <> :i", i=admin.id
        )
        with pytest.raises(HTTPException) as erro:
            alterar_usuario(admin.id, UsuarioMudanca(perfil="campo"), {"id": admin.id}, banco)
        banco.rollback()
    assert erro.value.status_code == 409
