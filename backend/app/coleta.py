"""Recebimento dos formulários e relatórios de campo: a mesma regra serve à sincronização, à importação da cópia de
segurança e à retificação pela web.

Idempotência: o formulário, cada revisão e cada mídia têm identificador gerado onde nasceram. Reenviar o que já
chegou devolve "já recebido"; nada é gravado duas vezes. Cada item é gravado em um ponto de salvamento próprio:
recusar um não desfaz os outros do mesmo lote.
"""

import json
from datetime import date, datetime, timedelta
from typing import Annotated, Any, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import AwareDatetime, Field, StringConstraints
from sqlalchemy import Connection

from app import armazenamento
from app.api.esquemas import Entrada
from app.banco import executar, linha, linhas
from app.dominio import respostas as regras
from app.dominio.permissoes import COORDENADOR

FUSO = ZoneInfo("America/Fortaleza")
PRAZO_ENVIO = timedelta(days=7)  # premissa P9
FOLGA_RELOGIO = timedelta(hours=1)
NOMES = {"imagem": "A foto", "audio": "O áudio", "video": "O vídeo", "documento": "O anexo"}
SITUACAO = """case when p.situacao = 'em_coleta' and p.fim < (now() at time zone 'America/Fortaleza')::date
              then 'encerrada' else p.situacao end"""

Texto = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Resumo = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]


class Gps(Entrada):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    precisao: float = Field(ge=0, le=100_000)
    em: AwareDatetime


class Revisao(Entrada):
    id: UUID
    base_id: UUID | None = None
    respostas: dict[Annotated[str, StringConstraints(max_length=64)], Any]
    comentario: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] = ""
    municipio: int
    localidade: Texto = ""
    motivo: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=1000)] | None = None
    criada_em: AwareDatetime


class MidiaDeclarada(Entrada):
    id: UUID
    variavel: Annotated[str, StringConstraints(max_length=64)]
    tipo: Literal["imagem", "audio", "video"]
    mime: Annotated[str, StringConstraints(max_length=100)]
    tamanho: int = Field(gt=0)
    sha256: Resumo


class Envio(Entrada):
    id: UUID
    pesquisa_id: UUID
    versao: int = Field(ge=1)
    iniciada_em: AwareDatetime
    finalizada_em: AwareDatetime
    gps: Gps | None = None
    revisoes: list[Revisao] = Field(min_length=1, max_length=50)
    midias: list[MidiaDeclarada] = Field(default_factory=list, max_length=100)


class Anexo(Entrada):
    id: UUID
    nome: Texto
    mime: Annotated[str, StringConstraints(max_length=100)]
    tamanho: int = Field(gt=0)
    sha256: Resumo


class Relatorio(Entrada):
    id: UUID
    pesquisa_id: UUID
    titulo: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    texto: Annotated[str, StringConstraints(max_length=20000)] = ""
    escrito_em: AwareDatetime
    anexo: Anexo | None = None


class Recusa(Exception):
    """Motivo, para a pessoa, de um item não ter sido aceito."""


def dia(t: datetime) -> date:
    return t.astimezone(FUSO).date()


def hoje() -> date:
    return datetime.now(FUSO).date()


def tipo_base(mime: str) -> str:
    return mime.split(";")[0].strip().lower()


def caminho_midia(pesquisa_id, dono_id, midia_id) -> str:
    return f"{pesquisa_id}/{dono_id}/{midia_id}"


