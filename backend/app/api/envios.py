"""Envios recebidos, retificação pela web, relatórios de campo e importação da cópia de segurança."""

import hashlib
import json
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import StringConstraints, ValidationError

from app import armazenamento
from app.api.esquemas import Entrada
from app.api.pesquisas import exigir
from app.banco import Banco, auditar, executar, linha, linhas
from app.coleta import FUSO, Contexto, Envio, Relatorio, Revisao, hoje, receber_envio, receber_relatorio
from app.config import obter
from app.dominio import cifra, copia, permissoes
from app.dominio.formulario import perguntas
from app.monitoramento import COLUNAS_DOS_SINAIS, SINAIS
from app.sessao import Usuario

router = APIRouter(tags=["envios"])


def _todos(pesquisa: dict) -> bool:
    return permissoes.pode(pesquisa["papel"], "ver_todos_envios")


@router.get("/pesquisas/{pesquisa_id}/envios")
def listar_envios(pesquisa_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    """A coordenação e os pesquisadores veem todos; a equipe de campo, só os próprios."""
    p = exigir(banco, usuario, pesquisa_id, "ver_envios")
    envios = linhas(
        banco,
        f"""
        select s.id, s.finalizada_em, s.recebida_em, s.revisao_atual, s.origem, s.localidade,
               s.municipio_codigo, mu.nome as municipio, s.municipio_detectado, md.nome as municipio_detectado_nome,
               {COLUNAS_DOS_SINAIS}, s.coletor_id, u.nome as coletor,
               (select count(*) from midia m where m.submissao_id = s.id) as midias,
               (select count(*) from midia m where m.submissao_id = s.id and m.confirmada_em is not null)
                 as midias_recebidas
        from submissao s
        join usuario u on u.id = s.coletor_id
        join municipio mu on mu.codigo = s.municipio_codigo
        left join municipio md on md.codigo = s.municipio_detectado
        where s.pesquisa_id = :p and (:todos or s.coletor_id = :u)
        order by s.finalizada_em desc
        limit 5000
        """,  # noqa: S608 — só trechos fixos
        p=pesquisa_id,
        todos=_todos(p),
        u=usuario["id"],
    )
    # Os mesmos sinais de qualidade do monitoramento (app/monitoramento.py); "retificado" já aparece na situação.
    for e in envios:
        e["sinais"] = {s.chave: e.pop(s.chave) for s in SINAIS if s.chave != "retificado"}
        e.pop("retificado")
    return {"pesquisa": {"id": p["id"], "nome": p["nome"], "papel": p["papel"]}, "envios": envios}


def _envio(banco, pesquisa: dict, submissao_id: UUID, usuario: dict) -> dict:
    s = linha(
        banco,
        """
        select s.id, s.pesquisa_id, s.versao, s.coletor_id, u.nome as coletor, s.iniciada_em, s.finalizada_em,
               s.recebida_em, s.origem, s.revisao_atual, s.municipio_detectado, md.nome as municipio_detectado_nome,
               extensions.st_y(s.ponto) as latitude, extensions.st_x(s.ponto) as longitude, s.precisao_m, s.gps_em,
               d.nome as aparelho
        from submissao s
        join usuario u on u.id = s.coletor_id
        left join municipio md on md.codigo = s.municipio_detectado
        left join dispositivo d on d.id = s.dispositivo_id
        where s.id = :s and s.pesquisa_id = :p
        """,
        s=submissao_id,
        p=pesquisa["id"],
    )
    if not s or (not _todos(pesquisa) and s["coletor_id"] != usuario["id"]):
        raise HTTPException(404, "Formulário não encontrado.")
    return s


def _pode_retificar(pesquisa: dict, envio: dict, usuario: dict) -> bool:
    dono = envio["coletor_id"] == usuario["id"] or permissoes.pode(pesquisa["papel"], "retificar_qualquer")
    return dono and pesquisa["situacao_gravada"] in ("em_coleta", "encerrada") and hoje() <= pesquisa["fim"]


@router.get("/pesquisas/{pesquisa_id}/envios/{submissao_id}")
def ver_envio(
    pesquisa_id: UUID, submissao_id: UUID, usuario: Usuario, banco: Banco, revisao: int | None = None
) -> dict:
    p = exigir(banco, usuario, pesquisa_id, "ver_envios")
    s = _envio(banco, p, submissao_id, usuario)
    revisoes = linhas(
        banco,
        """
        select r.id, r.numero, r.motivo, r.criada_em, r.recebida_em, r.base_id, u.nome as autor, d.nome as aparelho
        from submissao_revisao r join usuario u on u.id = r.autor_id left join dispositivo d on d.id = r.dispositivo_id
        where r.submissao_id = :s order by r.numero
        """,
        s=submissao_id,
    )
    numero = revisao or s["revisao_atual"]
    r = linha(
        banco,
        """
        select r.id, r.numero, r.respostas, r.comentario, r.municipio_codigo, m.nome as municipio, r.localidade
        from submissao_revisao r join municipio m on m.codigo = r.municipio_codigo
        where r.submissao_id = :s and r.numero = :n
        """,
        s=submissao_id,
        n=numero,
    )
    if not r:
        raise HTTPException(404, "Revisão não encontrada.")
    f = linha(
        banco,
        "select definicao from formulario_versao where pesquisa_id = :p and versao = :v",
        p=pesquisa_id,
        v=s["versao"],
    )["definicao"]
    midias = linhas(
        banco,
        "select id, variavel, tipo, mime, tamanho, confirmada_em from midia"
        " where submissao_id = :s order by registrada_em",
        s=submissao_id,
    )
    # Dados identificados: só a coordenação, com registro (plano, seção 5.6). Quem coletou vê o que escreveu.
    ocultas = []
    if not permissoes.pode(p["papel"], "ver_identificados") and s["coletor_id"] != usuario["id"]:
        for _, _, q in perguntas(f):
            if q["sensivel"] and q["variavel"] in r["respostas"]:
                r["respostas"][q["variavel"]] = None
                ocultas.append(q["variavel"])
    elif permissoes.pode(p["papel"], "ver_identificados") and s["coletor_id"] != usuario["id"]:
        auditar(banco, usuario["id"], "ver_envio", "submissao", submissao_id, revisao=numero)
    return {
        "pesquisa": {"id": p["id"], "nome": p["nome"], "papel": p["papel"]},
        "envio": s,
        "revisao": r,
        "revisoes": revisoes,
        "formulario": f,
        "midias": midias,
        "ocultas": ocultas,
        "pode_retificar": _pode_retificar(p, s, usuario) and not ocultas,
    }


class Retificacao(Entrada):
    id: UUID
    base_id: UUID
    respostas: dict[Annotated[str, StringConstraints(max_length=64)], Any]
    comentario: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] = ""
    municipio: int
    localidade: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    motivo: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=1000)]


