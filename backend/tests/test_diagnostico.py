def test_partida_conta_requisicoes(cliente):
    a = cliente.get("/api/v1/diagnostico/partida").json()
    b = cliente.get("/api/v1/diagnostico/partida").json()
    assert b["requisicoes_atendidas"] > a["requisicoes_atendidas"]
    assert b["segundos_desde_o_inicio"] >= a["segundos_desde_o_inicio"]


def test_bibliotecas_carregam_e_segunda_chamada_e_imediata(cliente):
    primeira = cliente.get("/api/v1/diagnostico/bibliotecas").json()
    nomes = [m["biblioteca"] for m in primeira["bibliotecas"]]
    assert nomes == ["numpy", "pandas", "scipy.stats", "matplotlib.pyplot"]
    assert all(m["versao"] for m in primeira["bibliotecas"])
    segunda = cliente.get("/api/v1/diagnostico/bibliotecas").json()
    assert all(m["ja_carregada"] for m in segunda["bibliotecas"])
    assert segunda["total_ms"] == 0.0
