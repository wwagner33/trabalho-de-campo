"""Exportação dos dados (plano, seção 6.5.5): CSV, TSV ou XLSX, sempre com o dicionário, os metadados e as mídias.

Padrão Estratégia: cada formato sabe escrever uma tabela (`Csv`, `Tsv`, `Xlsx`); a montagem do conteúdo (dados,
dicionário, metadados e mídias) é a mesma para todos. CSV e TSV saem num arquivo ZIP com as quatro tabelas; o XLSX,
em quatro planilhas.

- "CSV para Excel em português": separador ponto e vírgula, vírgula decimal, UTF-8 com marca de ordem de bytes e fim
  de linha CRLF; abre com os acentos certos no Excel, e no pandas e no R com `read.csv2`.
- TSV: tabulação, ponto decimal, UTF-8 sem marca de ordem de bytes.
- Números saem com todos os dígitos (a menor representação que volta ao mesmo valor): nada se perde na ida e volta.
- Proteção contra injeção de fórmulas (OWASP, 2026): nos arquivos de texto, um texto que comece com =, +, -, @ (ou
  as variantes de largura dupla), tabulação, retorno ou quebra de linha ganha uma tabulação na frente, dentro do campo
  entre aspas. É a forma que a OWASP registra como confiável no Excel; o apóstrofo, não, porque o Excel o perde ao
  salvar e reabrir o arquivo. A tabulação fica no dado: quem ler o texto no pandas ou no R a encontra. No XLSX, todo
  texto é gravado como texto, nunca como fórmula.
"""

import io
import numbers
import re
import unicodedata
import zipfile
from dataclasses import dataclass
from typing import Literal

import pandas as pd
import xlsxwriter

from app.analise.conjunto import NOMINAL, NSA, OPCAO, ORDINAL, ROTULO_AUSENTE, SR, Conjunto, Variavel

Formato = Literal["csv", "tsv", "xlsx"]
LIMITE_BYTES = 4_000_000  # a resposta de uma função da Vercel tem limite de 4,5 MB
_FORMULA = ("=", "+", "-", "@", "\uff1d", "\uff0b", "\uff0d", "\uff20", "\t", "\r", "\n")
_PROTECAO = "\t"

META = {
    "id": "Identificador do formulário",
    "versao": "Versão do formulário respondida",
    "revisao": "Número da revisão mais recente (1 = sem retificação)",
    "coletor_id": "Identificador de quem coletou",
    "coletor": "Nome de quem coletou",
    "municipio_codigo": "Código IBGE do município informado",
    "municipio": "Município informado",
    "localidade": "Localidade informada (distrito, comunidade ou sítio)",
    "finalizada_em": "Data e hora em que o formulário foi finalizado (Fortaleza)",
    "recebida_em": "Data e hora em que o servidor recebeu o formulário (Fortaleza)",
    "latitude": "Latitude do GPS (graus, WGS 84)",
    "longitude": "Longitude do GPS (graus, WGS 84)",
    "precisao_m": "Precisão informada pelo GPS (metros)",
    "municipio_gps": "Município em que o ponto do GPS está",
    "comentario": "Comentário de quem coletou",
}
TRATAMENTOS = {
    "hash": "Código HMAC-SHA-256 da pesquisa (o mesmo valor gera o mesmo código)",
    "generalizar": "Generalizada",
}


@dataclass(frozen=True)
class Opcoes:
    formato: Formato = "csv"
    rotulos: bool = False


# --------------------------------------------------------------------------------------------- conteúdo


def _categorica(v: Variavel) -> bool:
    """Recebe o rótulo no modo de rótulos. A escala continua numérica: só as pontas têm nome."""
    return v.papel in (NOMINAL, ORDINAL, OPCAO) and v.tipo != "escala" and (bool(v.opcoes) or v.opcao is not None)


def dados(c: Conjunto, rotulos: bool) -> list[list]:
    """Linhas de dados (com o cabeçalho), já com os códigos de ausentes da pesquisa."""
    a = c.ausentes
    cabecalho = list(c.meta.columns) + [v.nome for v in c.variaveis]
    linhas = [cabecalho]
    meta = c.meta.astype(object).where(c.meta.notna(), None).to_numpy().tolist()
    for i in range(len(c)):
        linha = list(meta[i])
        for v in c.variaveis:
            motivo = c.ausencia.at[i, v.nome]
            valor = c.valores.at[i, v.nome]
            if motivo in (NSA, SR):
                if rotulos and _categorica(v):
                    linha.append(ROTULO_AUSENTE[motivo])
                elif v.numerica:
                    linha.append(a["nsa_numero"] if motivo == NSA else a["sr_numero"])
                else:
                    linha.append(a["nsa_texto"] if motivo == NSA else a["sr_texto"])
            elif rotulos and _categorica(v):
                linha.append(v.rotulo(valor))
            else:
                linha.append(valor)
        linhas.append(linha)
    return linhas


