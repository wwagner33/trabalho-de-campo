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


def test_cabecalhos_de_seguranca_em_toda_resposta(cliente):
    # ASVS 5.0, 3.4.1 (HSTS de pelo menos um ano em toda resposta) e 3.4.3 (CSP); ADR 0011.
    for r in (cliente.get("/api/v1/saude"), cliente.get("/api/v1/eu"), cliente.get("/api/v1/nada")):
        assert r.headers["x-content-type-options"] == "nosniff"
        hsts = dict(p.strip().partition("=")[::2] for p in r.headers["strict-transport-security"].split(";"))
        assert int(hsts["max-age"]) >= 31_536_000
        csp = r.headers["content-security-policy"]
        assert "default-src 'none'" in csp and "frame-ancestors 'none'" in csp


def test_pagina_da_documentacao_fica_fora_da_politica_da_api(cliente):
    # O Swagger UI busca script e estilo em um CDN; com default-src 'none' a página ficaria em branco.
    r = cliente.get("/api/v1/docs")
    assert r.status_code == 200
    assert "content-security-policy" not in r.headers
    assert "strict-transport-security" in r.headers
