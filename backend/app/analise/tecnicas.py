"""Técnicas de análise oferecidas na plataforma (plano, seções 6.5.1 e 6.5.2).

Padrões (ADR 0010):
- Estratégia e Registro: cada técnica é uma classe com a mesma interface, guardada em TECNICAS pelo nome; a API e o
  relatório escolhem a técnica pelo nome, sem condicionais espalhadas.
- Método-modelo: `Tecnica.executar` fixa os passos (conferir as variáveis, separar os casos válidos, calcular,
  apresentar e avisar); cada técnica escreve só o que é dela. As contas estão em app/analise/calculos.py, as mesmas
  que vão para o script.

Cada resultado traz o método usado, o número de casos válidos, os ausentes por tipo, a estatística, o valor-p, o
tamanho de efeito quando há e avisos quando os pressupostos não são atendidos.
"""

import warnings
from collections.abc import Callable
from dataclasses import asdict, dataclass, field

import pandas as pd
from fastapi import HTTPException

from app.analise import calculos
from app.analise.conjunto import ESCALAR, NOMINAL, NSA, OPCAO, ORDINAL, SR, Conjunto, Variavel

LIMIAR_NORMALIDADE = 0.05
CATEGORICAS = (NOMINAL, ORDINAL)


@dataclass(frozen=True)
class Pedido:
    tecnica: str
    variaveis: tuple[str, ...]
    grupo: str | None = None
    grupos: tuple[float, ...] = ()
    metodo: str = "pearson"

    def dicionario(self) -> dict:
        return asdict(self) | {"variaveis": list(self.variaveis), "grupos": list(self.grupos)}


@dataclass
class Entrada:
    """O que a função de cálculo recebe, e o mesmo escrito como código Python para o script."""

    argumentos: tuple
    codigo: str
    variaveis: list[Variavel]
    extras: dict = field(default_factory=dict)


def _lista(valores) -> str:
    return "[" + ", ".join(repr(float(v)) for v in valores) + "]"


def valores_da_variavel(c: Conjunto, v: Variavel) -> list[float]:
    """Códigos na ordem do formulário, seguidos dos valores observados que não estão nas opções."""
    previstos = [float(o["valor"]) for o in v.opcoes if isinstance(o["valor"], int | float)]
    observados = sorted(set(pd.to_numeric(c.valores[v.nome], errors="coerce").dropna()) - set(previstos))
    return previstos + [float(x) for x in observados]


def _ausentes(c: Conjunto, variaveis: list[Variavel]) -> list[dict]:
    return [
        {
            "nome": v.nome,
            "nsa": int((c.ausencia[v.nome] == NSA).sum()),
            "sr": int((c.ausencia[v.nome] == SR).sum()),
        }
        for v in variaveis
    ]


def _shapiro_p(x) -> float | None:
    x = pd.Series(x, dtype=float).dropna()
    if not 3 <= len(x) <= 5000 or x.nunique() < 2:
        return None
    return calculos.shapiro(x)["p"]


def _p(p: float | None) -> str:
    if p is None:
        return "indefinido"
    return "< 0,001" if p < 0.001 else f"= {p:.3f}".replace(".", ",")