@router.post("/pesquisas/{pesquisa_id}/envios/{submissao_id}/revisoes", status_code=201)
def retificar(pesquisa_id: UUID, submissao_id: UUID, dados: Retificacao, usuario: Usuario, banco: Banco) -> dict:
    """Nova revisão, com motivo; a anterior fica preservada. As fotos, áudios e vídeos são mantidos."""
    p = exigir(banco, usuario, pesquisa_id, "ver_envios")
    s = _envio(banco, p, submissao_id, usuario)
    if s["coletor_id"] != usuario["id"] and not permissoes.pode(p["papel"], "retificar_qualquer"):
        raise HTTPException(403, "Só a coordenação retifica formulários de outra pessoa.")
    item = Envio(
        id=s["id"],
        pesquisa_id=pesquisa_id,
        versao=s["versao"],
        iniciada_em=s["iniciada_em"],
        finalizada_em=s["finalizada_em"],
        revisoes=[Revisao(**dados.model_dump(), criada_em=datetime.now(FUSO))],
    )
    resultado = receber_envio(Contexto(banco, usuario), item, s["coletor_id"], None, "sincronizacao", prazo=False)
    if resultado["situacao"] == "rejeitado":
        raise HTTPException(409, resultado["mensagem"])
    numero = linha(banco, "select numero from submissao_revisao where id = :id", id=dados.id)["numero"]
    auditar(banco, usuario["id"], "retificar", "submissao", submissao_id, revisao=numero)
    return {"numero": numero}


