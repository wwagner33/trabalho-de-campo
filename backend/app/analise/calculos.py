"""Cálculos das técnicas de análise (plano, seções 6.5.1 e 6.5.2): funções puras sobre NumPy, pandas e SciPy.

Este arquivo não importa nada da plataforma. O botão "Ver script" copia o código destas funções para o script que o
pesquisador baixa (app/analise/script.py): a plataforma e o script fazem exatamente a mesma conta, e o teste
automatizado confere que o script, rodado sobre o CSV exportado, chega aos mesmos números.

Convenções: desvio padrão e variância amostrais (n - 1); quartis por interpolação linear (tipo 7 de HYNDMAN; FAN,
1996, o padrão do R e do NumPy); assimetria e curtose corrigidas para a amostra (G1 e G2 de JOANES; GILL, 1998, as do
SPSS e do Excel); qui-quadrado sem a correção de Yates; testes bilaterais. Valor indefinido sai como None.
"""

import warnings

import numpy as np
import pandas as pd


class _StatsTardio:
    """`scipy.stats` carregado só no primeiro cálculo que o usa (carga tardia; FOWLER, 2002).

    O SciPy leva cerca de 1,3 s para carregar; sem isto, até a lista de técnicas da tela de análise o esperava
    (medição da Fase 6). Os corpos das funções continuam a escrever `stats.`, iguais aos do script baixado, que
    importa o SciPy normalmente (app/analise/script.py). No primeiro uso, o nome passa a apontar para o módulo.
    """

    def __getattr__(self, nome):
        from scipy import stats as modulo

        globals()["stats"] = modulo
        return getattr(modulo, nome)


stats = _StatsTardio()


def numero(x):
    """Número para JSON: float, ou None quando não definido (por exemplo, desvio padrão de um só caso)."""
    if x is None:
        return None
    x = float(x)
    return x if np.isfinite(x) else None


def descritiva(x):
    """Resumo de uma variável escalar: posição, dispersão, forma e intervalo de 95% da média (distribuição t)."""
    x = np.asarray(x, dtype=float)
    n = len(x)
    if n == 0:
        return {"n": 0}
    valores, contagens = np.unique(x, return_counts=True)
    modas = valores[contagens == contagens.max()]
    q1, mediana, q3 = np.percentile(x, [25, 50, 75])
    dp = x.std(ddof=1) if n > 1 else np.nan
    margem = stats.t.ppf(0.975, n - 1) * dp / np.sqrt(n) if n > 1 else np.nan
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        assimetria = stats.skew(x, bias=False) if n > 2 and dp > 0 else np.nan
        curtose = stats.kurtosis(x, fisher=True, bias=False) if n > 3 and dp > 0 else np.nan
    return {
        "n": n,
        "media": numero(x.mean()),
        "mediana": numero(mediana),
        # Sem valor repetido (comum em renda, área), não há moda: todos empatariam.
        "moda": numero(modas[0]) if contagens.max() > 1 or n == 1 else None,
        "modas": int(len(modas)) if contagens.max() > 1 or n == 1 else 0,
        "desvio_padrao": numero(dp),
        "variancia": numero(x.var(ddof=1) if n > 1 else np.nan),
        "minimo": numero(x.min()),
        "maximo": numero(x.max()),
        "q1": numero(q1),
        "q3": numero(q3),
        "amplitude_interquartil": numero(q3 - q1),
        "assimetria": numero(assimetria),
        "curtose": numero(curtose),
        "ic95_inferior": numero(x.mean() - margem),
        "ic95_superior": numero(x.mean() + margem),
    }


def frequencias(x, valores):
    """Frequências absolutas, percentuais e percentuais acumulados, na ordem de `valores`."""
    x = pd.Series(x, dtype=float).dropna()
    n = len(x)
    contagens = [int((x == v).sum()) for v in valores]
    percentuais = [100 * c / n if n else None for c in contagens]
    acumulados = list(np.cumsum([p or 0 for p in percentuais])) if n else [None] * len(valores)
    return {
        "n": n,
        "valores": [numero(v) for v in valores],
        "frequencias": contagens,
        "percentuais": [numero(p) for p in percentuais],
        "acumulados": [numero(a) for a in acumulados],
    }


def multipla(colunas):
    """Múltipla escolha: quantos marcaram cada opção, entre os que responderam (a soma pode passar de 100%)."""
    respondentes = pd.DataFrame(colunas, dtype=float).dropna()
    n = len(respondentes)
    marcados = [int(respondentes[c].sum()) for c in respondentes.columns]
    return {
        "n": n,
        "colunas": list(respondentes.columns),
        "frequencias": marcados,
        "percentuais": [numero(100 * m / n) if n else None for m in marcados],
    }


def contingencia(a, b, linhas, colunas):
    """Tabela de contingência, qui-quadrado de independência e V de Cramér; teste exato de Fisher na tabela 2 x 2."""
    dados = pd.DataFrame({"a": pd.Series(a, dtype=float), "b": pd.Series(b, dtype=float)}).dropna()
    tabela = np.array([[int(((dados.a == x) & (dados.b == y)).sum()) for y in colunas] for x in linhas])
    n = int(tabela.sum())
    resultado = {"n": n, "tabela": tabela.tolist()}
    # Linhas e colunas sem nenhum caso não entram no teste (frequência esperada zero).
    t = tabela[tabela.sum(axis=1) > 0][:, tabela.sum(axis=0) > 0]
    if t.ndim < 2 or t.shape[0] < 2 or t.shape[1] < 2:
        return resultado | {"qui_quadrado": None, "gl": None, "p": None, "v_de_cramer": None}
    qui, p, gl, esperadas = stats.chi2_contingency(t, correction=False)
    resultado |= {
        "qui_quadrado": numero(qui),
        "gl": int(gl),
        "p": numero(p),
        "v_de_cramer": numero(np.sqrt(qui / (n * (min(t.shape) - 1)))),
        "esperadas_abaixo_de_5": int((esperadas < 5).sum()),
        "celulas": int(esperadas.size),
        "menor_esperada": numero(esperadas.min()),
    }
    if t.shape == (2, 2):
        razao, p_exato = stats.fisher_exact(t)
        resultado |= {"fisher_p": numero(p_exato), "razao_de_chances": numero(razao)}
    return resultado