class Tecnica:
    chave: str = ""
    nome: str = ""
    descricao: str = ""
    metodo: str = ""
    funcao: Callable
    papeis: tuple[str, ...] = (ESCALAR,)
    minimo: int = 1
    maximo: int = 1
    papeis_do_grupo: tuple[str, ...] = ()

    # ------------------------------------------------------------------ método-modelo

    def executar(self, c: Conjunto, p: Pedido) -> dict:
        entrada = self.entrada(c, p, self.conferir(c, p))
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            resumo = self.funcao(*entrada.argumentos)
        resultado = {
            "tecnica": self.chave,
            "nome": self.nome,
            "titulo": self.titulo(c, p, entrada),
            "metodo": self.metodo_de(p),
            "n": resumo.get("n", resumo.get("n1", 0) + resumo.get("n2", 0)),
            "ausentes": _ausentes(c, entrada.variaveis),
            "resumo": resumo,
            "estatisticas": [],
            "tabelas": [],
            "teste": None,
            "avisos": [],
            "parametros": p.dicionario(),
        }
        self.apresentar(resultado, resumo, c, p, entrada)
        return resultado

    # ------------------------------------------------------------------ passos comuns

    def conferir(self, c: Conjunto, p: Pedido) -> list[Variavel]:
        if not self.minimo <= len(p.variaveis) <= self.maximo:
            quantas = str(self.minimo) if self.minimo == self.maximo else f"de {self.minimo} a {self.maximo}"
            raise HTTPException(422, f"{self.nome} pede {quantas} variável(is).")
        variaveis = [c.variavel(nome) for nome in p.variaveis]
        for v in variaveis:
            if v.papel not in self.papeis:
                raise HTTPException(422, f"{v.nome} não serve para {self.nome.lower()}.")
        if self.papeis_do_grupo:
            if not p.grupo:
                raise HTTPException(422, f"{self.nome} pede a variável que separa os grupos.")
            g = c.variavel(p.grupo)
            if g.papel not in self.papeis_do_grupo:
                raise HTTPException(422, f"{g.nome} não serve para separar grupos.")
        return variaveis

    def metodo_de(self, p: Pedido) -> str:
        return self.metodo

    def titulo(self, c: Conjunto, p: Pedido, e: Entrada) -> str:
        return f"{self.nome}: {', '.join(v.nome for v in e.variaveis)}"

    # ------------------------------------------------------------------ o que cada técnica define

    def entrada(self, c: Conjunto, p: Pedido, variaveis: list[Variavel]) -> Entrada:
        raise NotImplementedError

    def apresentar(self, r: dict, s: dict, c: Conjunto, p: Pedido, e: Entrada) -> None:
        raise NotImplementedError


# ---------------------------------------------------------------------------------------- uma variável


class Descritiva(Tecnica):
    chave = "descritiva"
    nome = "Resumo de uma variável numérica"
    descricao = "Média, mediana, moda, desvio padrão, quartis, assimetria, curtose e intervalo de 95% da média."
    metodo = (
        "Estatística descritiva. Desvio padrão e variância amostrais (n − 1); quartis por interpolação linear; "
        "assimetria e curtose corrigidas para a amostra; intervalo de confiança de 95% da média pela distribuição t "
        "de Student."
    )
    funcao = staticmethod(calculos.descritiva)

    def entrada(self, c, p, variaveis):
        v = variaveis[0]
        x = c.valores[v.nome].dropna().to_numpy(dtype=float)
        return Entrada((x,), f"x = numerica({v.nome!r}).dropna()\nresultado = descritiva(x)", variaveis)

    def titulo(self, c, p, e):
        return f"Resumo de {e.variaveis[0].nome}"

    def apresentar(self, r, s, c, p, e):
        nomes = [
            ("media", "Média"),
            ("mediana", "Mediana"),
            ("moda", "Moda"),
            ("desvio_padrao", "Desvio padrão"),
            ("variancia", "Variância"),
            ("minimo", "Mínimo"),
            ("maximo", "Máximo"),
            ("q1", "1º quartil"),
            ("q3", "3º quartil"),
            ("amplitude_interquartil", "Amplitude interquartil"),
            ("assimetria", "Assimetria"),
            ("curtose", "Curtose (excesso)"),
            ("ic95_inferior", "IC 95% da média: limite inferior"),
            ("ic95_superior", "IC 95% da média: limite superior"),
        ]
        r["estatisticas"] = [{"nome": rotulo, "valor": s.get(chave), "formato": "decimal"} for chave, rotulo in nomes]
        if s["n"] == 0:
            r["avisos"].append("Nenhum caso válido com os filtros escolhidos.")
        elif s["n"] < 4:
            r["avisos"].append("Com menos de 4 casos, parte das medidas (assimetria, curtose) fica indefinida.")
        if s.get("modas", 1) > 1:
            r["avisos"].append(f"Há {s['modas']} valores empatados como moda; mostra-se o menor.")
        elif s.get("modas") == 0:
            r["avisos"].append("Nenhum valor se repete: não há moda.")


