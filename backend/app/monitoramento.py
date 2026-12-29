"""Monitoramento da coleta (plano, seção 6.4): progresso, coletores, evolução diária, sinais de qualidade e pontos.

Padrão Especificação (EVANS; FOWLER, ver ADR 0009): cada sinal de qualidade é uma condição SQL com nome, escrita só
aqui. As mesmas condições contam os sinais no painel, marcam os pontos do mapa e as linhas da lista de envios.
As consultas usam os apelidos `s` (submissao) e `mu` (município informado pela pessoa).
"""

from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy import Connection

from app.banco import linha, linhas
from app.coleta import FUSO

# A malha do IBGE no banco é simplificada (intermediária): um ponto a poucos metros da divisa pode cair do lado
# errado. Só se sinaliza o ponto que está a mais desta distância do município informado, ou a mais do que a
# precisão declarada pelo GPS, o que for maior.
TOLERANCIA_M = 250
PRECISAO_MAXIMA_M = 100
DESVIO_MAXIMO_S = 10 * 60
LIMITE_PONTOS = 20_000


@dataclass(frozen=True)
class Sinal:
    chave: str
    rotulo: str
    condicao: str

    @property
    def sql(self) -> str:
        """Sempre verdadeiro ou falso, nunca nulo."""
        return f"coalesce(({self.condicao}), false)"


SINAIS = (
    Sinal("sem_localizacao", "Sem localização", "s.ponto is null"),
    Sinal(
        "fora_do_municipio",
        "Ponto fora do município informado",
        "s.ponto is not null and not extensions.st_dwithin("
        "mu.geom::extensions.geography, s.ponto::extensions.geography, "
        f"greatest({TOLERANCIA_M}, s.precisao_m))",
    ),
    Sinal("gps_impreciso", f"Precisão do GPS acima de {PRECISAO_MAXIMA_M} m", f"s.precisao_m > {PRECISAO_MAXIMA_M}"),
    Sinal("retificado", "Retificado", "s.revisao_atual > 1"),
    Sinal(
        "hora_divergente",
        "Hora do aparelho diferente da hora do servidor",
        f"abs(s.desvio_relogio_s) > {DESVIO_MAXIMO_S}"
        f" or s.finalizada_em > s.recebida_em + interval '{DESVIO_MAXIMO_S} seconds'",
    ),
)
COLUNAS_DOS_SINAIS = ", ".join(f"{s.sql} as {s.chave}" for s in SINAIS)

# Filtro comum: a pesquisa, quem vê (a equipe de campo vê só o próprio progresso) e, se escolhido, o município.
FILTRO = """
    s.pesquisa_id = :p
    and (:todos or s.coletor_id = :u)
    and (cast(:municipio as integer) is null or s.municipio_codigo = cast(:municipio as integer))
"""


@dataclass(frozen=True)
class Recorte:
    """Quem pede e o que quer ver: os parâmetros do FILTRO."""

    pesquisa_id: object
    usuario_id: object
    todos: bool
    municipio: int | None = None

    @property
    def parametros(self) -> dict:
        return {"p": self.pesquisa_id, "u": self.usuario_id, "todos": self.todos, "municipio": self.municipio}


def _percentual(recebidos: int, meta: int) -> float:
    return round(100 * recebidos / meta, 1) if meta else 0.0


def _municipios(banco: Connection, r: Recorte) -> list[dict]:
    lista = linhas(
        banco,
        """
        select pm.municipio_codigo as codigo, m.nome, pm.meta,
               (select count(*) from submissao s
                 where s.pesquisa_id = pm.pesquisa_id and s.municipio_codigo = pm.municipio_codigo
                   and (:todos or s.coletor_id = :u)) as recebidos
        from pesquisa_municipio pm join municipio m on m.codigo = pm.municipio_codigo
        where pm.pesquisa_id = :p
        order by m.nome
        """,
        **r.parametros,
    )
    for m in lista:
        m["percentual"] = _percentual(m["recebidos"], m["meta"])
    return lista


