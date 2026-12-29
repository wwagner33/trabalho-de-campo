"""Coleta (Fase 3): aparelhos, sincronização idempotente, mídias, retificação, prazos e cópia de segurança."""

from datetime import datetime, timedelta
from uuid import UUID, uuid4

import httpx2 as httpx
import pytest

from app.banco import executar, linha, linhas, motor
from app.coleta import FUSO
from app.dominio import copia
from tests.conftest import publicar_formulario
from tests.test_pesquisas import CAUCAIA, MARANGUAPE, nova

FORTALEZA = 2304400
NO_CENTRO_DE_CAUCAIA = {"latitude": -3.7361, "longitude": -38.6531}
NO_CENTRO_DE_FORTALEZA = {"latitude": -3.7319, "longitude": -38.5267}
FORMULARIO = {
    "titulo": "Coleta fictícia",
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
                {"variavel": "q02", "enunciado": "Ano", "tipo": "inteiro", "min": 1900, "max": 2027, "se": "q01 = 1"},
                {"variavel": "q03", "enunciado": "Foto da frente", "tipo": "imagem"},
                {"variavel": "q04", "enunciado": "Nome", "tipo": "texto_curto", "sensivel": "hash"},
                {"variavel": "q05", "enunciado": "Vídeo", "tipo": "video"},
            ],
        }
    ],
}
JPEG = b"\xff\xd8\xff\xe0" + bytes(range(256)) * 8


def agora() -> datetime:
    return datetime.now(FUSO)


def hoje():
    return agora().date()


def em_coleta(coordenacao, membros=(), **datas) -> str:
    """Pesquisa em coleta, com o formulário publicado e os membros incluídos."""
    pid = nova(coordenacao)
    for pessoa, papel in membros:
        coordenacao.ok("POST", f"/pesquisas/{pid}/membros", {"email": pessoa.email, "papel": papel})
    texto = FORMULARIO | {"secoes": [dict(FORMULARIO["secoes"][0])]}
    publicar_formulario(coordenacao, f"/pesquisas/{pid}", _arvore(texto))
    coordenacao.ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})
    if datas:
        with motor().begin() as banco:
            executar(banco, "update pesquisa set inicio = :i, fim = :f where id = :p", p=pid, **datas)
    return pid


def _arvore(f: dict) -> dict:
    from app.dominio.condicao import analisar

    secoes = []
    for s in f["secoes"]:
        perguntas = [p | ({"se": analisar(p["se"])} if isinstance(p.get("se"), str) else {}) for p in s["perguntas"]]
        secoes.append(s | {"perguntas": perguntas})
    return f | {"secoes": secoes}


def revisao(respostas: dict | None = None, motivo=None, municipio=CAUCAIA, base=None, criada=None) -> dict:
    return {
        "id": str(uuid4()),
        "respostas": {"q01": 2} if respostas is None else respostas,
        "comentario": "",
        "municipio": municipio,
        "localidade": "Sítio Fictício",
        "motivo": motivo,
        "base_id": base,
        "criada_em": (criada or agora()).isoformat(),
    }


def envio(pid: str, revisoes=None, midias=(), gps=NO_CENTRO_DE_CAUCAIA, iniciada=None, finalizada=None) -> dict:
    fim = finalizada or agora()
    return {
        "id": str(uuid4()),
        "pesquisa_id": pid,
        "versao": 1,
        "iniciada_em": (iniciada or fim - timedelta(minutes=10)).isoformat(),
        "finalizada_em": fim.isoformat(),
        "gps": gps and gps | {"precisao": 12.5, "em": fim.isoformat()},
        "revisoes": revisoes or [revisao(criada=fim)],
        "midias": list(midias),
    }


def foto(tamanho: int = len(JPEG), mime="image/jpeg", variavel="q03", tipo="imagem") -> dict:
    return {
        "id": str(uuid4()),
        "variavel": variavel,
        "tipo": tipo,
        "mime": mime,
        "tamanho": tamanho,
        "sha256": "0" * 64,
    }


def sincronizar(pessoa, envios=(), relatorios=()) -> dict:
    return pessoa.ok("POST", "/coleta/sincronizar", {"envios": list(envios), "relatorios": list(relatorios)})


