"""Aplicativo de coleta: aparelhos, pacote das pesquisas, sincronização e envio das mídias (plano, seção 6.3)."""

import hashlib
import hmac
import secrets
from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import AwareDatetime, Field, StringConstraints
from sqlalchemy import Connection

from app import armazenamento
from app.api.esquemas import Entrada
from app.banco import Banco, auditar, executar, linha, linhas
from app.coleta import (
    PRAZO_ENVIO,
    SITUACAO,
    Contexto,
    Envio,
    Relatorio,
    confirmar_midia,
    hoje,
    receber_envio,
    receber_relatorio,
)
from app.dominio.permissoes import ADMINISTRADOR
from app.sessao import Administrador, Usuario, ler_token

router = APIRouter(tags=["coleta"])

REVOGADO = "Este aparelho foi desligado da plataforma. Fale com a coordenação."


def _resumo(segredo: str) -> bytes:
    return hashlib.sha256(segredo.encode()).digest()


def _sessao(authorization: str | None) -> str | None:
    """Sessão do token (já conferido por usuario_atual), para encerrá-la se o aparelho for revogado."""
    return ler_token((authorization or "").partition(" ")[2]).get("session_id")


def aparelho_atual(
    usuario: Usuario,
    banco: Banco,
    x_aparelho: Annotated[str | None, Header()] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    """Aparelho habilitado, do mesmo usuário e não revogado (cabeçalho X-Aparelho: identificador.segredo)."""
    identificador, _, segredo = (x_aparelho or "").partition(".")
    try:
        uid = UUID(identificador)
    except ValueError:
        raise HTTPException(403, "Habilite este aparelho para coletar.") from None
    d = linha(banco, "select * from dispositivo where id = :id", id=uid)
    if (
        not d
        or not hmac.compare_digest(bytes(d["segredo_resumo"]), _resumo(segredo))
        or d["usuario_id"] != usuario["id"]
    ):
        raise HTTPException(403, "Habilite este aparelho para coletar.")
    if d["revogado_em"]:
        raise HTTPException(410, REVOGADO)
    executar(
        banco,
        "update dispositivo set ultimo_contato = now(), sessao_id = :s where id = :id",
        s=_sessao(authorization),
        id=uid,
    )
    return d


Aparelho = Annotated[dict, Depends(aparelho_atual, scope="function")]


# ---------------------------------------------------------------------------------------------- aparelhos


class NovoAparelho(Entrada):
    nome: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    plataforma: Literal["android", "ios", "outro"]


@router.post("/coleta/dispositivos", status_code=201)
def habilitar(
    dados: NovoAparelho, usuario: Usuario, banco: Banco, authorization: Annotated[str | None, Header()] = None
) -> dict:
    """O segredo é mostrado só agora; o servidor guarda apenas o seu resumo. A sessão fica ligada ao aparelho."""
    segredo = secrets.token_urlsafe(32)
    d = linha(
        banco,
        "insert into dispositivo (usuario_id, nome, plataforma, segredo_resumo, sessao_id, ultimo_contato)"
        " values (:u, :n, :p, :r, :s, now()) returning id",
        u=usuario["id"],
        n=dados.nome,
        p=dados.plataforma,
        r=_resumo(segredo),
        s=_sessao(authorization),
    )
    auditar(banco, usuario["id"], "habilitar_aparelho", "dispositivo", d["id"], nome=dados.nome)
    return {"id": d["id"], "segredo": segredo}


COLUNAS = """id, nome, plataforma, habilitado_em, ultimo_contato, ultima_sincronizacao, revogado_em,
             apagar_dados"""


@router.get("/coleta/dispositivos")
def meus_aparelhos(usuario: Usuario, banco: Banco) -> list[dict]:
    return linhas(
        banco,
        f"select {COLUNAS} from dispositivo where usuario_id = :u order by revogado_em nulls first, habilitado_em desc",  # noqa: S608
        u=usuario["id"],
    )


@router.get("/admin/usuarios/{usuario_id}/dispositivos")
def aparelhos_do_usuario(usuario_id: UUID, admin: Administrador, banco: Banco) -> list[dict]:
    return linhas(
        banco,
        f"select {COLUNAS} from dispositivo where usuario_id = :u order by revogado_em nulls first, habilitado_em desc",  # noqa: S608
        u=usuario_id,
    )


@router.delete("/coleta/dispositivos/{dispositivo_id}", status_code=204)
def revogar(dispositivo_id: UUID, usuario: Usuario, banco: Banco, apagar: bool = False) -> None:
    """A pessoa revoga os próprios aparelhos; a administração, os de qualquer pessoa (plano, seção 5.6)."""
    d = linha(banco, "select id, usuario_id, revogado_em from dispositivo where id = :id for update", id=dispositivo_id)
    if not d or (d["usuario_id"] != usuario["id"] and usuario["perfil"] != ADMINISTRADOR):
        raise HTTPException(404, "Aparelho não encontrado.")
    if d["revogado_em"]:
        return
    executar(
        banco,
        "update dispositivo set revogado_em = now(), revogado_por = :a, apagar_dados = :ap where id = :id",
        a=usuario["id"],
        ap=apagar,
        id=dispositivo_id,
    )
    auditar(banco, usuario["id"], "revogar_aparelho", "dispositivo", dispositivo_id, apagar_dados=apagar)


class Contato(Entrada):
    id: UUID
    segredo: Annotated[str, StringConstraints(max_length=100)]


@router.post("/coleta/aparelho/situacao")
def situacao_do_aparelho(dados: Contato, banco: Banco) -> dict:
    """Sem sessão: um aparelho revogado ainda pode saber se deve apagar os seus dados (plano, seção 6.3.6)."""
    d = linha(banco, "select segredo_resumo, revogado_em, apagar_dados from dispositivo where id = :id", id=dados.id)
    if not d or not hmac.compare_digest(bytes(d["segredo_resumo"]), _resumo(dados.segredo)):
        raise HTTPException(404, "Aparelho não encontrado.")
    return {"revogado": d["revogado_em"] is not None, "apagar": bool(d["revogado_em"] and d["apagar_dados"])}


# ---------------------------------------------------------------------------------------- pacote offline


def _pacote(banco: Connection, p: dict) -> dict:
    v = linha(
        banco,
        "select versao, definicao from formulario_versao where pesquisa_id = :p order by versao desc limit 1",
        p=p["id"],
    )
    municipios = linhas(
        banco,
        """
        select m.codigo, m.nome from pesquisa_municipio pm join municipio m on m.codigo = pm.municipio_codigo
        where pm.pesquisa_id = :p order by m.nome collate "pt-BR-x-icu"
        """,
        p=p["id"],
    )
    chave = linha(banco, "select publica_pem from pesquisa_chave where pesquisa_id = :p", p=p["id"])
    hoje_ = hoje()
    return {
        "id": p["id"],
        "nome": p["nome"],
        "descricao": p["descricao"],
        "inicio": p["inicio"],
        "fim": p["fim"],
        "situacao": p["situacao"],
        "papel": p["papel"],
        "aceita_novos": p["situacao"] == "em_coleta" and p["inicio"] <= hoje_ <= p["fim"],
        "envio_ate": p["fim"] + PRAZO_ENVIO,
        "versao": v["versao"] if v else None,
        "formulario": v["definicao"] if v else None,
        "municipios": municipios,
        "chave_publica": chave["publica_pem"] if chave else None,
        "ajustes": {
            "limite_pendentes": p["limite_pendentes"],
            "lembrete_copia_formularios": p["lembrete_copia_formularios"],
            "lembrete_copia_horas": p["lembrete_copia_horas"],
        },
    }


@router.get("/coleta/pesquisas")
def pacote(usuario: Usuario, aparelho: Aparelho, banco: Banco) -> dict:
    """Pesquisas em coleta ou ainda no prazo de envio, com o formulário publicado: tudo o que o aparelho guarda."""
    pesquisas = linhas(
        banco,
        f"""
        select p.id, p.nome, p.descricao, p.inicio, p.fim, {SITUACAO} as situacao, m.papel, p.limite_pendentes,
               p.lembrete_copia_formularios, p.lembrete_copia_horas
        from pesquisa p join pesquisa_membro m on m.pesquisa_id = p.id and m.usuario_id = :u
        where p.situacao in ('em_coleta', 'encerrada') and p.fim + :prazo >= :hoje
        order by p.fim, p.nome
        """,  # noqa: S608 — só trechos fixos
        u=usuario["id"],
        prazo=PRAZO_ENVIO,
        hoje=hoje(),
    )
    return {
        "usuario": {"id": usuario["id"], "nome": usuario["nome"], "email": usuario["email"]},
        "aparelho": {"id": aparelho["id"], "nome": aparelho["nome"]},
        "hoje": hoje(),
        "pesquisas": [_pacote(banco, p) for p in pesquisas],
    }


# --------------------------------------------------------------------------------------------- sincronização


class Lote(Entrada):
    envios: list[Envio] = Field(default_factory=list, max_length=50)
    relatorios: list[Relatorio] = Field(default_factory=list, max_length=20)
    # Hora do aparelho no envio: o servidor guarda a diferença para sinalizar relógios errados (plano, seção 6.4).
    relogio: AwareDatetime | None = None


DESVIO_MAXIMO_GUARDADO_S = 10 * 365 * 86_400


def desvio_do_relogio(relogio: datetime | None) -> int | None:
    """Segundos entre a hora do servidor e a do aparelho (positivo: aparelho atrasado)."""
    if relogio is None:
        return None
    desvio = round((datetime.now(UTC) - relogio).total_seconds())
    return max(-DESVIO_MAXIMO_GUARDADO_S, min(DESVIO_MAXIMO_GUARDADO_S, desvio))


@router.post("/coleta/sincronizar")
def sincronizar(lote: Lote, usuario: Usuario, aparelho: Aparelho, banco: Banco) -> dict:
    """Idempotente: o mesmo lote enviado de novo (por queda de conexão, por exemplo) não duplica nada."""
    ctx = Contexto(banco, usuario, desvio_relogio_s=desvio_do_relogio(lote.relogio))
    envios = [receber_envio(ctx, e, usuario["id"], aparelho["id"], "sincronizacao") for e in lote.envios]
    relatorios = [receber_relatorio(ctx, r, usuario["id"], aparelho["id"]) for r in lote.relatorios]
    executar(banco, "update dispositivo set ultima_sincronizacao = now() where id = :id", id=aparelho["id"])
    aceitos = sum(1 for e in envios if e["situacao"] == "aceito")
    if aceitos:
        auditar(banco, usuario["id"], "sincronizar", "dispositivo", aparelho["id"], envios_aceitos=aceitos)
    return {"envios": envios, "relatorios": relatorios}


class Pendencia(Entrada):
    pesquisa_id: UUID
    formularios: int = Field(ge=0, le=100_000)
    relatorios: int = Field(ge=0, le=100_000)


class Pendencias(Entrada):
    pesquisas: list[Pendencia] = Field(max_length=200)


@router.post("/coleta/aparelho/pendencias")
def informar_pendencias(dados: Pendencias, usuario: Usuario, aparelho: Aparelho, banco: Banco) -> dict:
    """O aparelho diz o que ainda guarda sem envio, por pesquisa; o painel da coordenação mostra (seção 6.4).

    A lista substitui a anterior: pesquisa que não vem nela fica sem pendências neste aparelho.
    """
    minhas = {
        str(x["pesquisa_id"])
        for x in linhas(banco, "select pesquisa_id from pesquisa_membro where usuario_id = :u", u=usuario["id"])
    }
    executar(banco, "delete from dispositivo_pendencia where dispositivo_id = :d", d=aparelho["id"])
    for p in dados.pesquisas:
        if str(p.pesquisa_id) in minhas:
            executar(
                banco,
                "insert into dispositivo_pendencia (dispositivo_id, pesquisa_id, formularios, relatorios)"
                " values (:d, :p, :f, :r) on conflict (dispositivo_id, pesquisa_id)"
                " do update set formularios = excluded.formularios, relatorios = excluded.relatorios,"
                " informado_em = now()",
                d=aparelho["id"],
                p=p.pesquisa_id,
                f=p.formularios,
                r=p.relatorios,
            )
    executar(banco, "update dispositivo set ultimo_contato = now() where id = :id", id=aparelho["id"])
    return {"ok": True}


def _midia_do_coletor(banco: Connection, midia_id: UUID, usuario: dict) -> dict:
    m = linha(
        banco,
        """
        select m.id, m.caminho, m.tamanho, m.mime, m.confirmada_em, coalesce(s.coletor_id, r.autor_id) as dono
        from midia m left join submissao s on s.id = m.submissao_id left join relatorio_campo r on r.id = m.relatorio_id
        where m.id = :id for update of m
        """,
        id=midia_id,
    )
    if not m or m["dono"] != usuario["id"]:
        raise HTTPException(404, "Arquivo não encontrado.")
    return m


@router.post("/coleta/midias/{midia_id}/autorizar")
def autorizar_midia(midia_id: UUID, usuario: Usuario, aparelho: Aparelho, banco: Banco) -> dict:
    """URL assinada de uso único. Se o arquivo já chegou (a resposta anterior se perdeu), basta confirmar."""
    m = _midia_do_coletor(banco, midia_id, usuario)
    if m["confirmada_em"] or armazenamento.info("midias", m["caminho"]):
        return {"ja_enviada": True}
    return {"url": armazenamento.url_envio("midias", m["caminho"]), "mime": m["mime"]}


@router.post("/coleta/midias/{midia_id}/confirmar")
def confirmar(midia_id: UUID, usuario: Usuario, aparelho: Aparelho, banco: Banco) -> dict:
    m = _midia_do_coletor(banco, midia_id, usuario)
    confirmar_midia(banco, m)
    return {"id": m["id"], "confirmada": True}