def _coletores(banco: Connection, r: Recorte) -> list[dict]:
    return linhas(
        banco,
        f"""
        select u.id, u.nome, pm.papel,
               (select count(*) from submissao s where s.coletor_id = u.id and {FILTRO}) as enviados,
               (select max(d.ultima_sincronizacao) from dispositivo d where d.usuario_id = u.id)
                 as ultima_sincronizacao,
               (select coalesce(sum(dp.formularios), 0) from dispositivo_pendencia dp
                  join dispositivo d on d.id = dp.dispositivo_id
                 where d.usuario_id = u.id and d.revogado_em is null and dp.pesquisa_id = :p) as pendentes,
               (select max(dp.informado_em) from dispositivo_pendencia dp
                  join dispositivo d on d.id = dp.dispositivo_id
                 where d.usuario_id = u.id and d.revogado_em is null and dp.pesquisa_id = :p) as pendentes_em
        from pesquisa_membro pm join usuario u on u.id = pm.usuario_id
        where pm.pesquisa_id = :p and (:todos or u.id = :u)
        order by u.nome
        """,  # noqa: S608 — só trechos fixos
        **r.parametros,
    )


def _evolucao(banco: Connection, r: Recorte, ate: date) -> list[dict]:
    """Formulários por dia de coleta (hora de Fortaleza), sem buracos entre o primeiro dia e `ate`."""
    contagem = {
        x["dia"]: x["n"]
        for x in linhas(
            banco,
            f"""
            select (s.finalizada_em at time zone 'America/Fortaleza')::date as dia, count(*) as n
            from submissao s where {FILTRO} group by 1
            """,  # noqa: S608 — só trechos fixos
            **r.parametros,
        )
    }
    if not contagem:
        return []
    inicio, fim = min(contagem), max(max(contagem), ate)
    dias, acumulado, d = [], 0, inicio
    while d <= fim:
        acumulado += contagem.get(d, 0)
        dias.append({"dia": d, "formularios": contagem.get(d, 0), "acumulado": acumulado})
        d += timedelta(days=1)
    return dias


def _sinais(banco: Connection, r: Recorte) -> list[dict]:
    contas = linha(
        banco,
        f"""
        select {", ".join(f"count(*) filter (where {s.sql}) as {s.chave}" for s in SINAIS)}
        from submissao s join municipio mu on mu.codigo = s.municipio_codigo
        where {FILTRO}
        """,  # noqa: S608 — só trechos fixos
        **r.parametros,
    )
    return [{"chave": s.chave, "rotulo": s.rotulo, "formularios": contas[s.chave]} for s in SINAIS]


def painel(banco: Connection, r: Recorte, fim_da_pesquisa: date) -> dict:
    municipios = _municipios(banco, r)
    escolhidos = [m for m in municipios if r.municipio is None or m["codigo"] == r.municipio]
    recebidos, meta = sum(m["recebidos"] for m in escolhidos), sum(m["meta"] for m in escolhidos)
    hoje = datetime.now(FUSO).date()
    return {
        "atualizado_em": datetime.now(FUSO),
        "municipio": r.municipio,
        "geral": {"recebidos": recebidos, "meta": meta, "percentual": _percentual(recebidos, meta)},
        "municipios": municipios,
        "coletores": _coletores(banco, r),
        "evolucao": _evolucao(banco, r, min(hoje, fim_da_pesquisa)),
        "sinais": _sinais(banco, r),
    }


def pontos(banco: Connection, r: Recorte) -> dict:
    """GeoJSON (RFC 7946) com um ponto por formulário que tem localização."""
    lista = linhas(
        banco,
        f"""
        select s.id, extensions.st_x(s.ponto) as lon, extensions.st_y(s.ponto) as lat, s.finalizada_em,
               s.revisao_atual, s.precisao_m, u.nome as coletor, mu.nome as municipio, {COLUNAS_DOS_SINAIS}
        from submissao s
        join usuario u on u.id = s.coletor_id
        join municipio mu on mu.codigo = s.municipio_codigo
        where {FILTRO} and s.ponto is not null
        order by s.finalizada_em
        limit {LIMITE_PONTOS}
        """,  # noqa: S608 — só trechos fixos
        **r.parametros,
    )
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": str(x["id"]),
                "geometry": {"type": "Point", "coordinates": [round(x["lon"], 6), round(x["lat"], 6)]},
                "properties": {
                    "coletor": x["coletor"],
                    "quando": x["finalizada_em"],
                    "municipio": x["municipio"],
                    "situacao": "Retificado" if x["revisao_atual"] > 1 else "Recebido",
                    "precisao_m": x["precisao_m"],
                    "sinais": [s.rotulo for s in SINAIS if x[s.chave]],
                },
            }
            for x in lista
        ],
    }
