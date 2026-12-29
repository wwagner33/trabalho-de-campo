"""Análise (Fase 5): técnicas conferidas com um cálculo independente, script reproduzível, pseudonimização, exportação,
relatório, gráficos e permissões (plano, seção 6.5 e critérios de aceite da Fase 5).

O cálculo independente lê o CSV exportado (como faria o pesquisador) e chama o SciPy diretamente, sem passar pelo
código da plataforma. O R não está instalado nesta máquina nem na CI; o pandas e o módulo csv da biblioteca padrão
fazem o papel de "outra ferramenta" na leitura do arquivo.
"""

import csv
import hashlib
import hmac
import io
import json
import math
import os
import random
import subprocess
import sys
import zipfile
from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from scipy import stats

from app.banco import linhas, motor
from tests.conftest import publicar_formulario
from tests.test_coleta import agora, envio, foto, revisao
from tests.test_monitoramento import enviar, ponto_em
from tests.test_pesquisas import BREJO_SANTO, CAUCAIA, nova

TOLERANCIA = 1e-6
N = 60
ESCALA = {
    "tipo": "escala",
    "min": 1,
    "max": 5,
    "rotulo_min": "Discordo totalmente",
    "rotulo_max": "Concordo totalmente",
}
FORMULARIO = {
    "titulo": "Questionário fictício de análise",
    "secoes": [
        {
            "titulo": "Entrevista",
            "perguntas": [
                {"variavel": "cpf", "enunciado": "CPF", "tipo": "texto_curto", "sensivel": "hash"},
                {"variavel": "nome", "enunciado": "Nome", "tipo": "texto_curto", "sensivel": "remover"},
                {"variavel": "idade", "enunciado": "Idade", "tipo": "inteiro", "min": 18, "max": 99,
                 "sensivel": "generalizar"},
                {"variavel": "nascimento", "enunciado": "Nascimento", "tipo": "data", "sensivel": "generalizar"},
                {"variavel": "sexo", "enunciado": "Sexo", "tipo": "escolha_unica",
                 "opcoes": [{"valor": 1, "rotulo": "Feminino"}, {"valor": 2, "rotulo": "Masculino"}]},
                {"variavel": "escolaridade", "enunciado": "Escolaridade", "tipo": "escolha_unica",
                 "mensuracao": "ordinal",
                 "opcoes": [{"valor": 1, "rotulo": "Nenhuma"}, {"valor": 2, "rotulo": "Fundamental"},
                            {"valor": 3, "rotulo": "Médio"}, {"valor": 4, "rotulo": "Superior"}]},
                {"variavel": "renda", "enunciado": "Renda mensal (R$)", "tipo": "decimal", "min": 0},
                {"variavel": "area", "enunciado": "Área (ha)", "tipo": "decimal", "min": 0},
                {"variavel": "titulo", "enunciado": "Possui título?", "tipo": "escolha_unica", "obrigatoria": True,
                 "opcoes": [{"valor": 1, "rotulo": "Sim"}, {"valor": 2, "rotulo": "Não"}]},
                {"variavel": "ano_titulo", "enunciado": "Ano do título", "tipo": "inteiro", "min": 1900, "max": 2027,
                 "se": {"var": "titulo", "op": "=", "valor": 1}},
                {"variavel": "culturas", "enunciado": "Culturas", "tipo": "multipla_escolha",
                 "opcoes": [{"valor": 1, "rotulo": "Milho"}, {"valor": 2, "rotulo": "Feijão"},
                            {"valor": 3, "rotulo": "Mandioca"}]},
                *({"variavel": f"l{k}", "enunciado": f"Afirmação {k}"} | ESCALA for k in range(1, 5)),
                {"variavel": "obs", "enunciado": "Observações", "tipo": "texto_longo"},
                {"variavel": "foto", "enunciado": "Foto do lote", "tipo": "imagem"},
                {"variavel": "documento", "enunciado": "Foto do documento", "tipo": "imagem", "sensivel": "remover"},
            ],
        }
    ],
}  # fmt: skip


def cpf_ficticio(i: int) -> str:
    """CPF com dígitos verificadores válidos, a partir de um número qualquer (dados fictícios)."""
    base = [int(d) for d in f"{(i * 7919 + 100000003) % 10**9:09d}"]
    for n in (10, 11):
        soma = sum(d * (n - k) for k, d in enumerate(base))
        base.append(0 if soma % 11 < 2 else 11 - soma % 11)
    d = "".join(map(str, base))
    return f"{d[:3]}.{d[3:6]}.{d[6:9]}-{d[9:]}"