class Frequencias(Tecnica):
    chave = "frequencias"
    nome = "Frequências"
    descricao = "Quantas vezes cada resposta aparece, em número e percentual, para perguntas de escolha e escalas."
    metodo = "Frequências absolutas, percentuais e percentuais acumulados sobre os casos válidos; ausentes excluídos."
    papeis = (NOMINAL, ORDINAL, ESCALAR, OPCAO)
    funcao = staticmethod(calculos.frequencias)

    def conferir(self, c, p):
        if len(p.variaveis) == 1 and not any(v.nome == p.variaveis[0] for v in c.variaveis):
            colunas = [v for v in c.da_pergunta(p.variaveis[0]) if v.papel == OPCAO]
            if colunas:
                return colunas  # pergunta de múltipla escolha: uma coluna por opção
        variaveis = super().conferir(c, p)
        if variaveis[0].tipo == "decimal":
            raise HTTPException(422, "Frequências de números com casas decimais não fazem sentido: use o resumo.")
        return variaveis

    def entrada(self, c, p, variaveis):
        if variaveis[0].nome != p.variaveis[0]:
            nomes = [v.nome for v in variaveis]
            codigo = f"colunas = pd.DataFrame({{c: numerica(c) for c in {nomes!r}}})\nresultado = multipla(colunas)"
            return Entrada((c.valores[nomes],), codigo, variaveis, {"multipla": True})
        v = variaveis[0]
        valores = valores_da_variavel(c, v)
        x = c.valores[v.nome].dropna().astype(float)
        codigo = f"x = numerica({v.nome!r}).dropna()\nresultado = frequencias(x, {_lista(valores)})"
        return Entrada((x, valores), codigo, variaveis)

    def executar(self, c, p):
        variaveis = self.conferir(c, p)
        self.funcao = calculos.multipla if variaveis[0].nome != p.variaveis[0] else calculos.frequencias
        return super().executar(c, p)

    def titulo(self, c, p, e):
        return f"Frequências de {p.variaveis[0]}"

    def apresentar(self, r, s, c, p, e):
        if e.extras.get("multipla"):
            r["metodo"] = (
                "Para cada opção, o número e o percentual de pessoas que a marcaram, entre as que responderam à "
                "pergunta; a soma pode passar de 100%."
            )
            linhas = [
                [v.opcao["rotulo"], f, pc]
                for v, f, pc in zip(e.variaveis, s["frequencias"], s["percentuais"], strict=True)
            ]
            r["tabelas"] = [
                _tabela(None, ["Opção", "Marcaram", "% de quem respondeu"], ["texto", "inteiro", "percentual"], linhas)
            ]
            r["ausentes"] = r["ausentes"][:1]
            return
        v = e.variaveis[0]
        linhas = [
            [v.rotulo(valor), f, pc, ac]
            for valor, f, pc, ac in zip(s["valores"], s["frequencias"], s["percentuais"], s["acumulados"], strict=True)
        ]
        r["tabelas"] = [
            _tabela(
                None,
                ["Resposta", "Frequência", "%", "% acumulado"],
                ["texto", "inteiro", "percentual", "percentual"],
                linhas,
            )
        ]
        if s["n"] == 0:
            r["avisos"].append("Nenhum caso válido com os filtros escolhidos.")


class Shapiro(Tecnica):
    chave = "shapiro"
    nome = "Normalidade"
    descricao = "Teste de Shapiro-Wilk: a variável numérica parece ter distribuição normal?"
    metodo = "Teste de Shapiro-Wilk para a normalidade (SHAPIRO; WILK, 1965)."
    funcao = staticmethod(calculos.shapiro)

    def entrada(self, c, p, variaveis):
        v = variaveis[0]
        x = c.valores[v.nome].dropna().to_numpy(dtype=float)
        if len(x) < 3:
            raise HTTPException(422, "O teste de normalidade pede ao menos 3 casos válidos.")
        if pd.Series(x).nunique() < 2:
            raise HTTPException(422, f"{v.nome} tem o mesmo valor em todos os casos.")
        return Entrada((x,), f"x = numerica({v.nome!r}).dropna()\nresultado = shapiro(x)", variaveis)

    def titulo(self, c, p, e):
        return f"Normalidade de {e.variaveis[0].nome}"

    def apresentar(self, r, s, c, p, e):
        r["teste"] = _teste("Shapiro-Wilk", "W", s["w"], None, s["p"])
        if s["n"] > 5000:
            r["avisos"].append("Com mais de 5.000 casos, o valor-p do Shapiro-Wilk é aproximado.")
        if s["p"] is not None:
            normal = s["p"] >= LIMIAR_NORMALIDADE
            r["avisos"].append(
                "Não há evidência contra a normalidade (p ≥ 0,05)."
                if normal
                else "A distribuição não parece normal (p < 0,05): prefira testes não paramétricos."
            )


# ---------------------------------------------------------------------------------------- duas variáveis


