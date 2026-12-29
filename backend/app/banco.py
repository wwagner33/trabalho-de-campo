"""Acesso ao Postgres do Supabase pelo pooler em modo transação (conexões curtas, sem comandos preparados)."""

import json
from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Connection, Engine, NullPool, create_engine, text

from app.config import obter


@lru_cache
def motor() -> Engine:
    url = obter("DATABASE_URL")
    for prefixo in ("postgresql://", "postgres://"):
        if url.startswith(prefixo):
            url = "postgresql+psycopg://" + url.removeprefix(prefixo)
    return create_engine(url, poolclass=NullPool, connect_args={"prepare_threshold": None, "connect_timeout": 10})


def transacao() -> Iterator[Connection]:
    with motor().begin() as conexao:
        yield conexao


# scope="function": a transação é confirmada antes de a resposta sair; um erro ao gravar nunca vira "sucesso".
Banco = Annotated[Connection, Depends(transacao, scope="function")]


def linhas(banco: Connection, sql: str, **parametros) -> list[dict]:
    return [dict(r) for r in banco.execute(text(sql), parametros).mappings()]


def linha(banco: Connection, sql: str, **parametros) -> dict | None:
    r = banco.execute(text(sql), parametros).mappings().first()
    return dict(r) if r else None


def executar(banco: Connection, sql: str, **parametros) -> int:
    return banco.execute(text(sql), parametros).rowcount


def auditar(banco: Connection, ator_id, acao: str, entidade: str, entidade_id=None, **detalhes) -> None:
    executar(
        banco,
        "insert into auditoria (ator_id, acao, entidade, entidade_id, detalhes)"
        " values (:ator, :acao, :entidade, :entidade_id, cast(:detalhes as jsonb))",
        ator=ator_id,
        acao=acao,
        entidade=entidade,
        entidade_id=None if entidade_id is None else str(entidade_id),
        detalhes=json.dumps(detalhes, ensure_ascii=False, default=str),
    )