def respostas_de(i: int, r: random.Random) -> dict:
    escolaridade = 1 + i % 4
    renda = round(600 + 450 * escolaridade + r.gauss(0, 300), 2)
    titulo = 1 if r.random() < 0.55 else 2
    nascimento = date(1950, 1, 1) + timedelta(days=r.randrange(18_000))
    respostas = {
        "cpf": cpf_ficticio(i),
        "nome": f"Pessoa Ficticia Numero {i:03d}",
        "idade": 18 + r.randrange(70),
        "nascimento": nascimento.isoformat(),
        "sexo": 1 + i % 2,
        "escolaridade": escolaridade,
        "area": round(abs(2 + renda / 400 + r.gauss(0, 1.5)), 3),
        "titulo": titulo,
        "culturas": [c for c in (1, 2, 3) if r.random() < 0.5],
        "obs": f"Observação fictícia {i}",
    }
    if i % 7 != 3:  # alguns sem renda: "Sem resposta"
        respostas["renda"] = renda
    if titulo == 1:
        respostas["ano_titulo"] = 1960 + r.randrange(60)
    base = r.randrange(1, 6)
    for k in range(1, 5):
        respostas[f"l{k}"] = min(5, max(1, base + r.choice((-1, 0, 0, 1))))
    return respostas


@pytest.fixture(scope="module")
def estudo(pesquisadora, fabrica):
    """60 formulários fictícios de duas pessoas, em Caucaia e Brejo Santo, com fotos e um comentário."""
    pesquisadora_b, ana, bia = fabrica("pesquisador"), fabrica("campo", "Ana Analise"), fabrica("campo", "Bia Analise")
    pid = nova(pesquisadora, nome="Pesquisa fictícia de análise")
    for pessoa, papel in ((pesquisadora_b, "pesquisador"), (ana, "campo"), (bia, "campo")):
        pesquisadora.ok("POST", f"/pesquisas/{pid}/membros", {"email": pessoa.email, "papel": papel})
    publicar_formulario(pesquisadora, f"/pesquisas/{pid}", FORMULARIO)
    pesquisadora.ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})
    ana, bia = ana.com_aparelho(), bia.com_aparelho()
    r = random.Random(20261230)  # noqa: S311 — sequência reprodutível de teste, não criptografia
    lotes, todas = {"ana": [], "bia": []}, []
    pontos = {CAUCAIA: ponto_em(CAUCAIA), BREJO_SANTO: ponto_em(BREJO_SANTO)}
    for i in range(N):
        municipio = CAUCAIA if i % 3 else BREJO_SANTO
        respostas = respostas_de(i, r)
        todas.append(respostas)
        rev = revisao(respostas, municipio=municipio)
        if i == 5:
            rev["comentario"] = "Comentario de campo sigiloso 5"
        midias = [foto(variavel="foto"), foto(variavel="documento")] if i < 3 else []
        e = envio(pid, revisoes=[rev], midias=midias, gps=pontos[municipio], finalizada=agora() - timedelta(minutes=i))
        lotes["ana" if i % 2 == 0 else "bia"].append(e)
    enviar(ana, lotes["ana"])
    enviar(bia, lotes["bia"])
    return {"pid": pid, "coordenacao": pesquisadora, "pesquisadora": pesquisadora_b, "ana": ana, "respostas": todas}


# ------------------------------------------------------------------------------------------------ auxiliares


def exportar(pessoa, pid: str, **opcoes):
    r = pessoa.chamar("POST", f"/pesquisas/{pid}/exportacoes", opcoes)
    assert r.is_success, r.text
    return r


def pacote(pessoa, pid: str, **opcoes) -> dict[str, bytes]:
    with zipfile.ZipFile(io.BytesIO(exportar(pessoa, pid, **opcoes).content)) as z:
        return {nome: z.read(nome) for nome in z.namelist()}


def tabela_csv(pessoa, pid: str, **opcoes) -> pd.DataFrame:
    dados = pacote(pessoa, pid, **opcoes)["dados.csv"]
    return pd.read_csv(io.BytesIO(dados), sep=";", decimal=",", encoding="utf-8-sig")


def numerica(df: pd.DataFrame, nome: str) -> pd.Series:
    """Leitura independente: os códigos padrão de ausentes (-7 e -9) viram NaN."""
    return pd.to_numeric(df[nome]).mask(lambda x: x.isin([-7, -9]))


def analisar(pessoa, pid: str, filtros: dict | None = None, **pedido) -> dict:
    return pessoa.ok("POST", f"/pesquisas/{pid}/analises", {"pedido": pedido, "filtros": filtros or {}})


def perto(a, b, caminho="") -> None:
    """Compara números (com tolerância), listas e dicionários; None e NaN contam como iguais."""
    if isinstance(a, dict):
        assert isinstance(b, dict) and a.keys() == b.keys(), caminho
        for k in a:
            perto(a[k], b[k], f"{caminho}.{k}")
    elif isinstance(a, list | tuple):
        assert len(a) == len(b), caminho
        for i, (x, y) in enumerate(zip(a, b, strict=True)):
            perto(x, y, f"{caminho}[{i}]")
    elif a is None or (isinstance(a, float) and math.isnan(a)):
        assert b is None or (isinstance(b, float) and math.isnan(b)), f"{caminho}: {a} != {b}"
    elif isinstance(a, int | float) and not isinstance(a, bool):
        assert math.isclose(a, b, rel_tol=TOLERANCIA, abs_tol=TOLERANCIA), f"{caminho}: {a} != {b}"
    else:
        assert a == b, f"{caminho}: {a} != {b}"


# --------------------------------------------------------------------------------------------- conjunto