class Contingencia(Tecnica):
    chave = "contingencia"
    nome = "Cruzamento de duas variáveis"
    descricao = "Tabela cruzada de duas perguntas de escolha, com o qui-quadrado e o V de Cramér."
    metodo = (
        "Tabela de contingência e teste qui-quadrado de independência de Pearson, sem correção de continuidade; "
        "tamanho de efeito pelo V de Cramér (CRAMÉR, 1946); em tabelas 2 × 2, também o teste exato de Fisher "
        "(bilateral)."
    )
    papeis = (NOMINAL, ORDINAL, OPCAO)
    minimo = maximo = 2
    funcao = staticmethod(calculos.contingencia)

    def entrada(self, c, p, variaveis):
        va, vb = variaveis
        la, lb = valores_da_variavel(c, va), valores_da_variavel(c, vb)
        codigo = (
            f"a, b = numerica({va.nome!r}), numerica({vb.nome!r})\n"
            f"resultado = contingencia(a, b, {_lista(la)}, {_lista(lb)})"
        )
        return Entrada(
            (c.valores[va.nome], c.valores[vb.nome], la, lb), codigo, variaveis, {"linhas": la, "colunas": lb}
        )

    def titulo(self, c, p, e):
        return f"{self.nome}: {e.variaveis[0].nome} por {e.variaveis[1].nome}"

    def apresentar(self, r, s, c, p, e):
        va, vb = e.variaveis
        cabecalho = [f"{va.nome} \\ {vb.nome}"] + [vb.rotulo(x) for x in e.extras["colunas"]] + ["Total"]
        linhas = [
            [va.rotulo(x)] + linha + [sum(linha)] for x, linha in zip(e.extras["linhas"], s["tabela"], strict=True)
        ]
        totais = [sum(col) for col in zip(*s["tabela"], strict=True)] if s["tabela"] else []
        linhas.append(["Total"] + totais + [s["n"]])
        formatos = ["texto"] + ["inteiro"] * (len(cabecalho) - 1)
        r["tabelas"] = [_tabela("Frequências observadas", cabecalho, formatos, linhas)]
        if s["qui_quadrado"] is None:
            r["avisos"].append("O teste pede ao menos duas respostas diferentes com casos em cada variável.")
            return
        r["teste"] = _teste(
            "Qui-quadrado de independência", "χ²", s["qui_quadrado"], s["gl"], s["p"], "V de Cramér", s["v_de_cramer"]
        )
        if s["esperadas_abaixo_de_5"] / s["celulas"] > 0.2:
            texto = (
                "Mais de 20% das células têm frequência esperada abaixo de 5: o qui-quadrado pode não ser confiável "
                "(COCHRAN, 1954)."
            )
            if "fisher_p" in s:
                texto += f" Use o teste exato de Fisher (p {_p(s['fisher_p'])})."
            r["avisos"].append(texto)
        if "fisher_p" in s:
            r["estatisticas"] = [
                {"nome": "Teste exato de Fisher: valor-p", "valor": s["fisher_p"], "formato": "p"},
                {"nome": "Razão de chances", "valor": s["razao_de_chances"], "formato": "decimal"},
            ]