class Contexto:
    """Pesquisas, versões e municípios lidos uma vez por lote."""

    def __init__(self, banco: Connection, ator: dict, desvio_relogio_s: int | None = None):
        self.banco, self.ator = banco, ator
        # Diferença entre a hora do servidor e a do aparelho neste lote (None: cópia de segurança ou aparelho antigo).
        self.desvio_relogio_s = desvio_relogio_s
        self._pesquisas: dict = {}
        self._formularios: dict = {}
        self._municipios: dict = {}

    def pesquisa(self, pesquisa_id) -> dict | None:
        chave = str(pesquisa_id)
        if chave not in self._pesquisas:
            self._pesquisas[chave] = linha(
                self.banco,
                f"""
                select p.id, p.nome, p.inicio, p.fim, p.situacao as situacao_gravada, {SITUACAO} as situacao,
                       p.cota_video_mb, m.papel
                from pesquisa p left join pesquisa_membro m on m.pesquisa_id = p.id and m.usuario_id = :u
                where p.id = :p
                """,  # noqa: S608 — só trechos fixos
                p=pesquisa_id,
                u=self.ator["id"],
            )
        return self._pesquisas[chave]

    def formulario(self, pesquisa_id, versao: int) -> dict | None:
        chave = (str(pesquisa_id), versao)
        if chave not in self._formularios:
            v = linha(
                self.banco,
                "select definicao from formulario_versao where pesquisa_id = :p and versao = :v",
                p=pesquisa_id,
                v=versao,
            )
            self._formularios[chave] = v["definicao"] if v else None
        return self._formularios[chave]

    def municipios(self, pesquisa_id) -> set[int]:
        chave = str(pesquisa_id)
        if chave not in self._municipios:
            self._municipios[chave] = {
                r["municipio_codigo"]
                for r in linhas(
                    self.banco, "select municipio_codigo from pesquisa_municipio where pesquisa_id = :p", p=pesquisa_id
                )
            }
        return self._municipios[chave]


def _pesquisa_que_recebe(ctx: Contexto, pesquisa_id, coletor_id) -> dict:
    p = ctx.pesquisa(pesquisa_id)
    if not p or not p["papel"]:
        raise Recusa("Você não faz parte desta pesquisa.")
    if str(coletor_id) != str(ctx.ator["id"]) and p["papel"] != COORDENADOR:
        raise Recusa("Só a coordenação envia formulários coletados por outra pessoa.")
    if p["situacao_gravada"] not in ("em_coleta", "encerrada"):
        raise Recusa("Esta pesquisa não está recebendo formulários.")
    return p


def _conferir_arquivo(tipo: str, mime: str, tamanho: int) -> None:
    if tipo_base(mime) not in armazenamento.MIMES[tipo]:
        raise Recusa(f"{NOMES[tipo]} tem um tipo de arquivo que não é aceito.")
    if tamanho > armazenamento.LIMITES[tipo]:
        raise Recusa(f"{NOMES[tipo]} passa do limite de {armazenamento.LIMITES[tipo] // armazenamento.MB} MB.")


def _pendentes(banco: Connection, coluna: str, dono) -> list[str]:
    return [
        str(r["id"])
        for r in linhas(
            banco,
            f"select id from midia where {coluna} = :d and confirmada_em is null order by id",  # noqa: S608
            d=dono,
        )
    ]


def receber_envio(
    ctx: Contexto, item: Envio, coletor_id, dispositivo_id, origem: str, prazo: bool = True, autor_id=None
) -> dict:
    """autor_id: quem escreveu as revisões novas; por padrão, quem as envia. Na cópia de segurança, quem coletou."""
    try:
        with ctx.banco.begin_nested():
            return _receber_envio(ctx, item, coletor_id, dispositivo_id, origem, prazo, autor_id or ctx.ator["id"])
    except Recusa as recusa:
        return {"id": str(item.id), "situacao": "rejeitado", "mensagem": str(recusa), "midias_pendentes": []}