def test_variaveis_chegam_tratadas_para_a_tela(estudo):
    tela = estudo["pesquisadora"].ok("GET", f"/pesquisas/{estudo['pid']}/analise")
    assert tela["formularios"] == N and tela["versoes"] == [1]
    por_nome = {v["nome"]: v for v in tela["variaveis"]}
    assert "nome" not in por_nome and "documento" not in por_nome  # removidas
    assert por_nome["cpf"]["tipo"] == "codigo" and por_nome["cpf"]["papel"] == "outro"
    assert por_nome["idade"]["tipo"] == "faixa" and por_nome["idade"]["papel"] == "ordinal"
    assert all(o["valor"] % 10 == 0 for o in por_nome["idade"]["opcoes"])
    assert por_nome["nascimento"]["tipo"] == "ano" and por_nome["nascimento"]["papel"] == "escalar"
    assert [por_nome[f"culturas_{k}"]["papel"] for k in (1, 2, 3)] == ["opcao"] * 3
    assert por_nome["l1"]["opcoes"][0] == {"valor": 1, "rotulo": "1 (Discordo totalmente)"}
    assert {c["nome"] for c in tela["coletores"]} == {"Ana Analise", "Bia Analise"}
    assert tela["pode_identificada"] is False
    assert estudo["coordenacao"].ok("GET", f"/pesquisas/{estudo['pid']}/analise")["pode_identificada"] is True


# --------------------------------------------------------------------------------- cálculo independente


def test_tecnicas_conferem_com_calculo_independente_sobre_o_csv(estudo):
    pid, quem = estudo["pid"], estudo["pesquisadora"]
    df = tabela_csv(quem, pid)
    assert len(df) == N
    renda, area, sexo, esc = (numerica(df, n) for n in ("renda", "area", "sexo", "escolaridade"))

    # Descritiva.
    x = renda.dropna()
    r = analisar(quem, pid, tecnica="descritiva", variaveis=["renda"])["resumo"]
    t = stats.t.ppf(0.975, len(x) - 1) * x.std(ddof=1) / math.sqrt(len(x))
    perto(
        [r["n"], r["media"], r["mediana"], r["desvio_padrao"], r["variancia"], r["q1"], r["q3"], r["minimo"]],
        [len(x), x.mean(), x.median(), x.std(ddof=1), x.var(ddof=1), *np.percentile(x, [25, 75]), x.min()],
    )
    perto([r["assimetria"], r["curtose"]], [stats.skew(x, bias=False), stats.kurtosis(x, bias=False)])
    perto([r["ic95_inferior"], r["ic95_superior"]], [x.mean() - t, x.mean() + t])

    # Frequências.
    r = analisar(quem, pid, tecnica="frequencias", variaveis=["escolaridade"])["resumo"]
    assert r["frequencias"] == [int((esc == k).sum()) for k in (1, 2, 3, 4)]

    # Qui-quadrado e V de Cramér.
    titulo = numerica(df, "titulo")
    tabela = pd.crosstab(sexo, titulo).to_numpy()
    qui2, p, gl, _ = stats.chi2_contingency(tabela, correction=False)
    r = analisar(quem, pid, tecnica="contingencia", variaveis=["sexo", "titulo"])["resumo"]
    perto([r["qui_quadrado"], r["p"], r["gl"]], [qui2, p, gl])
    perto(r["v_de_cramer"], math.sqrt(qui2 / (tabela.sum() * (min(tabela.shape) - 1))))
    perto(r["fisher_p"], stats.fisher_exact(tabela).pvalue)

    # Correlações (pares completos).
    pares = pd.DataFrame({"renda": renda, "area": area}).dropna()
    for metodo, funcao in (("pearson", stats.pearsonr), ("spearman", stats.spearmanr), ("kendall", stats.kendalltau)):
        r = analisar(quem, pid, tecnica="correlacao", variaveis=["renda", "area"], metodo=metodo)["resumo"]
        esperado = funcao(pares.renda, pares.area)
        perto([r["r"][0][1], r["p"][0][1], r["n"]], [esperado.statistic, esperado.pvalue, len(pares)])

    # Dois grupos.
    grupos = [renda[(sexo == k) & renda.notna()] for k in (1, 2)]
    r = analisar(quem, pid, tecnica="t_welch", variaveis=["renda"], grupo="sexo")["resumo"]
    w = stats.ttest_ind(*grupos, equal_var=False)
    perto([r["t"], r["p"], r["gl"]], [w.statistic, w.pvalue, w.df])
    a, b = grupos  # d de Cohen com o desvio padrão combinado (COHEN, 1988)
    combinado = math.sqrt(((len(a) - 1) * a.var(ddof=1) + (len(b) - 1) * b.var(ddof=1)) / (len(a) + len(b) - 2))
    perto(r["d_de_cohen"], (a.mean() - b.mean()) / combinado)
    r = analisar(quem, pid, tecnica="mann_whitney", variaveis=["renda"], grupo="sexo")["resumo"]
    u = stats.mannwhitneyu(*grupos, alternative="two-sided")
    perto([r["u"], r["p"]], [u.statistic, u.pvalue])
    perto(r["r_bisserial"], 2 * u.statistic / (len(grupos[0]) * len(grupos[1])) - 1)

    # Três ou mais grupos.
    grupos = [renda[(esc == k) & renda.notna()] for k in (1, 2, 3, 4)]
    r = analisar(quem, pid, tecnica="anova", variaveis=["renda"], grupo="escolaridade")["resumo"]
    f = stats.f_oneway(*grupos)
    todos = pd.concat(grupos)
    eta2 = sum(len(g) * (g.mean() - todos.mean()) ** 2 for g in grupos) / ((todos - todos.mean()) ** 2).sum()
    perto([r["f"], r["p"], r["eta_quadrado"]], [f.statistic, f.pvalue, eta2])
    r = analisar(quem, pid, tecnica="kruskal", variaveis=["renda"], grupo="escolaridade")["resumo"]
    h = stats.kruskal(*grupos)
    n = len(todos)
    perto([r["h"], r["p"], r["epsilon_quadrado"]], [h.statistic, h.pvalue, h.statistic * (n + 1) / (n**2 - 1)])

    # Normalidade.
    r = analisar(quem, pid, tecnica="shapiro", variaveis=["renda"])["resumo"]
    s = stats.shapiro(x)
    perto([r["w"], r["p"]], [s.statistic, s.pvalue])

    # Alfa de Cronbach, pela fórmula (CRONBACH, 1951).
    itens = pd.DataFrame({f"l{k}": numerica(df, f"l{k}") for k in range(1, 5)}).dropna()
    k = itens.shape[1]
    alfa = k / (k - 1) * (1 - itens.var(ddof=1).sum() / itens.sum(axis=1).var(ddof=1))
    r = analisar(quem, pid, tecnica="cronbach", variaveis=["l1", "l2", "l3", "l4"])["resumo"]
    perto(r["alfa"], alfa)