def enviar_arquivo(pessoa, midia_id: str, dados: bytes = JPEG, mime="image/jpeg") -> dict:
    url = pessoa.ok("POST", f"/coleta/midias/{midia_id}/autorizar")["url"]
    r = httpx.put(url, content=dados, headers={"Content-Type": mime}, timeout=60)
    assert r.is_success, r.text
    return pessoa.chamar("POST", f"/coleta/midias/{midia_id}/confirmar")


@pytest.fixture(scope="module")
def equipe(pesquisadora, fabrica):
    """Coordenação, pesquisador e campo de uma pesquisa em coleta; o campo já com aparelho."""
    pesquisador, campo = fabrica("pesquisador"), fabrica("campo")
    pid = em_coleta(pesquisadora, [(pesquisador, "pesquisador"), (campo, "campo")])
    return {"pid": pid, "coordenacao": pesquisadora, "pesquisador": pesquisador, "campo": campo.com_aparelho()}


# ------------------------------------------------------------------------------------------------ aparelhos


def test_pacote_traz_o_necessario_para_coletar_sem_internet(equipe):
    pacote = equipe["campo"].ok("GET", "/coleta/pesquisas")
    p = next(x for x in pacote["pesquisas"] if x["id"] == equipe["pid"])
    assert p["aceita_novos"] and p["versao"] == 1 and p["papel"] == "campo"
    assert [q["variavel"] for q in p["formulario"]["secoes"][0]["perguntas"]] == ["q01", "q02", "q03", "q04", "q05"]
    assert {m["codigo"] for m in p["municipios"]} == {CAUCAIA, 2302503, MARANGUAPE}
    assert p["chave_publica"].startswith("-----BEGIN PUBLIC KEY-----")
    assert p["ajustes"] == {"limite_pendentes": 100, "lembrete_copia_formularios": 20, "lembrete_copia_horas": 24}


def test_sem_aparelho_habilitado_nao_sincroniza(equipe, fabrica):
    campo = equipe["campo"]
    sem = campo.cabecalhos
    try:
        campo.cabecalhos = {}
        assert campo.chamar("POST", "/coleta/sincronizar", {"envios": []}).status_code == 403
        campo.cabecalhos = {"X-Aparelho": f"{campo.aparelho['id']}.segredo-errado"}
        assert campo.chamar("POST", "/coleta/sincronizar", {"envios": []}).status_code == 403
    finally:
        campo.cabecalhos = sem
    # O aparelho de outra pessoa também não serve.
    outra = fabrica("campo")
    outra.cabecalhos = campo.cabecalhos
    assert outra.chamar("GET", "/coleta/pesquisas").status_code == 403


def test_aparelho_revogado_nao_sincroniza_e_sabe_se_deve_apagar(fabrica, pesquisadora, admin):
    pessoa = fabrica("campo")
    em_coleta(pesquisadora, [(pessoa, "campo")])
    coletor = pessoa.com_aparelho()
    assert coletor.chamar("GET", "/coleta/pesquisas").is_success
    d = coletor.aparelho
    assert any(a["id"] == d["id"] for a in admin.ok("GET", f"/admin/usuarios/{pessoa.id}/dispositivos"))
    assert admin.chamar("DELETE", f"/coleta/dispositivos/{d['id']}?apagar=true").status_code == 204
    # A sessão daquele aparelho deixa de valer em toda a API, não só na coleta.
    assert coletor.chamar("POST", "/coleta/sincronizar", {"envios": []}).status_code == 401
    assert coletor.chamar("GET", "/eu").status_code == 401
    assert coletor.http.post(
        "/api/v1/coleta/aparelho/situacao", json={"id": d["id"], "segredo": d["segredo"]}
    ).json() == {
        "revogado": True,
        "apagar": True,
    }
    assert (
        coletor.http.post("/api/v1/coleta/aparelho/situacao", json={"id": d["id"], "segredo": "x"}).status_code == 404
    )
    with motor().connect() as banco:
        assert linha(banco, "select 1 from auditoria where acao = 'revogar_aparelho' and entidade_id = :d", d=d["id"])


def test_cada_um_revoga_so_os_proprios_aparelhos(fabrica):
    dono, outro = fabrica("campo"), fabrica("campo")
    d = dono.com_aparelho().aparelho
    assert outro.chamar("DELETE", f"/coleta/dispositivos/{d['id']}").status_code == 404
    assert [a["revogado_em"] for a in dono.ok("GET", "/coleta/dispositivos")] == [None]
    assert dono.chamar("DELETE", f"/coleta/dispositivos/{d['id']}").status_code == 204
    assert dono.chamar("GET", "/eu").status_code == 401  # era a sessão deste aparelho