def _valores_texto(v: Variavel) -> str:
    if v.opcao is not None:
        return "1 = Sim; 0 = Não"
    if v.tipo == "escala" and v.opcoes:
        primeiro, ultimo = v.opcoes[0], v.opcoes[-1]
        nomes = [o["rotulo"].replace(" (", " = ", 1)[:-1] for o in (primeiro, ultimo) if " (" in o["rotulo"]]
        return f"{primeiro['valor']} a {ultimo['valor']}" + (f" ({'; '.join(nomes)})" if nomes else "")
    return "; ".join(f"{_numero_texto(o['valor'], ',')} = {o['rotulo']}" for o in v.opcoes)


def dicionario(c: Conjunto) -> list[list]:
    a = c.ausentes
    linhas = [["variavel", "pergunta", "enunciado", "tipo", "mensuracao", "valores", "tratamento", "ausentes"]]
    for coluna in c.meta.columns:
        linhas.append([coluna, "", META.get(coluna, ""), "", "", "", "", ""])
    ausentes_numero = f"{a['nsa_numero']} = Não se aplica; {a['sr_numero']} = Sem resposta"
    ausentes_texto = f"{a['nsa_texto'] or '(vazio)'} = Não se aplica; {a['sr_texto'] or '(vazio)'} = Sem resposta"
    for v in c.variaveis:
        d = v.descricao()
        tratamento = TRATAMENTOS.get(v.tratamento, "")
        if v.tratamento == "generalizar":
            tratamento += ": ano" if v.tipo == "ano" else ": faixas de 10"
        linhas.append(
            [
                v.nome,
                v.origem,
                d["enunciado"],
                v.tipo,
                v.mensuracao or "",
                _valores_texto(v),
                tratamento,
                ausentes_numero if v.numerica else ausentes_texto,
            ]
        )
    return linhas


def metadados(c: Conjunto, opcoes: Opcoes, gerado_em: str, por: str) -> list[list]:
    p = c.pesquisa
    tratamento = (
        "Identificado (dados pessoais em claro; exportação registrada na auditoria)"
        if c.tratamento == "identificado"
        else "Pseudonimizado (variáveis sensíveis com código, removidas ou generalizadas; sem o comentário da coleta)"
    )
    coordenadas = {
        "exatas": "Exatas",
        "arredondadas": "Arredondadas para 2 casas decimais (cerca de 1 km)",
        "municipio": "Substituídas pelo município em que o ponto está",
        "removidas": "Removidas",
    }[c.coordenadas]
    formato = {
        "csv": "CSV para Excel em português: separador ponto e vírgula, vírgula decimal, UTF-8 com BOM",
        "tsv": "TSV: tabulação, ponto decimal, UTF-8",
        "xlsx": "XLSX: planilhas Dados, Dicionário, Metadados e Mídias",
    }[opcoes.formato]
    a = c.ausentes
    return [
        ["campo", "valor"],
        ["Pesquisa", p["nome"]],
        ["Descrição", p.get("descricao", "")],
        ["Período de coleta", f"{p['inicio']:%d/%m/%Y} a {p['fim']:%d/%m/%Y}"],
        ["Versões do formulário", ", ".join(str(v) for v in c.versoes)],
        ["Formulários", len(c)],
        ["Revisão usada", "A mais recente de cada formulário"],
        ["Tratamento", tratamento],
        ["Coordenadas", coordenadas],
        ["Valores", "Rótulos" if opcoes.rotulos else "Códigos"],
        ["Filtros", "; ".join(c.descricao_filtros) or "Nenhum"],
        [
            "Códigos de ausentes",
            f"Números: {a['nsa_numero']} (Não se aplica), {a['sr_numero']} (Sem resposta); "
            f"textos: {a['nsa_texto'] or '(vazio)'} e {a['sr_texto'] or '(vazio)'}",
        ],
        ["Formato", formato],
        ["Exportado em", gerado_em],
        ["Exportado por", por],
        ["Plataforma", "Plataforma Trabalho de Campo — Projeto Cientista Chefe Terra"],
    ]