def test_csv_lido_pelo_modulo_csv_bate_com_o_pandas(estudo):
    """Segunda leitura, sem pandas: separador, aspas, vírgula decimal e marca de ordem de bytes."""
    bruto = pacote(estudo["pesquisadora"], estudo["pid"])["dados.csv"]
    assert bruto.startswith(b"\xef\xbb\xbf") and b"\r\n" in bruto
    linhas_csv = list(csv.reader(io.StringIO(bruto.decode("utf-8-sig"), newline=""), delimiter=";"))
    cabecalho, corpo = linhas_csv[0], linhas_csv[1:]
    assert len(corpo) == N and len({len(x) for x in linhas_csv}) == 1
    i = cabecalho.index("renda")
    lidos = sorted(float(x[i].replace(",", ".")) for x in corpo)
    df = tabela_csv(estudo["pesquisadora"], estudo["pid"])
    assert lidos == sorted(df["renda"].tolist())
    assert any("," in x[i] for x in corpo)  # vírgula decimal
    assert sum(x[i] == "-9" for x in corpo) == sum(1 for i_ in range(N) if i_ % 7 == 3)  # "Sem resposta"


# ------------------------------------------------------------------------------------------------- script


@pytest.mark.parametrize(
    "pedido",
    [
        {"tecnica": "descritiva", "variaveis": ["renda"]},
        {"tecnica": "frequencias", "variaveis": ["escolaridade"]},
        {"tecnica": "frequencias", "variaveis": ["culturas"]},
        {"tecnica": "contingencia", "variaveis": ["sexo", "titulo"]},
        {"tecnica": "correlacao", "variaveis": ["renda", "area", "l1"], "metodo": "spearman"},
        {"tecnica": "t_welch", "variaveis": ["renda"], "grupo": "sexo"},
        {"tecnica": "mann_whitney", "variaveis": ["area"], "grupo": "titulo"},
        {"tecnica": "anova", "variaveis": ["renda"], "grupo": "escolaridade"},
        {"tecnica": "kruskal", "variaveis": ["area"], "grupo": "escolaridade", "grupos": [1, 2, 4]},
        {"tecnica": "shapiro", "variaveis": ["area"]},
        {"tecnica": "cronbach", "variaveis": ["l1", "l2", "l3", "l4"]},
    ],
    ids=lambda p: p["tecnica"] + "-" + "-".join(p["variaveis"]),
)
def test_script_baixado_reproduz_o_resultado(estudo, pedido, tmp_path):
    pid, quem = estudo["pid"], estudo["pesquisadora"]
    filtros = {"municipio": CAUCAIA}
    resultado = analisar(quem, pid, filtros, **pedido)
    script = quem.ok("POST", f"/pesquisas/{pid}/analises/script", {"pedido": pedido, "filtros": filtros})
    (tmp_path / script["arquivo"]).write_text(script["codigo"], encoding="utf-8")
    # O CSV completo: o próprio script aplica o filtro de município.
    (tmp_path / "dados.csv").write_bytes(pacote(quem, pid)["dados.csv"])
    # O script foi gerado pela plataforma e é justamente o que o teste confere; roda isolado (-I) numa pasta temporária.
    saida = subprocess.run(  # noqa: S603
        [sys.executable, "-I", script["arquivo"], "dados.csv"],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert saida.returncode == 0, saida.stderr
    perto(json.loads(saida.stdout), resultado["resumo"])


def test_script_nao_executa_o_nome_da_pesquisa(pesquisadora, tmp_path):
    """O nome é escrito pela coordenação; o script roda no computador de outra pessoa."""
    # O nome imita uma tentativa de injeção; nada aqui é executado (o teste só compila o script gerado).
    pid = nova(pesquisadora, nome='Teste"""\nimport os; os.system("echo invadido")\n"""')
    publicar_formulario(pesquisadora, f"/pesquisas/{pid}", FORMULARIO)
    script = pesquisadora.ok(
        "POST", f"/pesquisas/{pid}/analises/script", {"pedido": {"tecnica": "descritiva", "variaveis": ["renda"]}}
    )
    linhas_com_nome = [x for x in script["codigo"].splitlines() if "invadido" in x]
    assert linhas_com_nome and all(x.startswith("# ") for x in linhas_com_nome)
    compile(script["codigo"], script["arquivo"], "exec")


# ---------------------------------------------------------------------------------------- pseudonimização


def _todo_o_texto(arquivos: dict[str, bytes]) -> str:
    return "\n".join(b.decode("utf-8-sig") for b in arquivos.values())


def _texto_do_xlsx(conteudo: bytes) -> tuple[list[str], str]:
    from openpyxl import load_workbook

    livro = load_workbook(io.BytesIO(conteudo), read_only=True)
    celulas = [str(c) for folha in livro.worksheets for linha in folha.iter_rows(values_only=True) for c in linha]
    return livro.sheetnames, "\n".join(celulas)


def test_nenhum_dado_sensivel_em_claro_na_exportacao_pseudonimizada(estudo):
    pid, quem, respostas = estudo["pid"], estudo["pesquisadora"], estudo["respostas"]
    textos = [
        _todo_o_texto(pacote(quem, pid, formato="csv")),
        _todo_o_texto(pacote(quem, pid, formato="csv", rotulos=True)),
        _todo_o_texto(pacote(quem, pid, formato="tsv", coordenadas="arredondadas")),
        _texto_do_xlsx(exportar(quem, pid, formato="xlsx", rotulos=True).content)[1],
    ]
    for texto in textos:
        for r in respostas:
            digitos = r["cpf"].replace(".", "").replace("-", "")
            for proibido in (r["cpf"], digitos, r["nome"], r["nascimento"]):
                assert proibido not in texto, proibido
        assert "Comentario de campo sigiloso" not in texto
    # Lista de mídias: só as fotos do lote; a do documento (removida) não entra.
    midias = list(csv.DictReader(io.StringIO(pacote(quem, pid)["midias.csv"].decode("utf-8-sig")), delimiter=";"))
    assert len(midias) == 3 and {m["variavel"] for m in midias} == {"foto"}
    df = tabela_csv(quem, pid)
    assert "nome" not in df.columns and "documento" not in df.columns and "comentario" not in df.columns
    assert "latitude" not in df.columns  # padrão: só o município
    assert set(df["idade"]) <= {10, 20, 30, 40, 50, 60, 70, 80, 90}
    assert set(df["nascimento"]) <= set(range(1950, 2000))
    assert df["cpf"].str.fullmatch(r"[0-9a-f]{16}").all()
    # Coordenadas exatas só na identificada.
    r = quem.chamar("POST", f"/pesquisas/{pid}/exportacoes", {"coordenadas": "exatas"})
    assert r.status_code == 403


def test_mesmo_cpf_mesmo_codigo_na_pesquisa_e_outro_codigo_em_outra(estudo, pesquisadora, fabrica):
    pid, ana = estudo["pid"], estudo["ana"]
    cpf = estudo["respostas"][0]["cpf"]
    # O mesmo CPF digitado só com números, em outro formulário da mesma pesquisa.
    repetido = respostas_de(0, random.Random(1)) | {  # noqa: S311 — dados de teste
        "cpf": cpf.replace(".", "").replace("-", "")
    }
    enviar(ana, [envio(pid, revisoes=[revisao(repetido)])])
    df = tabela_csv(estudo["pesquisadora"], pid)
    codigos = df.groupby("cpf").size()
    assert codigos.max() == 2 and len(codigos) == N
    codigo = codigos.idxmax()
    # Outra pesquisa, mesmo CPF: outro código.
    pessoa = fabrica("campo", "Caio Analise")
    outra = nova(pesquisadora, nome="Outra pesquisa fictícia")
    pesquisadora.ok("POST", f"/pesquisas/{outra}/membros", {"email": pessoa.email, "papel": "campo"})
    publicar_formulario(pesquisadora, f"/pesquisas/{outra}", FORMULARIO)
    pesquisadora.ok("POST", f"/pesquisas/{outra}/situacao", {"situacao": "em_coleta"})
    enviar(pessoa.com_aparelho(), [envio(outra, revisoes=[revisao(repetido)])])
    codigo_outra = tabela_csv(pesquisadora, outra)["cpf"].iloc[0]
    assert codigo_outra != codigo
    # Conferência independente do HMAC-SHA-256 com a chave da pesquisa derivada por HKDF-SHA-256 (RFC 5869).
    for pesquisa, esperado in ((pid, codigo), (outra, codigo_outra)):
        chave = HKDF(
            algorithm=hashes.SHA256(),
            length=32,
            salt=None,
            info=b"trabalho-de-campo/pseudonimizacao/pesquisa/" + pesquisa.encode(),
        ).derive(os.environ["CHAVE_PSEUDONIMIZACAO"].encode())
        digitos = cpf.replace(".", "").replace("-", "")
        assert hmac.new(chave, digitos.encode(), hashlib.sha256).hexdigest()[:16] == esperado


# ------------------------------------------------------------------------------------------------ formatos


def test_chave_mestra_curta_e_recusada():
    from fastapi import HTTPException

    from app.dominio import pseudonimo

    with pytest.raises(HTTPException) as erro:
        pseudonimo.chave_da_pesquisa("00000000-0000-0000-0000-000000000001", mestra="senha123")
    assert erro.value.status_code == 503 and "senha123" not in erro.value.detail
    assert len(pseudonimo.chave_da_pesquisa("00000000-0000-0000-0000-000000000001", mestra="x" * 32)) == 32


def test_csv_tsv_e_xlsx_abrem_como_esperado(estudo):
    pid, quem = estudo["pid"], estudo["pesquisadora"]
    r = exportar(quem, pid)
    assert r.headers["content-type"] == "application/zip"
    assert 'filename="pesquisa-ficticia-de-analise-' in r.headers["content-disposition"]
    arquivos = pacote(quem, pid)
    assert set(arquivos) == {"dados.csv", "dicionario.csv", "metadados.csv", "midias.csv"}
    assert all(b.startswith(b"\xef\xbb\xbf") for b in arquivos.values())
    df = tabela_csv(quem, pid)
    assert df["renda"].dtype == float and df["sexo"].dtype == int
    dicionario = pd.read_csv(io.BytesIO(arquivos["dicionario.csv"]), sep=";", encoding="utf-8-sig", dtype=str)
    linha_l1 = dicionario.set_index("variavel").loc["l1"]
    assert linha_l1["valores"] == "1 a 5 (1 = Discordo totalmente; 5 = Concordo totalmente)"
    assert "30 a 39" in dicionario.set_index("variavel").loc["idade", "valores"]
    metadados = arquivos["metadados.csv"].decode("utf-8-sig")
    assert "Pseudonimizado" in metadados and "Pesquisa fictícia de análise" in metadados
    # Rótulos.
    rotulos = tabela_csv(quem, pid, rotulos=True)
    assert set(rotulos["sexo"]) == {"Feminino", "Masculino"}
    assert (rotulos.loc[rotulos["titulo"] == "Não", "ano_titulo"] == -7).all()  # número: fica o código
    assert set(rotulos["l1"]) <= {1, 2, 3, 4, 5}  # a escala continua numérica
    # TSV: tabulação, ponto decimal e sem marca de ordem de bytes.
    tsv = pacote(quem, pid, formato="tsv")["dados.tsv"]
    assert not tsv.startswith(b"\xef\xbb\xbf")
    lido = pd.read_csv(io.BytesIO(tsv), sep="\t")
    perto(sorted(lido["renda"]), sorted(df["renda"]))
    # XLSX: quatro planilhas e números como números.
    from openpyxl import load_workbook

    livro = load_workbook(io.BytesIO(exportar(quem, pid, formato="xlsx").content), read_only=True)
    assert livro.sheetnames == ["Dados", "Dicionário", "Metadados", "Mídias"]
    linhas_xlsx = list(livro["Dados"].iter_rows(values_only=True))
    i = linhas_xlsx[0].index("renda")
    assert all(isinstance(x[i], int | float) for x in linhas_xlsx[1:])
    perto(sorted(x[i] for x in linhas_xlsx[1:]), sorted(df["renda"]))


FORMULAS = ['=HIPERLINK("http://exemplo.invalido";"abrir")', "+1", "-2+3", "@SOMA(1;2)", "＝1+1", "\tx", "\nx"]


@pytest.mark.parametrize("formato", ["csv", "tsv"])
def test_texto_que_parece_formula_chega_como_texto_no_csv_e_no_tsv(formato):
    """OWASP (2026): tabulação na frente, dentro do campo entre aspas; números negativos continuam números."""
    from app.analise import exportar as modulo

    estrategia = modulo.FORMATOS[formato]()
    linhas = [["obs", "n"], *([t, -7] for t in FORMULAS), ["texto comum; com separador", 1.5]]
    bruto = estrategia.escrever(linhas).decode("utf-8-sig")
    lidas = list(csv.reader(io.StringIO(bruto, newline=""), delimiter=estrategia.separador))
    assert [linha[0] for linha in lidas[1:-1]] == ["\t" + t for t in FORMULAS]
    assert lidas[-1][0] == "texto comum; com separador"
    assert all(linha[1] == "-7" for linha in lidas[1:-1])  # o código de ausente não ganha proteção
    for t in FORMULAS[:5]:
        assert f'"\t{t.replace(chr(34), chr(34) * 2)}"' in bruto  # entre aspas, com a tabulação dentro


def test_texto_que_parece_formula_chega_como_texto_no_xlsx():
    from openpyxl import load_workbook

    from app.analise import exportar as modulo

    conteudo, _, _ = modulo.Xlsx().pacote({"dados": [["obs"], *([t] for t in FORMULAS)]})
    celulas = [linha[0] for linha in load_workbook(io.BytesIO(conteudo))["Dados"].iter_rows(min_row=2)]
    assert [c.value for c in celulas] == FORMULAS and all(c.data_type == "s" for c in celulas)


def test_nao_se_aplica_e_sem_resposta_recebem_os_codigos_da_pesquisa(estudo):
    pid, coordenacao, quem = estudo["pid"], estudo["coordenacao"], estudo["pesquisadora"]
    df = tabela_csv(quem, pid)
    # ano_titulo só aparece para quem tem título: os demais são "Não se aplica".
    assert (df.loc[df["titulo"] == 2, "ano_titulo"] == -7).all()
    assert (df.loc[df["titulo"] == 1, "ano_titulo"] > 1900).all()
    # Códigos próprios da pesquisa.
    novos = {"nsa_numero": -77, "sr_numero": -99, "nsa_texto": "NA", "sr_texto": "SR"}
    r = quem.chamar("PUT", f"/pesquisas/{pid}/ausentes", novos)
    assert r.status_code == 403  # só a coordenação
    assert coordenacao.ok("PUT", f"/pesquisas/{pid}/ausentes", novos) == novos
    try:
        df = pd.read_csv(io.BytesIO(pacote(quem, pid)["dados.csv"]), sep=";", decimal=",", encoding="utf-8-sig")
        assert (df.loc[df["titulo"] == 2, "ano_titulo"] == -77).all()
        assert (df["renda"] == -99).sum() == sum(1 for i in range(N) if i % 7 == 3)
        # O script usa os códigos da pesquisa.
        script = quem.ok(
            "POST", f"/pesquisas/{pid}/analises/script", {"pedido": {"tecnica": "descritiva", "variaveis": ["renda"]}}
        )
        assert "AUSENTES_NUMERO = [-77, -99]" in script["codigo"]
        # Código que pode ser uma resposta válida e códigos iguais são recusados.
        for errado in ({"nsa_numero": 1, "sr_numero": -99}, {"nsa_numero": 2000, "sr_numero": -99},
                       {"nsa_numero": -99, "sr_numero": -99}):  # fmt: skip
            r = coordenacao.chamar("PUT", f"/pesquisas/{pid}/ausentes", novos | errado)
            assert r.status_code == 422, r.text
    finally:
        coordenacao.ok("PUT", f"/pesquisas/{pid}/ausentes", {"nsa_numero": -7, "sr_numero": -9, "nsa_texto": "NSA",
                                                             "sr_texto": ""})  # fmt: skip


def test_pergunta_que_nao_existia_na_versao_respondida_e_nao_se_aplica(pesquisadora, fabrica):
    pessoa = fabrica("campo", "Davi Analise")
    pid = nova(pesquisadora, nome="Pesquisa fictícia com duas versões")
    pesquisadora.ok("POST", f"/pesquisas/{pid}/membros", {"email": pessoa.email, "papel": "campo"})
    simples = {"titulo": "v1", "secoes": [{"titulo": "A", "perguntas": [FORMULARIO["secoes"][0]["perguntas"][4]]}]}
    publicar_formulario(pesquisadora, f"/pesquisas/{pid}", simples)
    pesquisadora.ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})
    davi = pessoa.com_aparelho()
    enviar(davi, [envio(pid, revisoes=[revisao({"sexo": 1})])])
    nova_pergunta = {"variavel": "agua", "enunciado": "Tem água?", "tipo": "escolha_unica",
                     "opcoes": [{"valor": 1, "rotulo": "Sim"}, {"valor": 2, "rotulo": "Não"}]}  # fmt: skip
    segunda = simples | {"secoes": [{"titulo": "A", "perguntas": simples["secoes"][0]["perguntas"] + [nova_pergunta]}]}
    assert publicar_formulario(pesquisadora, f"/pesquisas/{pid}", segunda) == 2
    enviar(davi, [envio(pid, revisoes=[revisao({"sexo": 2, "agua": 1})]) | {"versao": 2}])
    df = tabela_csv(pesquisadora, pid)
    assert sorted(zip(df["versao"], df["agua"], strict=True)) == [(1, -7), (2, 1)]


