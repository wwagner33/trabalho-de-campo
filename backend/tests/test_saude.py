def test_saude_responde_ok(cliente):
    r = cliente.get("/api/v1/saude")
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["situacao"] == "ok"
    assert corpo["servico"] == "trabalho-de-campo-api"
    assert r.headers["cache-control"] == "no-store"


def test_rota_fora_do_prefixo_nao_existe(cliente):
    # Na Vercel o prefixo /api é preservado (vercel.json); as rotas só existem sob /api/v1.
    assert cliente.get("/saude").status_code == 404


def test_documentacao_da_api(cliente):
    assert cliente.get("/api/v1/openapi.json").status_code == 200