class Correlacao(Tecnica):
    chave = "correlacao"
    nome = "Correlação"
    descricao = "Quanto duas ou mais variáveis numéricas variam juntas (Pearson, Spearman ou Kendall)."
    papeis = (ESCALAR, ORDINAL)
    minimo, maximo = 2, 20
    funcao = staticmethod(calculos.correlacao)
    NOMES = {"pearson": "Pearson", "spearman": "Spearman", "kendall": "Kendall (tau-b)"}

    def conferir(self, c, p):
        if p.metodo not in self.NOMES:
            raise HTTPException(422, "Escolha Pearson, Spearman ou Kendall.")
        variaveis = super().conferir(c, p)
        if p.metodo == "pearson" and any(v.papel != ESCALAR for v in variaveis):
            raise HTTPException(
                422, "Pearson pede variáveis escalares; para escalas ordinais, use Spearman ou Kendall."
            )
        return variaveis

    def metodo_de(self, p):
        return (
            f"Coeficiente de correlação de {self.NOMES[p.metodo]} entre cada par de variáveis, com os casos completos "
            "em todas; valor-p bilateral."
        )

    def entrada(self, c, p, variaveis):
        nomes = [v.nome for v in variaveis]
        codigo = (
            f"dados_c = pd.DataFrame({{c: numerica(c) for c in {nomes!r}}})\n"
            f"resultado = correlacao(dados_c, {p.metodo!r})"
        )
        return Entrada((c.valores[nomes], p.metodo), codigo, variaveis)

    def titulo(self, c, p, e):
        return f"Correlação de {self.NOMES[p.metodo]}: {', '.join(v.nome for v in e.variaveis)}"

    def apresentar(self, r, s, c, p, e):
        nomes = s["variaveis"]
        if len(nomes) == 2:
            r["teste"] = _teste(
                f"Correlação de {self.NOMES[p.metodo]}",
                "r" if p.metodo == "pearson" else ("ρ" if p.metodo == "spearman" else "τ"),
                s["r"][0][1],
                None,
                s["p"][0][1],
            )
        cabecalho = [""] + nomes
        r["tabelas"] = [
            _tabela(
                "Coeficientes",
                cabecalho,
                ["texto"] + ["decimal"] * len(nomes),
                [[a] + s["r"][i] for i, a in enumerate(nomes)],
            ),
            _tabela(
                "Valores-p", cabecalho, ["texto"] + ["p"] * len(nomes), [[a] + s["p"][i] for i, a in enumerate(nomes)]
            ),
        ]
        if s["n"] < 3:
            r["avisos"].append("A correlação pede ao menos 3 casos completos.")
        dados = c.valores[nomes].dropna()
        for v in nomes:
            if dados[v].nunique() < 2:
                r["avisos"].append(f"{v} tem o mesmo valor em todos os casos: a correlação fica indefinida.")
            elif p.metodo == "pearson":
                normal = _shapiro_p(dados[v])
                if normal is not None and normal < LIMIAR_NORMALIDADE:
                    r["avisos"].append(
                        f"{v} não parece ter distribuição normal (Shapiro-Wilk, p {_p(normal)}): "
                        "prefira Spearman ou Kendall."
                    )


# ---------------------------------------------------------------------------------------- grupos


class _Grupos(Tecnica):
    """Uma variável numérica comparada entre os grupos definidos por outra."""

    papeis_do_grupo = (NOMINAL, ORDINAL, OPCAO)
    dois = True

    def _grupos(self, c, p, g: Variavel) -> list[float]:
        presentes = set(pd.to_numeric(c.valores[g.nome], errors="coerce").dropna())
        if p.grupos:
            escolhidos = [float(x) for x in p.grupos]
        else:
            escolhidos = [x for x in valores_da_variavel(c, g) if x in presentes]
        if self.dois and len(escolhidos) != 2:
            raise HTTPException(422, "Escolha exatamente dois grupos para comparar.")
        if not self.dois and len(escolhidos) < 3:
            raise HTTPException(
                422, "Esta comparação pede três ou mais grupos; para dois, use o teste t ou o de Mann-Whitney."
            )
        return escolhidos

    def entrada(self, c, p, variaveis):
        y, g = variaveis[0], c.variavel(p.grupo)
        escolhidos = self._grupos(c, p, g)
        validos = c.valores[y.nome].notna() & c.valores[g.nome].notna()
        partes = [c.valores[y.nome][validos & (c.valores[g.nome] == x)].to_numpy(dtype=float) for x in escolhidos]
        minimo = 2
        pequenos = [g.rotulo(x) for x, parte in zip(escolhidos, partes, strict=True) if len(parte) < minimo]
        if pequenos:
            raise HTTPException(
                422, f"Cada grupo precisa de ao menos {minimo} casos válidos (faltam em: {', '.join(pequenos)})."
            )
        selecao = (
            f"y, g = numerica({y.nome!r}), numerica({g.nome!r})\n"
            "validos = y.notna() & g.notna()\n"
            f"grupos = [y[validos & (g == x)] for x in {_lista(escolhidos)}]\n"
        )
        chamada = (
            f"resultado = {self.funcao.__name__}(grupos[0], grupos[1])"
            if self.dois
            else f"resultado = {self.funcao.__name__}(grupos)"
        )
        argumentos = tuple(partes) if self.dois else (partes,)
        return Entrada(argumentos, selecao + chamada, [y, g], {"grupos": escolhidos, "grupo": g, "partes": partes})

    def titulo(self, c, p, e):
        return f"{self.nome}: {e.variaveis[0].nome} por {e.variaveis[1].nome}"

    def _rotulos(self, e) -> list[str]:
        return [e.extras["grupo"].rotulo(x) for x in e.extras["grupos"]]

    def _normalidade(self, r, e):
        for rotulo, parte in zip(self._rotulos(e), e.extras["partes"], strict=True):
            normal = _shapiro_p(parte)
            if len(parte) < 30 and normal is not None and normal < LIMIAR_NORMALIDADE:
                r["avisos"].append(
                    f"O grupo {rotulo} tem menos de 30 casos e não parece normal (Shapiro-Wilk, p {_p(normal)}): "
                    "prefira o teste não paramétrico."
                )