# ------------------------------------------------------------------------------- gráficos e relatório


def test_grafico_em_svg_e_png_com_a_tabela(estudo):
    pid, quem = estudo["pid"], estudo["pesquisadora"]
    g = quem.ok("POST", f"/pesquisas/{pid}/graficos", {"pedido": {"tipo": "barras", "variaveis": ["escolaridade"]}})
    assert "<svg" in g["svg"][:400] and "<script" not in g["svg"]
    df = tabela_csv(quem, pid)
    assert [linha[1] for linha in g["tabela"]["linhas"]] == [int((df["escolaridade"] == k).sum()) for k in (1, 2, 3, 4)]
    assert g["descricao"]
    r = quem.chamar(
        "POST",
        f"/pesquisas/{pid}/graficos",
        {"pedido": {"tipo": "likert", "variaveis": ["l1", "l2", "l3", "l4"]}, "formato": "png"},
    )
    assert r.headers["content-type"] == "image/png" and r.content.startswith(b"\x89PNG")
    for tipo, variaveis, grupo in (
        ("setores", ["sexo"], None),
        ("histograma", ["renda"], None),
        ("caixa", ["renda"], "escolaridade"),
        ("dispersao", ["renda", "area"], None),
        ("linha", [], None),
        ("barras", ["idade"], None),
    ):
        g = quem.ok("POST", f"/pesquisas/{pid}/graficos", {"pedido": {"tipo": tipo, "variaveis": variaveis,
                                                                       "grupo": grupo}})  # fmt: skip
        assert g["tabela"]["linhas"], tipo
    # Variável que não serve para o gráfico.
    r = quem.chamar("POST", f"/pesquisas/{pid}/graficos", {"pedido": {"tipo": "histograma", "variaveis": ["cpf"]}})
    assert r.status_code == 422