def _receber_envio(ctx: Contexto, item: Envio, coletor_id, dispositivo_id, origem: str, prazo: bool, autor_id) -> dict:
    banco, agora = ctx.banco, datetime.now(FUSO)
    p = _pesquisa_que_recebe(ctx, item.pesquisa_id, coletor_id)
    s = linha(
        banco,
        "select id, pesquisa_id, coletor_id from submissao where id = :id for update",
        id=item.id,
    )
    if s and (str(s["pesquisa_id"]) != str(item.pesquisa_id) or str(s["coletor_id"]) != str(coletor_id)):
        raise Recusa("Este identificador já foi usado por outro formulário.")
    ids = [r.id for r in item.revisoes]
    if len(set(ids)) != len(ids):
        raise Recusa("Revisão repetida no mesmo envio.")
    conhecidas = {
        r["id"]: r["submissao_id"]
        for r in linhas(banco, "select id, submissao_id from submissao_revisao where id = any(:ids)", ids=ids)
    }
    if any(dono != item.id for dono in conhecidas.values()):
        raise Recusa("Este identificador de revisão já foi usado em outro formulário.")
    novas = [r for r in item.revisoes if r.id not in conhecidas]
    if s and not novas:
        return {
            "id": str(item.id),
            "situacao": "ja_recebido",
            "midias_pendentes": _pendentes(banco, "submissao_id", item.id),
        }

    # Daqui em diante há algo novo a gravar: valem o período, o prazo e as regras do formulário.
    fim = p["fim"]
    if any(t > agora + FOLGA_RELOGIO for t in [item.finalizada_em, *(r.criada_em for r in novas)]):
        raise Recusa("Confira a data e a hora do aparelho e tente de novo.")
    if prazo and hoje() > fim + PRAZO_ENVIO:
        raise Recusa(
            f"O prazo de envio terminou em {fim + PRAZO_ENVIO:%d/%m/%Y}."
            " Salve a cópia de segurança e entregue à coordenação."
        )
    if not s:
        if not p["inicio"] <= dia(item.iniciada_em) <= fim:
            raise Recusa("Formulário iniciado fora do período da pesquisa.")
        if item.finalizada_em < item.iniciada_em or dia(item.finalizada_em) > fim:
            raise Recusa("Formulário finalizado fora do período da pesquisa.")
        if novas[0].motivo is not None:
            raise Recusa("Falta a versão original deste formulário.")
    for i, r in enumerate(novas):
        original = not s and i == 0
        if not original and r.motivo is None:
            raise Recusa("Toda retificação precisa de um motivo.")
        if not original and dia(r.criada_em) > fim:
            raise Recusa(f"O prazo para retificar terminou em {fim:%d/%m/%Y}.")
        if r.municipio not in ctx.municipios(item.pesquisa_id):
            raise Recusa("O município escolhido não faz parte desta pesquisa.")

    f = ctx.formulario(item.pesquisa_id, item.versao)
    if f is None:
        raise Recusa("Versão do formulário desconhecida. Atualize as pesquisas no aparelho.")

    # Mídias: tipo, tamanho, dono e cota de vídeo, antes de gravar qualquer coisa.
    declaradas = {m.id: m for m in item.midias}
    if len(declaradas) != len(item.midias):
        raise Recusa("Arquivo repetido no mesmo envio.")
    registradas = {
        r["id"]: r
        for r in linhas(
            banco,
            "select id, submissao_id, variavel, tipo, tamanho from midia where id = any(:ids) or submissao_id = :s",
            ids=list(declaradas),
            s=item.id,
        )
    }
    for m in declaradas.values():
        if m.id in registradas and registradas[m.id]["submissao_id"] != item.id:
            raise Recusa("Este identificador de arquivo já foi usado em outro formulário.")
        _conferir_arquivo(m.tipo, m.mime, m.tamanho)
    novas_midias = [m for m in declaradas.values() if m.id not in registradas]
    video = sum(m.tamanho for m in novas_midias if m.tipo == "video")
    if video:
        usado = linha(
            banco,
            "select coalesce(sum(m.tamanho), 0) as total from midia m join submissao s on s.id = m.submissao_id"
            " where s.pesquisa_id = :p and m.tipo = 'video'",
            p=item.pesquisa_id,
        )["total"]
        if usado + video > p["cota_video_mb"] * armazenamento.MB:
            raise Recusa(f"A cota de vídeos da pesquisa ({p['cota_video_mb']} MB) acabou. Fale com a coordenação.")

    efetivas = []
    for r in novas:
        erros = regras.conferir_respostas(f, r.respostas)
        if erros:
            lista = "; ".join(f"{k}: {v}" for k, v in list(erros.items())[:3])
            raise Recusa(f"Há respostas a corrigir ({lista}).")
        ef = regras.efetivas(f, r.respostas)
        for midia_id, (variavel, tipo) in regras.midias_das_respostas(f, ef).items():
            uid = UUID(midia_id)  # formato já conferido pelas regras
            m = declaradas.get(uid)
            dados = {"variavel": m.variavel, "tipo": m.tipo} if m else registradas.get(uid)
            if not dados or dados["variavel"] != variavel or dados["tipo"] != tipo:
                raise Recusa(f"Falta o arquivo da pergunta {variavel}.")
        efetivas.append(ef)

    if not s:
        gps = item.gps
        executar(
            banco,
            """
            insert into submissao (id, pesquisa_id, versao, coletor_id, dispositivo_id, ponto, precisao_m, gps_em,
                                   municipio_detectado, iniciada_em, finalizada_em, origem, revisao_atual,
                                   municipio_codigo, localidade, desvio_relogio_s)
            values (:id, :p, :v, :c, :d,
                    case when cast(:lat as double precision) is null then null
                         else extensions.st_setsrid(extensions.st_makepoint(:lon, :lat), 4326) end,
                    :precisao, :gps_em,
                    (select codigo from municipio
                     where cast(:lat as double precision) is not null
                       and extensions.st_contains(
                             geom, extensions.st_setsrid(extensions.st_makepoint(:lon, :lat), 4326))
                     limit 1),
                    :inicio, :fim, :origem, 0, :municipio, :localidade, :desvio)
            """,
            id=item.id,
            p=item.pesquisa_id,
            v=item.versao,
            c=coletor_id,
            d=dispositivo_id,
            lat=gps.latitude if gps else None,
            lon=gps.longitude if gps else None,
            precisao=gps.precisao if gps else None,
            gps_em=gps.em if gps else None,
            inicio=item.iniciada_em,
            fim=item.finalizada_em,
            origem=origem,
            municipio=novas[0].municipio,
            localidade=novas[0].localidade,
            desvio=ctx.desvio_relogio_s,
        )
    for m in novas_midias:
        executar(
            banco,
            "insert into midia (id, submissao_id, variavel, tipo, mime, tamanho, sha256, caminho)"
            " values (:id, :s, :var, :tipo, :mime, :tamanho, :sha, :caminho)",
            id=m.id,
            s=item.id,
            var=m.variavel,
            tipo=m.tipo,
            mime=tipo_base(m.mime),
            tamanho=m.tamanho,
            sha=m.sha256,
            caminho=caminho_midia(item.pesquisa_id, item.id, m.id),
        )
    numero = linha(
        banco, "select coalesce(max(numero), 0) as n from submissao_revisao where submissao_id = :s", s=item.id
    )["n"]
    for r, ef in zip(novas, efetivas, strict=True):
        numero += 1
        executar(
            banco,
            """
            insert into submissao_revisao (id, submissao_id, numero, base_id, respostas, comentario, municipio_codigo,
                                           localidade, motivo, autor_id, dispositivo_id, criada_em)
            values (:id, :s, :n,
                    (select id from submissao_revisao where id = cast(:base as uuid) and submissao_id = :s),
                    cast(:respostas as jsonb), :comentario, :municipio, :localidade, :motivo, :autor, :d, :criada)
            """,
            id=r.id,
            s=item.id,
            n=numero,
            base=r.base_id,
            respostas=json.dumps(ef, ensure_ascii=False),
            comentario=r.comentario,
            municipio=r.municipio,
            localidade=r.localidade,
            motivo=r.motivo,
            autor=autor_id,
            d=dispositivo_id,
            criada=r.criada_em,
        )
    ultima = novas[-1]
    executar(
        banco,
        "update submissao set revisao_atual = :n, municipio_codigo = :m, localidade = :l where id = :s",
        n=numero,
        m=ultima.municipio,
        l=ultima.localidade,
        s=item.id,
    )
    return {"id": str(item.id), "situacao": "aceito", "midias_pendentes": _pendentes(banco, "submissao_id", item.id)}