def midias(c: Conjunto, registros: list[dict], endereco: str) -> list[list]:
    """Arquivos dos formulários exportados, com o link da página do formulário (exige entrar na plataforma).

    O link não é um endereço assinado do arquivo: quem receber a planilha não abre as fotos sem ter acesso.
    """
    linhas = [["formulario", "variavel", "tipo", "tamanho_bytes", "recebido", "pagina"]]
    pid = c.pesquisa["id"]
    for m in registros:
        linhas.append(
            [
                m["submissao_id"],
                m["variavel"],
                m["tipo"],
                m["tamanho"],
                "sim" if m["confirmada_em"] else "não",
                f"{endereco}/pesquisas/{pid}/envios/{m['submissao_id']}",
            ]
        )
    return linhas


# --------------------------------------------------------------------------------------------- formatos


def _numero_texto(x, decimal: str) -> str:
    x = float(x)
    if x.is_integer() and abs(x) < 1e15:
        return str(int(x))
    return repr(x).replace(".", decimal)


def _celula_texto(x, decimal: str) -> str:
    if x is None or (isinstance(x, float) and pd.isna(x)):
        return ""
    if isinstance(x, bool):
        return "1" if x else "0"
    if isinstance(x, numbers.Real):
        return _numero_texto(x, decimal)
    texto = str(x)
    return _PROTECAO + texto if texto.startswith(_FORMULA) else texto


def _campo(texto: str, separador: str) -> str:
    """Campo de CSV (RFC 4180): entre aspas, com as aspas internas dobradas, quando tem o separador, aspas ou quebra
    de linha, ou quando começa com a tabulação de proteção (a OWASP pede o campo entre aspas)."""
    if texto.startswith(_PROTECAO) or any(c in texto for c in (separador, '"', "\r", "\n")):
        return '"' + texto.replace('"', '""') + '"'
    return texto


class _Texto:
    separador, decimal, bom, extensao = ";", ",", True, "csv"

    def escrever(self, linhas: list[list]) -> bytes:
        texto = "".join(
            self.separador.join(_campo(_celula_texto(x, self.decimal), self.separador) for x in linha) + "\r\n"
            for linha in linhas
        )
        return (("\ufeff" if self.bom else "") + texto).encode("utf-8")

    def pacote(self, tabelas: dict[str, list[list]]) -> tuple[bytes, str, str]:
        arquivo = io.BytesIO()
        with zipfile.ZipFile(arquivo, "w", zipfile.ZIP_DEFLATED) as z:
            for nome, linhas in tabelas.items():
                z.writestr(f"{nome}.{self.extensao}", self.escrever(linhas))
        return arquivo.getvalue(), "application/zip", "zip"


class Csv(_Texto):
    pass


class Tsv(_Texto):
    separador, decimal, bom, extensao = "\t", ".", False, "tsv"


class Xlsx:
    NOMES = {"dados": "Dados", "dicionario": "Dicionário", "metadados": "Metadados", "midias": "Mídias"}

    def pacote(self, tabelas: dict[str, list[list]]) -> tuple[bytes, str, str]:
        arquivo = io.BytesIO()
        livro = xlsxwriter.Workbook(
            arquivo,
            {"in_memory": True, "strings_to_formulas": False, "strings_to_urls": False, "strings_to_numbers": False},
        )
        negrito = livro.add_format({"bold": True})
        for nome, linhas in tabelas.items():
            folha = livro.add_worksheet(self.NOMES[nome])
            for i, linha in enumerate(linhas):
                for j, x in enumerate(linha):
                    if i == 0:
                        folha.write_string(i, j, str(x), negrito)
                    elif x is None or (isinstance(x, float) and pd.isna(x)):
                        continue
                    elif isinstance(x, numbers.Real) and not isinstance(x, bool):
                        folha.write_number(i, j, float(x))
                    else:
                        folha.write_string(i, j, str(x))
            folha.freeze_panes(1, 0)
        livro.close()
        return (
            arquivo.getvalue(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "xlsx",
        )


FORMATOS = {"csv": Csv, "tsv": Tsv, "xlsx": Xlsx}


def nome_do_arquivo(c: Conjunto, data: str, extensao: str, sufixo: str | None = None) -> str:
    """Só letras ASCII, números e hífens: o nome vai no cabeçalho Content-Disposition."""
    base = unicodedata.normalize("NFKD", c.pesquisa["nome"]).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")[:40] or "pesquisa"
    return f"{base}-{data}-{sufixo or c.tratamento}.{extensao}"


def exportar(c: Conjunto, opcoes: Opcoes, registros_midia: list[dict], endereco: str, gerado_em: str, por: str):
    """Conteúdo, tipo e extensão do arquivo."""
    tabelas = {
        "dados": dados(c, opcoes.rotulos),
        "dicionario": dicionario(c),
        "metadados": metadados(c, opcoes, gerado_em, por),
        "midias": midias(c, registros_midia, endereco),
    }
    return FORMATOS[opcoes.formato]().pacote(tabelas)