def test_relatorio_em_pdf_refaz_os_itens_no_servidor(estudo):
    from pypdf import PdfReader

    pid, quem = estudo["pid"], estudo["pesquisadora"]
    caucaia = {"municipio": CAUCAIA}
    corpo = {
        "itens": [
            {"filtros": caucaia, "analise": {"tecnica": "anova", "variaveis": ["renda"], "grupo": "escolaridade"}},
            {"filtros": caucaia, "grafico": {"tipo": "barras", "variaveis": ["escolaridade"]}},
            {"analise": {"tecnica": "frequencias", "variaveis": ["culturas"]}},
        ],
    }
    r = quem.chamar("POST", f"/pesquisas/{pid}/relatorios", corpo)
    assert r.is_success, r.text
    assert r.headers["content-type"] == "application/pdf" and "-relatorio.pdf" in r.headers["content-disposition"]
    texto = "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(r.content)).pages)
    assert "Relatório de análise" in texto and "Pesquisa fictícia de análise" in texto
    assert "Município: Caucaia" in texto and "ANOVA de um fator" in texto and "Barras de escolaridade" in texto
    todos = len(tabela_csv(quem, pid))  # outro teste pode ter incluído um formulário no estudo
    assert f"Formulários com os filtros: {todos}. Filtros: nenhum." in texto
    for resposta in estudo["respostas"]:
        assert resposta["cpf"] not in texto and resposta["nome"] not in texto
    r = quem.chamar("POST", f"/pesquisas/{pid}/relatorios", {"itens": [{}]})
    assert r.status_code == 422