# -------------------------------------------------------------------------------------------- sincronização


def test_sincronizacao_e_idempotente(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    lote = [envio(pid) for _ in range(3)]
    assert [e["situacao"] for e in sincronizar(campo, lote)["envios"]] == ["aceito"] * 3
    # A conexão caiu antes da resposta: o aparelho manda tudo de novo.
    assert [e["situacao"] for e in sincronizar(campo, lote)["envios"]] == ["ja_recebido"] * 3
    with motor().connect() as banco:
        ids = [e["id"] for e in lote]
        assert linha(banco, "select count(*) as n from submissao where id = any(cast(:i as uuid[]))", i=ids)["n"] == 3
        n = linha(
            banco, "select count(*) as n from submissao_revisao where submissao_id = any(cast(:i as uuid[]))", i=ids
        )
        assert n["n"] == 3
        s = linha(banco, "select municipio_detectado, origem from submissao where id = :s", s=ids[0])
        assert s == {"municipio_detectado": CAUCAIA, "origem": "sincronizacao"}


def test_ponto_em_outro_municipio_fica_registrado(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    e = envio(pid, gps=NO_CENTRO_DE_FORTALEZA)
    sem = envio(pid, gps=None)
    sincronizar(campo, [e, sem])
    with motor().connect() as banco:
        assert (
            linha(banco, "select municipio_detectado from submissao where id = :s", s=e["id"])["municipio_detectado"]
            == FORTALEZA
        )
        assert linha(banco, "select ponto is null as sem from submissao where id = :s", s=sem["id"])["sem"]


def test_um_item_recusado_nao_desfaz_os_outros(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    bom = envio(pid)
    invalido = envio(pid, [revisao({"q01": 3})])
    estranho = envio(pid, [revisao({"q01": 2, "q99": "x"})])
    fora = envio(pid, [revisao({"q01": 2}, municipio=FORTALEZA)])
    r = sincronizar(campo, [bom, invalido, estranho, fora])["envios"]
    assert [e["situacao"] for e in r] == ["aceito", "rejeitado", "rejeitado", "rejeitado"]
    assert "q01: Escolha uma das opções." in r[1]["mensagem"]
    assert "q99: Esta pergunta não existe" in r[2]["mensagem"]
    assert r[3]["mensagem"] == "O município escolhido não faz parte desta pesquisa."
    with motor().connect() as banco:
        assert linha(banco, "select count(*) as n from submissao where id = :s", s=bom["id"])["n"] == 1
        assert linha(banco, "select count(*) as n from submissao where id = :s", s=invalido["id"])["n"] == 0


def test_grava_so_as_respostas_das_perguntas_exibidas(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    e = envio(pid, [revisao({"q01": 2, "q02": 1990, "q04": "Maria"})])
    sincronizar(campo, [e])
    with motor().connect() as banco:
        r = linha(banco, "select respostas from submissao_revisao where submissao_id = :s", s=e["id"])
        assert r["respostas"] == {"q01": 2, "q04": "Maria"}


def test_relogio_errado_e_identificador_alheio_sao_recusados(equipe, pesquisadora):
    campo, pid = equipe["campo"], equipe["pid"]
    futuro = envio(pid, finalizada=agora() + timedelta(hours=2))
    assert sincronizar(campo, [futuro])["envios"][0]["mensagem"].startswith("Confira a data e a hora")
    e = envio(pid)
    sincronizar(campo, [e])
    coordenacao = pesquisadora.com_aparelho()
    r = sincronizar(coordenacao, [e | {"revisoes": [revisao(motivo="Correção")]}])["envios"][0]
    assert r == {
        "id": e["id"],
        "situacao": "rejeitado",
        "mensagem": "Este identificador já foi usado por outro formulário.",
        "midias_pendentes": [],
    }


def test_quem_nao_e_da_pesquisa_nao_envia(equipe, fabrica):
    estranha = fabrica("campo").com_aparelho()
    assert all(p["id"] != equipe["pid"] for p in estranha.ok("GET", "/coleta/pesquisas")["pesquisas"])
    r = sincronizar(estranha, [envio(equipe["pid"])])["envios"][0]
    assert r["mensagem"] == "Você não faz parte desta pesquisa."


# -------------------------------------------------------------------------------------------------- mídias


def test_foto_vai_direto_ao_storage_e_e_confirmada(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    f = foto()
    e = envio(pid, [revisao({"q01": 2, "q03": f["id"]})], [f])
    assert sincronizar(campo, [e])["envios"][0]["midias_pendentes"] == [f["id"]]
    assert enviar_arquivo(campo, f["id"]).json() == {"id": f["id"], "confirmada": True}
    assert sincronizar(campo, [e])["envios"][0] == {"id": e["id"], "situacao": "ja_recebido", "midias_pendentes": []}
    assert campo.ok("POST", f"/coleta/midias/{f['id']}/autorizar") == {"ja_enviada": True}
    url = equipe["coordenacao"].ok("GET", f"/pesquisas/{pid}/midias/{f['id']}")["url"]
    assert httpx.get(url, timeout=60).content == JPEG


def test_arquivos_acima_dos_limites_sao_recusados(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    grande = foto(tamanho=10 * 1024 * 1024 + 1)
    pdf = foto(mime="application/pdf")
    longo = foto(tamanho=20 * 1024 * 1024 + 1, mime="video/mp4", variavel="q05", tipo="video")
    r = sincronizar(
        campo,
        [
            envio(pid, [revisao({"q01": 2, "q03": grande["id"]})], [grande]),
            envio(pid, [revisao({"q01": 2, "q03": pdf["id"]})], [pdf]),
            envio(pid, [revisao({"q01": 2, "q05": longo["id"]})], [longo]),
        ],
    )["envios"]
    assert [e["mensagem"] for e in r] == [
        "A foto passa do limite de 10 MB.",
        "A foto tem um tipo de arquivo que não é aceito.",
        "O vídeo passa do limite de 20 MB.",
    ]


def test_arquivo_que_nao_confere_e_descartado(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    f = foto(tamanho=len(JPEG) + 10)
    sincronizar(campo, [envio(pid, [revisao({"q01": 2, "q03": f["id"]})], [f])])
    r = enviar_arquivo(campo, f["id"])
    assert r.status_code == 422
    assert "não confere" in r.json()["detail"]
    assert "url" in campo.ok("POST", f"/coleta/midias/{f['id']}/autorizar")  # pode enviar de novo


def test_resposta_sem_o_arquivo_e_recusada(equipe):
    r = sincronizar(equipe["campo"], [envio(equipe["pid"], [revisao({"q01": 2, "q03": str(uuid4())})])])
    assert r["envios"][0]["mensagem"] == "Falta o arquivo da pergunta q03."


def test_cota_de_video_da_pesquisa(pesquisadora, fabrica):
    campo = fabrica("campo")
    pid = em_coleta(pesquisadora, [(campo, "campo")])
    ajustes = {
        "limite_pendentes": 100,
        "lembrete_copia_formularios": 20,
        "lembrete_copia_horas": 24,
        "cota_video_mb": 1,
    }
    assert pesquisadora.ok("PUT", f"/pesquisas/{pid}/ajustes", ajustes) == ajustes
    assert campo.chamar("PUT", f"/pesquisas/{pid}/ajustes", ajustes).status_code == 403
    v = foto(tamanho=2 * 1024 * 1024, mime="video/mp4", variavel="q05", tipo="video")
    r = sincronizar(campo.com_aparelho(), [envio(pid, [revisao({"q01": 2, "q05": v["id"]})], [v])])
    assert r["envios"][0]["mensagem"] == "A cota de vídeos da pesquisa (1 MB) acabou. Fale com a coordenação."


# ---------------------------------------------------------------------------------------------- retificação


def test_retificacao_preserva_a_revisao_anterior(equipe):
    campo, pid, coordenacao = equipe["campo"], equipe["pid"], equipe["coordenacao"]
    original = revisao({"q01": 2, "q04": "Maria"})
    e = envio(pid, [original])
    sincronizar(campo, [e])
    nova_rev = revisao({"q01": 1, "q02": 1995, "q04": "Maria"}, motivo="Ano informado depois", base=original["id"])
    assert sincronizar(campo, [e | {"revisoes": [original, nova_rev]}])["envios"][0]["situacao"] == "aceito"
    detalhe = coordenacao.ok("GET", f"/pesquisas/{pid}/envios/{e['id']}")
    assert detalhe["revisao"]["numero"] == 2 and detalhe["revisao"]["respostas"]["q02"] == 1995
    assert [(r["numero"], r["motivo"]) for r in detalhe["revisoes"]] == [(1, None), (2, "Ano informado depois")]
    assert all(r["autor"] and r["criada_em"] and r["recebida_em"] for r in detalhe["revisoes"])
    assert detalhe["revisoes"][1]["base_id"] == original["id"]
    antiga = coordenacao.ok("GET", f"/pesquisas/{pid}/envios/{e['id']}?revisao=1")["revisao"]
    assert antiga["respostas"] == {"q01": 2, "q04": "Maria"}
    with motor().begin() as banco, pytest.raises(Exception, match="não pode ser alterada"):
        executar(banco, "update submissao_revisao set motivo = 'x' where submissao_id = :s", s=e["id"])


def test_retificacao_exige_motivo_e_prazo(equipe):
    campo, pid = equipe["campo"], equipe["pid"]
    original = revisao()
    e = envio(pid, [original])
    sincronizar(campo, [e])
    r = sincronizar(campo, [e | {"revisoes": [original, revisao()]}])["envios"][0]
    assert r["mensagem"] == "Toda retificação precisa de um motivo."
    r = sincronizar(campo, [envio(pid, [revisao(motivo="Sem a original")])])["envios"][0]
    assert r["mensagem"] == "Falta a versão original deste formulário."


def test_retificacao_pela_web(equipe, fabrica):
    pid, coordenacao, pesquisador, campo = (equipe[k] for k in ("pid", "coordenacao", "pesquisador", "campo"))
    original = revisao({"q01": 2, "q04": "Maria"})
    e = envio(pid, [original])
    sincronizar(campo, [e])
    corpo = {
        "id": str(uuid4()),
        "base_id": original["id"],
        "respostas": {"q01": 2, "q04": "Maria Souza"},
        "municipio": MARANGUAPE,
        "localidade": "",
        "motivo": "Sobrenome conferido com a coordenação",
    }
    rota = f"/pesquisas/{pid}/envios/{e['id']}/revisoes"
    assert pesquisador.chamar("POST", rota, corpo).status_code == 403
    assert coordenacao.ok("POST", rota, corpo) == {"numero": 2}
    assert coordenacao.ok("POST", rota, corpo) == {"numero": 2}  # repetir não duplica
    sem_motivo = corpo | {"id": str(uuid4()), "motivo": ""}
    assert coordenacao.chamar("POST", rota, sem_motivo).status_code == 422
    with motor().connect() as banco:
        s = linha(banco, "select municipio_codigo, revisao_atual from submissao where id = :s", s=e["id"])
        assert s == {"municipio_codigo": MARANGUAPE, "revisao_atual": 2}
    # A equipe de campo não vê formulários de outra pessoa.
    outro = fabrica("campo")
    coordenacao.ok("POST", f"/pesquisas/{pid}/membros", {"email": outro.email, "papel": "campo"})
    assert outro.chamar("GET", f"/pesquisas/{pid}/envios/{e['id']}").status_code == 404
    assert outro.chamar("POST", rota, corpo | {"id": str(uuid4())}).status_code == 404


# ---------------------------------------------------------------------------------------- período e prazos


def test_periodo_e_prazo_de_envio(pesquisadora, fabrica):
    campo = fabrica("campo")
    d = hoje()
    pid = em_coleta(pesquisadora, [(campo, "campo")], i=d - timedelta(days=20), f=d - timedelta(days=3))
    coletor = campo.com_aparelho()
    no_periodo = agora() - timedelta(days=4)
    antes = agora() - timedelta(days=21)
    r = sincronizar(
        coletor,
        [
            envio(pid, [revisao(criada=no_periodo)], iniciada=no_periodo, finalizada=no_periodo),
            envio(pid, [revisao(criada=antes)], iniciada=antes, finalizada=antes),
        ],
    )["envios"]
    # A pesquisa já se encerrou pelo período, mas o formulário coletado dentro dele chega até 7 dias depois (P9).
    assert r[0]["situacao"] == "aceito"
    assert r[1]["mensagem"] == "Formulário iniciado fora do período da pesquisa."
    assert not next(p for p in coletor.ok("GET", "/coleta/pesquisas")["pesquisas"] if p["id"] == pid)["aceita_novos"]
    # Retificar depois do fim do período não vale.
    e = envio(pid, [revisao(criada=no_periodo)], iniciada=no_periodo, finalizada=no_periodo)
    sincronizar(coletor, [e])
    tarde = sincronizar(coletor, [e | {"revisoes": [*e["revisoes"], revisao(motivo="Tarde demais")]}])["envios"][0]
    assert tarde["mensagem"] == f"O prazo para retificar terminou em {d - timedelta(days=3):%d/%m/%Y}."
    # Passados 7 dias do fim, o envio é recusado e a pesquisa sai do pacote do aparelho.
    with motor().begin() as banco:
        executar(banco, "update pesquisa set fim = :f where id = :p", f=d - timedelta(days=8), p=pid)
    velho = agora() - timedelta(days=9)
    r = sincronizar(coletor, [envio(pid, [revisao(criada=velho)], iniciada=velho, finalizada=velho)])["envios"][0]
    assert r["mensagem"].startswith(f"O prazo de envio terminou em {d - timedelta(days=1):%d/%m/%Y}.")
    assert all(p["id"] != pid for p in coletor.ok("GET", "/coleta/pesquisas")["pesquisas"])


# ------------------------------------------------------------------------------------------ envios na web


def test_quem_ve_o_que_nos_envios(equipe):
    pid, coordenacao, pesquisador, campo = (equipe[k] for k in ("pid", "coordenacao", "pesquisador", "campo"))
    e = envio(pid, [revisao({"q01": 2, "q04": "Maria da Silva"})])
    sincronizar(campo, [e])
    assert any(x["id"] == e["id"] for x in coordenacao.ok("GET", f"/pesquisas/{pid}/envios")["envios"])
    meus = campo.ok("GET", f"/pesquisas/{pid}/envios")["envios"]
    assert meus and all(x["coletor_id"] == campo.id for x in meus)
    # Pesquisador: dado pessoal oculto. Coordenação: vê, e fica registrado.
    visto = pesquisador.ok("GET", f"/pesquisas/{pid}/envios/{e['id']}")
    assert visto["revisao"]["respostas"]["q04"] is None and visto["ocultas"] == ["q04"]
    assert not visto["pode_retificar"]
    assert (
        coordenacao.ok("GET", f"/pesquisas/{pid}/envios/{e['id']}")["revisao"]["respostas"]["q04"] == "Maria da Silva"
    )
    assert campo.ok("GET", f"/pesquisas/{pid}/envios/{e['id']}")["revisao"]["respostas"]["q04"] == "Maria da Silva"
    with motor().connect() as banco:
        assert linhas(banco, "select 1 from auditoria where acao = 'ver_envio' and entidade_id = :s", s=e["id"])
    assert coordenacao.ok("GET", f"/pesquisas/{pid}")["envios"] >= 1


def test_relatorio_de_campo_com_anexo(equipe):
    campo, pid, coordenacao = equipe["campo"], equipe["pid"], equipe["coordenacao"]
    anexo = {"id": str(uuid4()), "nome": "diario.txt", "mime": "text/plain", "tamanho": 11, "sha256": "1" * 64}
    rel = {
        "id": str(uuid4()),
        "pesquisa_id": pid,
        "titulo": "Primeiro dia",
        "texto": "Visitamos 12 imóveis.",
        "escrito_em": agora().isoformat(),
        "anexo": anexo,
    }
    r = sincronizar(campo, relatorios=[rel])["relatorios"][0]
    assert r == {"id": rel["id"], "situacao": "aceito", "midias_pendentes": [anexo["id"]]}
    assert sincronizar(campo, relatorios=[rel])["relatorios"][0]["situacao"] == "ja_recebido"
    assert enviar_arquivo(campo, anexo["id"], b"Diario: ok\n", "text/plain").is_success
    lista = coordenacao.ok("GET", f"/pesquisas/{pid}/relatorios-campo")
    item = next(x for x in lista if x["id"] == rel["id"])
    assert item["titulo"] == "Primeiro dia" and item["anexo_recebido"] and item["anexo_nome"] == "diario.txt"
    assert coordenacao.ok("GET", f"/pesquisas/{pid}/midias/{anexo['id']}")["nome"] == "diario.txt"
    planilha = {**rel, "id": str(uuid4()), "anexo": anexo | {"id": str(uuid4()), "mime": "application/zip"}}
    assert sincronizar(campo, relatorios=[planilha])["relatorios"][0]["mensagem"] == (
        "O anexo tem um tipo de arquivo que não é aceito."
    )


# -------------------------------------------------------------------------------- cópia de segurança (D20)


def _copia(pid: str, coletor, envios: list[dict], midias: dict[str, bytes], **cabecalho) -> bytes:
    publica = coletor.ok("GET", "/coleta/pesquisas")
    pem = next(p for p in publica["pesquisas"] if p["id"] == pid)["chave_publica"]
    base = {"copia": str(uuid4()), "parte": 1, "partes": 1, "pesquisa_id": pid, "usuario_id": coletor.id}
    base |= {"aparelho_id": coletor.aparelho["id"], "criada_em": agora().isoformat(), "formularios": len(envios)}
    return copia.criar(pem, base | cabecalho, {"envios": envios, "relatorios": []}, midias)


def _importar(pessoa, pid: str, arquivo: bytes):
    c = pessoa.ok("POST", f"/pesquisas/{pid}/copias")
    r = httpx.put(c["url"], content=arquivo, headers={"Content-Type": "application/octet-stream"}, timeout=60)
    assert r.is_success, r.text
    return pessoa.chamar("POST", f"/pesquisas/{pid}/copias/{c['id']}/importar")


def test_copia_de_seguranca_recupera_sem_duplicar(equipe):
    import hashlib

    campo, pid, coordenacao = equipe["campo"], equipe["pid"], equipe["coordenacao"]
    f = foto() | {"sha256": hashlib.sha256(JPEG).hexdigest()}
    com_foto = envio(pid, [revisao({"q01": 2, "q03": f["id"]})], [f])
    simples = envio(pid)
    arquivo = _copia(pid, campo, [com_foto, simples], {f["id"]: JPEG})
    assert b"Sitio" not in arquivo and "Sítio".encode() not in arquivo  # sem o servidor, nada se lê
    resumo = _importar(campo, pid, arquivo).json()
    assert resumo["envios"] == {"aceitos": 2, "ja_recebidos": 0, "rejeitados": [], "ilegiveis": 0}
    assert resumo["midias"] == {"recuperadas": 1, "ja_recebidas": 0, "sem_formulario": 0}
    # A mesma cópia, importada de novo (ou por outra pessoa da coordenação), não duplica nada.
    terceiro = envio(pid)
    de_novo = _importar(coordenacao, pid, _copia(pid, campo, [com_foto, simples, terceiro], {f["id"]: JPEG})).json()
    assert de_novo["envios"]["aceitos"] == 1 and de_novo["envios"]["ja_recebidos"] == 2
    assert de_novo["midias"]["ja_recebidas"] == 1
    with motor().connect() as banco:
        s = linha(banco, "select origem, coletor_id from submissao where id = :s", s=com_foto["id"])
        assert s == {"origem": "copia", "coletor_id": UUID(campo.id)}
        # Importado pela coordenação, o formulário continua escrito por quem coletou.
        autor = linha(banco, "select autor_id from submissao_revisao where submissao_id = :s", s=terceiro["id"])[
            "autor_id"
        ]
        assert autor == UUID(campo.id)
        assert linha(banco, "select confirmada_em is not null as ok from midia where id = :m", m=f["id"])["ok"]


def test_copia_adulterada_ou_de_outra_pesquisa_e_recusada(equipe, pesquisadora, fabrica):
    campo, pid = equipe["campo"], equipe["pid"]
    arquivo = bytearray(_copia(pid, campo, [envio(pid)], {}))
    arquivo[-5] ^= 1
    r = _importar(campo, pid, bytes(arquivo))
    assert (r.status_code, r.json()["detail"]) == (422, "A cópia foi alterada ou está danificada.")
    outra = em_coleta(pesquisadora, [(campo, "campo")])
    r = _importar(campo, outra, _copia(pid, campo, [envio(pid)], {}))
    assert (r.status_code, r.json()["detail"]) == (422, "Esta cópia é de outra pesquisa.")
    assert (
        _importar(campo, pid, b"qualquer coisa").json()["detail"]
        == "Este arquivo não é uma cópia de segurança da coleta."
    )
    # Quem não é da coordenação não importa formulários coletados por outra pessoa.
    colega = fabrica("campo")
    pesquisadora.ok("POST", f"/pesquisas/{pid}/membros", {"email": colega.email, "papel": "campo"})
    resumo = _importar(colega, pid, _copia(pid, campo, [envio(pid)], {})).json()
    assert (
        resumo["envios"]["rejeitados"][0]["mensagem"]
        == "Só a coordenação envia formulários coletados por outra pessoa."
    )