class TWelch(_Grupos):
    chave = "t_welch"
    nome = "Comparar dois grupos (médias)"
    descricao = "Teste t de Welch: a média de uma variável numérica difere entre dois grupos?"
    metodo = (
        "Teste t de Welch para duas amostras independentes, sem supor variâncias iguais (WELCH, 1947); valor-p "
        "bilateral; tamanho de efeito pelo d de Cohen com o desvio padrão combinado (COHEN, 1988)."
    )
    funcao = staticmethod(calculos.t_welch)

    def apresentar(self, r, s, c, p, e):
        a, b = self._rotulos(e)
        r["tabelas"] = [
            _tabela(
                None,
                ["Grupo", "Casos", "Média"],
                ["texto", "inteiro", "decimal"],
                [[a, s["n1"], s["media1"]], [b, s["n2"], s["media2"]]],
            )
        ]
        r["teste"] = _teste("t de Welch", "t", s["t"], s["gl"], s["p"], "d de Cohen", s["d_de_cohen"])
        self._normalidade(r, e)


class MannWhitney(_Grupos):
    chave = "mann_whitney"
    nome = "Comparar dois grupos (postos)"
    descricao = "Teste de Mann-Whitney: uma variável numérica ou ordinal tende a ser maior num de dois grupos?"
    metodo = (
        "Teste U de Mann-Whitney para duas amostras independentes (MANN; WHITNEY, 1947), bilateral; tamanho de efeito "
        "pela correlação bisserial de postos (positiva quando o primeiro grupo tende a ter valores maiores)."
    )
    papeis = (ESCALAR, ORDINAL)
    funcao = staticmethod(calculos.mann_whitney)

    def apresentar(self, r, s, c, p, e):
        a, b = self._rotulos(e)
        r["tabelas"] = [
            _tabela(
                None,
                ["Grupo", "Casos", "Mediana"],
                ["texto", "inteiro", "decimal"],
                [[a, s["n1"], s["mediana1"]], [b, s["n2"], s["mediana2"]]],
            )
        ]
        r["teste"] = _teste(
            "Mann-Whitney", "U", s["u"], None, s["p"], "Correlação bisserial de postos", s["r_bisserial"]
        )


class Anova(_Grupos):
    chave = "anova"
    nome = "Comparar três ou mais grupos (médias)"
    descricao = "ANOVA de um fator: a média de uma variável numérica difere entre os grupos?"
    metodo = (
        "Análise de variância de um fator; tamanho de efeito pelo eta ao quadrado (COHEN, 1988); igualdade das "
        "variâncias conferida pelo teste de Levene centrado na mediana."
    )
    funcao = staticmethod(calculos.anova)
    dois = False

    def apresentar(self, r, s, c, p, e):
        linhas = [[g, n, m] for g, n, m in zip(self._rotulos(e), s["ns"], s["medias"], strict=True)]
        r["tabelas"] = [_tabela(None, ["Grupo", "Casos", "Média"], ["texto", "inteiro", "decimal"], linhas)]
        r["teste"] = _teste(
            "ANOVA de um fator",
            "F",
            s["f"],
            [s["gl_entre"], s["gl_dentro"]],
            s["p"],
            "Eta ao quadrado",
            s["eta_quadrado"],
        )
        if s["levene_p"] is not None and s["levene_p"] < LIMIAR_NORMALIDADE:
            r["avisos"].append(
                f"As variâncias dos grupos parecem diferentes (Levene, p {_p(s['levene_p'])}): "
                "prefira o teste de Kruskal-Wallis."
            )
        self._normalidade(r, e)