def receber_relatorio(ctx: Contexto, item: Relatorio, autor_id, dispositivo_id) -> dict:
    try:
        with ctx.banco.begin_nested():
            return _receber_relatorio(ctx, item, autor_id, dispositivo_id)
    except Recusa as recusa:
        return {"id": str(item.id), "situacao": "rejeitado", "mensagem": str(recusa), "midias_pendentes": []}


def _receber_relatorio(ctx: Contexto, item: Relatorio, autor_id, dispositivo_id) -> dict:
    banco = ctx.banco
    _pesquisa_que_recebe(ctx, item.pesquisa_id, autor_id)
    existente = linha(banco, "select pesquisa_id, autor_id from relatorio_campo where id = :id", id=item.id)
    if existente:
        if str(existente["pesquisa_id"]) != str(item.pesquisa_id) or str(existente["autor_id"]) != str(autor_id):
            raise Recusa("Este identificador já foi usado por outro relatório.")
        return {
            "id": str(item.id),
            "situacao": "ja_recebido",
            "midias_pendentes": _pendentes(banco, "relatorio_id", item.id),
        }
    if item.escrito_em > datetime.now(FUSO) + FOLGA_RELOGIO:
        raise Recusa("Confira a data e a hora do aparelho e tente de novo.")
    if item.anexo:
        _conferir_arquivo("documento", item.anexo.mime, item.anexo.tamanho)
        if linha(banco, "select 1 from midia where id = :id", id=item.anexo.id):
            raise Recusa("Este identificador de arquivo já foi usado.")
    executar(
        banco,
        "insert into relatorio_campo (id, pesquisa_id, autor_id, dispositivo_id, titulo, texto, escrito_em)"
        " values (:id, :p, :a, :d, :titulo, :texto, :em)",
        id=item.id,
        p=item.pesquisa_id,
        a=autor_id,
        d=dispositivo_id,
        titulo=item.titulo,
        texto=item.texto,
        em=item.escrito_em,
    )
    if item.anexo:
        a = item.anexo
        executar(
            banco,
            "insert into midia (id, relatorio_id, tipo, nome, mime, tamanho, sha256, caminho)"
            " values (:id, :r, 'documento', :nome, :mime, :tamanho, :sha, :caminho)",
            id=a.id,
            r=item.id,
            nome=a.nome,
            mime=tipo_base(a.mime),
            tamanho=a.tamanho,
            sha=a.sha256,
            caminho=caminho_midia(item.pesquisa_id, item.id, a.id),
        )
    return {"id": str(item.id), "situacao": "aceito", "midias_pendentes": _pendentes(banco, "relatorio_id", item.id)}


def confirmar_midia(banco: Connection, m: dict) -> None:
    """Confere no Storage o arquivo enviado pelo aparelho e marca a mídia como recebida."""
    if m["confirmada_em"]:
        return
    guardado = armazenamento.info("midias", m["caminho"])
    if guardado is None:
        raise HTTPException(409, "O arquivo ainda não chegou. Envie de novo.")
    if guardado["tamanho"] != m["tamanho"] or tipo_base(guardado["mime"] or "") != m["mime"]:
        armazenamento.apagar("midias", [m["caminho"]])
        raise HTTPException(422, "O arquivo recebido não confere com o declarado. Envie de novo.")
    executar(banco, "update midia set confirmada_em = now() where id = :id and confirmada_em is null", id=m["id"])