@router.get("/pesquisas/{pesquisa_id}/midias/{midia_id}")
def ler_midia(pesquisa_id: UUID, midia_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    """Endereço temporário (10 minutos) para ver ou baixar a foto, o áudio, o vídeo ou o anexo."""
    p = exigir(banco, usuario, pesquisa_id, "ver_envios")
    m = linha(
        banco,
        """
        select m.caminho, m.confirmada_em, m.nome, m.mime, coalesce(s.coletor_id, r.autor_id) as dono
        from midia m left join submissao s on s.id = m.submissao_id left join relatorio_campo r on r.id = m.relatorio_id
        where m.id = :m and coalesce(s.pesquisa_id, r.pesquisa_id) = :p
        """,
        m=midia_id,
        p=pesquisa_id,
    )
    if not m or (not _todos(p) and m["dono"] != usuario["id"]):
        raise HTTPException(404, "Arquivo não encontrado.")
    if not m["confirmada_em"]:
        raise HTTPException(409, "Este arquivo ainda não chegou do aparelho.")
    return {"url": armazenamento.url_leitura("midias", m["caminho"]), "nome": m["nome"], "mime": m["mime"]}


@router.get("/pesquisas/{pesquisa_id}/relatorios-campo")
def listar_relatorios(pesquisa_id: UUID, usuario: Usuario, banco: Banco) -> list[dict]:
    p = exigir(banco, usuario, pesquisa_id, "ver_envios")
    return linhas(
        banco,
        """
        select r.id, r.titulo, r.texto, r.escrito_em, r.recebido_em, u.nome as autor,
               m.id as anexo_id, m.nome as anexo_nome, m.tamanho as anexo_tamanho,
               m.confirmada_em is not null as anexo_recebido
        from relatorio_campo r join usuario u on u.id = r.autor_id left join midia m on m.relatorio_id = r.id
        where r.pesquisa_id = :p and (:todos or r.autor_id = :u)
        order by r.escrito_em desc
        """,
        p=pesquisa_id,
        todos=_todos(p),
        u=usuario["id"],
    )


# -------------------------------------------------------------------------------- cópia de segurança (D20)


@router.post("/pesquisas/{pesquisa_id}/copias", status_code=201)
def nova_copia(pesquisa_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    """O arquivo (até 50 MB) vai do navegador direto ao Storage; depois, a importação o abre no servidor."""
    exigir(banco, usuario, pesquisa_id, "importar_copia")
    c = linha(
        banco,
        "insert into copia_seguranca (pesquisa_id, enviada_por, caminho)"
        " values (:p, :u, :pasta || '/' || gen_random_uuid() || '.tdc') returning id, caminho",
        p=pesquisa_id,
        pasta=str(pesquisa_id),
        u=usuario["id"],
    )
    return {"id": c["id"], "url": armazenamento.url_envio("copias", c["caminho"])}


def _ler_itens(modelo, itens) -> tuple[list, int]:
    validos, ilegiveis = [], 0
    for x in itens if isinstance(itens, list) else []:
        try:
            validos.append(modelo.model_validate(x))
        except ValidationError:
            ilegiveis += 1
    return validos, ilegiveis


def _contar(resultados: list[dict]) -> dict:
    return {
        "aceitos": sum(1 for r in resultados if r["situacao"] == "aceito"),
        "ja_recebidos": sum(1 for r in resultados if r["situacao"] == "ja_recebido"),
        "rejeitados": [{"id": r["id"], "mensagem": r["mensagem"]} for r in resultados if r["situacao"] == "rejeitado"],
    }


@router.post("/pesquisas/{pesquisa_id}/copias/{copia_id}/importar")
def importar_copia(pesquisa_id: UUID, copia_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    """Decifra, confere a soma, valida cada formulário e grava sem duplicar. O arquivo é apagado depois."""
    exigir(banco, usuario, pesquisa_id, "importar_copia")
    c = linha(
        banco,
        "select * from copia_seguranca where id = :c and pesquisa_id = :p and enviada_por = :u for update",
        c=copia_id,
        p=pesquisa_id,
        u=usuario["id"],
    )
    if not c:
        raise HTTPException(404, "Cópia não encontrada.")
    if c["importada_em"]:
        return c["resumo"]
    dados = armazenamento.baixar("copias", c["caminho"])
    if dados is None:
        raise HTTPException(409, "O arquivo ainda não chegou. Envie de novo.")
    chave = linha(banco, "select privada_cifrada from pesquisa_chave where pesquisa_id = :p", p=pesquisa_id)
    privada = cifra.abrir_privada(
        cifra.ler_segredo(obter("CHAVE_CIFRA_PESQUISAS")), str(pesquisa_id), bytes(chave["privada_cifrada"])
    )
    try:
        cabecalho, manifesto, corpo = copia.abrir(dados, privada, str(pesquisa_id))
    except copia.CopiaInvalida as erro:
        armazenamento.apagar("copias", [c["caminho"]])
        raise HTTPException(422, str(erro)) from erro

    coletor = cabecalho.get("usuario_id")
    try:
        UUID(str(coletor))
    except ValueError:
        raise HTTPException(422, "A cópia não diz quem coletou os formulários.") from None
    if not linha(banco, "select 1 from usuario where id = :u", u=coletor):
        raise HTTPException(422, "A cópia não diz quem coletou os formulários.")
    aparelho = linha(
        banco,
        "select id from dispositivo where id = cast(:d as uuid) and usuario_id = :u",
        d=str(cabecalho.get("aparelho_id")) if _uuid(cabecalho.get("aparelho_id")) else None,
        u=coletor,
    )
    ctx = Contexto(banco, usuario)
    envios, ilegiveis_e = _ler_itens(Envio, manifesto.get("envios"))
    relatorios, ilegiveis_r = _ler_itens(Relatorio, manifesto.get("relatorios"))
    aparelho_id = aparelho["id"] if aparelho else None
    # As revisões da cópia foram escritas no aparelho de quem coletou, mesmo que outra pessoa importe o arquivo.
    resultados_e = [receber_envio(ctx, e, coletor, aparelho_id, "copia", prazo=False, autor_id=coletor) for e in envios]
    resultados_r = [receber_relatorio(ctx, r, coletor, aparelho_id) for r in relatorios]

    recuperadas = ja_recebidas = sem_formulario = 0
    for item in manifesto.get("midias") or []:
        m = linha(
            banco,
            """
            select m.id, m.caminho, m.tamanho, m.mime, m.sha256, m.confirmada_em from midia m
            left join submissao s on s.id = m.submissao_id left join relatorio_campo r on r.id = m.relatorio_id
            where m.id = cast(:id as uuid) and coalesce(s.pesquisa_id, r.pesquisa_id) = :p
            """,
            id=str(item.get("id")) if isinstance(item, dict) and _uuid(item.get("id")) else None,
            p=pesquisa_id,
        )
        if not m:
            sem_formulario += 1
            continue
        if m["confirmada_em"]:
            ja_recebidas += 1
            continue
        bytes_ = copia.midia(corpo, item)
        if bytes_ is None or len(bytes_) != m["tamanho"] or _sha256(bytes_) != m["sha256"]:
            sem_formulario += 1
            continue
        armazenamento.enviar("midias", m["caminho"], bytes_, m["mime"])
        executar(banco, "update midia set confirmada_em = now() where id = :id", id=m["id"])
        recuperadas += 1

    resumo = {
        "parte": cabecalho.get("parte"),
        "partes": cabecalho.get("partes"),
        "envios": _contar(resultados_e) | {"ilegiveis": ilegiveis_e},
        "relatorios": _contar(resultados_r) | {"ilegiveis": ilegiveis_r},
        "midias": {"recuperadas": recuperadas, "ja_recebidas": ja_recebidas, "sem_formulario": sem_formulario},
    }
    executar(
        banco,
        "update copia_seguranca set importada_em = now(), resumo = cast(:r as jsonb) where id = :c",
        r=_json(resumo),
        c=copia_id,
    )
    auditar(banco, usuario["id"], "importar_copia", "pesquisa", pesquisa_id, copia=str(copia_id), **resumo["midias"])
    armazenamento.apagar("copias", [c["caminho"]])
    return resumo


def _uuid(v) -> bool:
    try:
        UUID(str(v))
    except ValueError:
        return False
    return v is not None


def _sha256(dados: bytes) -> str:
    return hashlib.sha256(dados).hexdigest()


def _json(dados) -> str:
    return json.dumps(dados, ensure_ascii=False, default=str)