# ----------------------------------------------------------------------------------- filtros e permissões


def test_filtros_por_municipio_coletor_periodo_e_subgrupo(estudo):
    pid, quem = estudo["pid"], estudo["pesquisadora"]
    df = tabela_csv(quem, pid)
    base = {"tecnica": "frequencias", "variaveis": ["sexo"]}
    assert analisar(quem, pid, {"municipio": BREJO_SANTO}, **base)["n"] == (df["municipio_codigo"] == BREJO_SANTO).sum()
    ana = df.loc[df["coletor"] == "Ana Analise", "coletor_id"].iloc[0]
    assert analisar(quem, pid, {"coletor": ana}, **base)["n"] == (df["coletor_id"] == ana).sum()
    hoje = agora().date().isoformat()
    assert (
        analisar(quem, pid, {"inicio": hoje, "fim": hoje}, **base)["n"]
        == df["finalizada_em"].str.startswith(hoje).sum()
    )
    sub = analisar(quem, pid, {"variavel": "escolaridade", "valor": 4}, **base)
    assert sub["n"] == (df["escolaridade"] == 4).sum() and sub["filtros"] == ["Subgrupo: escolaridade = Superior"]
    r = quem.chamar("POST", f"/pesquisas/{pid}/analises", {"pedido": base, "filtros": {"variavel": "sexo"}})
    assert r.status_code == 422


