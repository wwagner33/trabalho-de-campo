def test_partida_conta_requisicoes(cliente):
    a = cliente.get("/api/v1/diagnostico/partida").json()
    b = cliente.get("/api/v1/diagnostico/partida").json()
    assert b["requisicoes_atendidas"] > a["requisicoes_atendidas"]
    assert b["segundos_desde_o_inicio"] >= a["segundos_desde_o_inicio"]


def test_bibliotecas_carregam_e_segunda_chamada_e_imediata(admin, cliente):
    # Só a administração (D65): a rota obriga o processo a carregar as bibliotecas e mostra as versões.
    assert cliente.get("/api/v1/diagnostico/bibliotecas").status_code == 401
    primeira = admin.ok("GET", "/diagnostico/bibliotecas")
    nomes = [m["biblioteca"] for m in primeira["bibliotecas"]]
    assert nomes == ["numpy", "pandas", "scipy.stats", "matplotlib.pyplot"]
    assert all(m["versao"] for m in primeira["bibliotecas"])
    segunda = admin.ok("GET", "/diagnostico/bibliotecas")
    assert all(m["ja_carregada"] for m in segunda["bibliotecas"])
    assert segunda["total_ms"] == 0.0


def test_api_inicia_sem_as_bibliotecas_cientificas():
    """ADR 0004: só as rotas de análise e de PDF carregam pandas, SciPy, Matplotlib, XlsxWriter, fpdf e numpy.

    Num processo novo, como numa partida a frio da Vercel; no processo dos testes, elas já estão carregadas.
    """
    import subprocess
    import sys
    from pathlib import Path

    pesadas = ("numpy", "pandas", "scipy", "matplotlib", "xlsxwriter", "fpdf")
    codigo = f"import sys, main; print(','.join(m for m in {pesadas!r} if m in sys.modules))"
    r = subprocess.run(  # noqa: S603 — o próprio interpretador, com código fixo do teste
        [sys.executable, "-c", codigo],
        cwd=Path(__file__).resolve().parents[1],
        capture_output=True,
        text=True,
        timeout=120,
        check=True,
    )
    assert r.stdout.strip() == ""


def test_lista_de_tecnicas_nao_espera_scipy_nem_matplotlib():
    """Fase 6: a tela de análise abre com a lista de técnicas e gráficos; o SciPy (cerca de 1,3 s) e o Matplotlib
    só carregam no primeiro cálculo ou gráfico. O código das funções segue igual ao do script baixado."""
    import subprocess
    import sys
    from pathlib import Path

    codigo = (
        "import sys, main\n"
        "from app.analise import calculos, graficos, tecnicas\n"
        "tecnicas.catalogo(); list(graficos.GRAFICOS)\n"
        "print(','.join(m for m in ('scipy', 'matplotlib') if m in sys.modules))\n"
        "import numpy as np\n"
        "calculos.descritiva(np.array([1.0, 2.0, 4.0]))\n"
        "print('scipy' in sys.modules)"
    )
    r = subprocess.run(  # noqa: S603 — o próprio interpretador, com código fixo do teste
        [sys.executable, "-c", codigo],
        cwd=Path(__file__).resolve().parents[1],
        capture_output=True,
        text=True,
        timeout=120,
        check=True,
    )
    assert r.stdout.splitlines() == ["", "True"]  # nada antes do cálculo; o SciPy depois dele


def test_tipos_leves_conferem_com_os_registros():
    from typing import get_args

    from app.analise import exportar, graficos, tipos

    assert set(get_args(tipos.TipoGrafico)) == set(graficos.GRAFICOS)
    assert set(get_args(tipos.Formato)) == set(exportar.FORMATOS)