def correlacao(dados, metodo):
    """Correlação de Pearson, Spearman ou Kendall (tau-b) entre cada par, com os casos completos em todas."""
    dados = pd.DataFrame(dados, dtype=float).dropna()
    nomes = list(dados.columns)
    funcao = {"pearson": stats.pearsonr, "spearman": stats.spearmanr, "kendall": stats.kendalltau}[metodo]
    k = len(nomes)
    r = [[1.0 if i == j else None for j in range(k)] for i in range(k)]
    p = [[None] * k for _ in range(k)]
    for i in range(k):
        for j in range(i + 1, k):
            x, y = dados[nomes[i]], dados[nomes[j]]
            if len(dados) < 3 or x.nunique() < 2 or y.nunique() < 2:
                continue
            res = funcao(x, y)
            r[i][j] = r[j][i] = numero(res.statistic)
            p[i][j] = p[j][i] = numero(res.pvalue)
    return {"n": len(dados), "variaveis": nomes, "metodo": metodo, "r": r, "p": p}


def t_welch(a, b):
    """Teste t de Welch (variâncias diferentes) e d de Cohen com o desvio padrão combinado."""
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    n1, n2 = len(a), len(b)
    res = stats.ttest_ind(a, b, equal_var=False)
    combinado = np.sqrt(((n1 - 1) * a.var(ddof=1) + (n2 - 1) * b.var(ddof=1)) / (n1 + n2 - 2))
    return {
        "n1": n1,
        "n2": n2,
        "media1": numero(a.mean()),
        "media2": numero(b.mean()),
        "t": numero(res.statistic),
        "gl": numero(res.df),
        "p": numero(res.pvalue),
        "d_de_cohen": numero((a.mean() - b.mean()) / combinado) if combinado > 0 else None,
    }


def mann_whitney(a, b):
    """Teste de Mann-Whitney (bilateral) e correlação bisserial de postos: positiva se o grupo 1 tende a ser maior."""
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    n1, n2 = len(a), len(b)
    res = stats.mannwhitneyu(a, b, alternative="two-sided")
    return {
        "n1": n1,
        "n2": n2,
        "mediana1": numero(np.median(a)),
        "mediana2": numero(np.median(b)),
        "u": numero(res.statistic),
        "p": numero(res.pvalue),
        "r_bisserial": numero(2 * res.statistic / (n1 * n2) - 1),
    }


def anova(grupos):
    """ANOVA de um fator, eta ao quadrado e teste de Levene (centrado na mediana) para a igualdade das variâncias."""
    grupos = [np.asarray(g, dtype=float) for g in grupos]
    todos = np.concatenate(grupos)
    n, k = len(todos), len(grupos)
    res = stats.f_oneway(*grupos)
    media = todos.mean()
    entre = sum(len(g) * (g.mean() - media) ** 2 for g in grupos)
    total = ((todos - media) ** 2).sum()
    return {
        "n": n,
        "grupos": k,
        "ns": [len(g) for g in grupos],
        "medias": [numero(g.mean()) for g in grupos],
        "f": numero(res.statistic),
        "gl_entre": k - 1,
        "gl_dentro": n - k,
        "p": numero(res.pvalue),
        "eta_quadrado": numero(entre / total) if total > 0 else None,
        "levene_p": numero(stats.levene(*grupos).pvalue),
    }


def kruskal(grupos):
    """Teste de Kruskal-Wallis e épsilon ao quadrado (TOMCZAK; TOMCZAK, 2014)."""
    grupos = [np.asarray(g, dtype=float) for g in grupos]
    n, k = sum(len(g) for g in grupos), len(grupos)
    res = stats.kruskal(*grupos)
    return {
        "n": n,
        "grupos": k,
        "ns": [len(g) for g in grupos],
        "medianas": [numero(np.median(g)) for g in grupos],
        "h": numero(res.statistic),
        "gl": k - 1,
        "p": numero(res.pvalue),
        "epsilon_quadrado": numero(res.statistic * (n + 1) / (n**2 - 1)),
    }


def shapiro(x):
    """Teste de Shapiro-Wilk para a normalidade."""
    x = np.asarray(x, dtype=float)
    res = stats.shapiro(x)
    return {"n": len(x), "w": numero(res.statistic), "p": numero(res.pvalue)}


def _alfa(itens):
    k = itens.shape[1]
    total = itens.sum(axis=1).var(ddof=1)
    return k / (k - 1) * (1 - itens.var(ddof=1).sum() / total) if total > 0 else np.nan


def cronbach(itens):
    """Alfa de Cronbach (CRONBACH, 1951) dos itens, com os casos completos, e o alfa sem cada item."""
    itens = pd.DataFrame(itens, dtype=float).dropna()
    n, k = itens.shape
    sem = [numero(_alfa(itens.drop(columns=c))) if k > 2 else None for c in itens.columns]
    return {
        "n": n,
        "itens": k,
        "variaveis": list(itens.columns),
        "alfa": numero(_alfa(itens)) if n > 1 else None,
        "alfa_sem_o_item": sem,
    }