def test_exportacao_identificada_so_pela_coordenacao_e_com_auditoria(estudo):
    pid, coordenacao, quem = estudo["pid"], estudo["coordenacao"], estudo["pesquisadora"]
    r = quem.chamar("POST", f"/pesquisas/{pid}/exportacoes", {"identificada": True})
    assert r.status_code == 403
    r = estudo["ana"].chamar("POST", f"/pesquisas/{pid}/analises", {"pedido": {"tecnica": "descritiva",
                                                                                "variaveis": ["renda"]}})  # fmt: skip
    assert r.status_code == 403
    df = tabela_csv(coordenacao, pid, identificada=True, coordenadas="exatas")
    assert estudo["respostas"][1]["cpf"] in set(df["cpf"]) and "nome" in df.columns and "comentario" in df.columns
    assert df["latitude"].notna().all()
    with motor().connect() as banco:
        registros = linhas(
            banco,
            "select ator_id::text as ator, acao, detalhes from auditoria where entidade_id = :p"
            " and acao like 'exportar%' order by id",
            p=pid,
        )
    acoes = {(r["ator"], r["acao"]) for r in registros}
    assert (coordenacao.id, "exportar_identificados") in acoes and (quem.id, "exportar_pseudonimizados") in acoes
    identificada = next(r for r in registros if r["acao"] == "exportar_identificados")
    assert identificada["detalhes"]["coordenadas"] == "exatas" and identificada["detalhes"]["formularios"] >= N