class Kruskal(_Grupos):
    chave = "kruskal"
    nome = "Comparar três ou mais grupos (postos)"
    descricao = "Teste de Kruskal-Wallis: uma variável numérica ou ordinal difere entre os grupos?"
    metodo = "Teste de Kruskal-Wallis (KRUSKAL; WALLIS, 1952); tamanho de efeito pelo épsilon ao quadrado."
    papeis = (ESCALAR, ORDINAL)
    funcao = staticmethod(calculos.kruskal)
    dois = False

    def apresentar(self, r, s, c, p, e):
        linhas = [[g, n, m] for g, n, m in zip(self._rotulos(e), s["ns"], s["medianas"], strict=True)]
        r["tabelas"] = [_tabela(None, ["Grupo", "Casos", "Mediana"], ["texto", "inteiro", "decimal"], linhas)]
        r["teste"] = _teste(
            "Kruskal-Wallis", "H", s["h"], s["gl"], s["p"], "Épsilon ao quadrado", s["epsilon_quadrado"]
        )


# ---------------------------------------------------------------------------------------- escalas


class Cronbach(Tecnica):
    chave = "cronbach"
    nome = "Consistência de uma escala"
    descricao = "Alfa de Cronbach: os itens de uma escala (por exemplo, Likert) medem a mesma coisa?"
    metodo = (
        "Alfa de Cronbach (CRONBACH, 1951) com os casos completos em todos os itens, e o alfa obtido ao retirar "
        "cada item."
    )
    papeis = (ORDINAL, ESCALAR)
    minimo, maximo = 2, 50
    funcao = staticmethod(calculos.cronbach)

    def entrada(self, c, p, variaveis):
        nomes = [v.nome for v in variaveis]
        codigo = f"itens = pd.DataFrame({{c: numerica(c) for c in {nomes!r}}})\nresultado = cronbach(itens)"
        return Entrada((c.valores[nomes],), codigo, variaveis)

    def titulo(self, c, p, e):
        return f"Consistência da escala: {', '.join(v.nome for v in e.variaveis)}"

    def apresentar(self, r, s, c, p, e):
        r["estatisticas"] = [
            {"nome": "Alfa de Cronbach", "valor": s["alfa"], "formato": "decimal"},
            {"nome": "Itens", "valor": s["itens"], "formato": "inteiro"},
        ]
        if s["itens"] > 2:
            linhas = [[v, a] for v, a in zip(s["variaveis"], s["alfa_sem_o_item"], strict=True)]
            r["tabelas"] = [_tabela("Alfa sem o item", ["Item retirado", "Alfa"], ["texto", "decimal"], linhas)]
        if s["alfa"] is not None and s["alfa"] < 0:
            r["avisos"].append(
                "Alfa negativo: confira se algum item tem o sentido invertido (por exemplo, 5 = discordo)."
            )
        if s["n"] < 2:
            r["avisos"].append("O alfa pede ao menos 2 casos completos.")


# ---------------------------------------------------------------------------------------- apoio


def _tabela(titulo, colunas, formatos, linhas) -> dict:
    return {"titulo": titulo, "colunas": colunas, "formatos": formatos, "linhas": linhas}


def _teste(nome, simbolo, valor, gl, p, efeito=None, valor_efeito=None) -> dict:
    return {
        "nome": nome,
        "simbolo": simbolo,
        "estatistica": valor,
        "gl": gl,
        "p": p,
        "efeito": {"nome": efeito, "valor": valor_efeito} if efeito else None,
    }


TECNICAS: dict[str, type[Tecnica]] = {
    t.chave: t
    for t in (Descritiva, Frequencias, Contingencia, Correlacao, TWelch, MannWhitney, Anova, Kruskal, Shapiro, Cronbach)
}


def tecnica(chave: str) -> Tecnica:
    if chave not in TECNICAS:
        raise HTTPException(422, "Técnica desconhecida.")
    return TECNICAS[chave]()


def catalogo() -> list[dict]:
    """Para a tela: o que cada técnica pede."""
    lista = []
    for t in TECNICAS.values():
        lista.append(
            {
                "chave": t.chave,
                "nome": t.nome,
                "descricao": t.descricao,
                "papeis": list(t.papeis),
                "minimo": t.minimo,
                "maximo": t.maximo,
                "grupo": list(t.papeis_do_grupo),
                "dois_grupos": getattr(t, "dois", None) if t.papeis_do_grupo else None,
                "metodos": list(Correlacao.NOMES) if t is Correlacao else [],
            }
        )
    return lista
