"""Pesquisas: cadastro, localidades com metas, equipe e situações."""

from datetime import date
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException
from pydantic import Field, StringConstraints, model_validator
from sqlalchemy import Connection

from app import convites
from app.api.esquemas import Email, Entrada, Nome, Papel
from app.banco import Banco, auditar, executar, linha, linhas
from app.config import obter
from app.dominio import cifra, permissoes
from app.sessao import Usuario

router = APIRouter(tags=["pesquisas"])

# O fim do período encerra a coleta sem depender de tarefa agendada: a situação é calculada na leitura.
SITUACAO = """case when p.situacao = 'em_coleta' and p.fim < (now() at time zone 'America/Fortaleza')::date
              then 'encerrada' else p.situacao end"""


def exigir(banco: Connection, usuario: dict, pesquisa_id: UUID, acao: str, travar: bool = False) -> dict:
    """Devolve a pesquisa se a pessoa puder executar a ação. Quem não é membro não fica sabendo que ela existe."""
    pesquisa = linha(
        banco,
        f"""
        select p.id, p.nome, p.descricao, p.inicio, p.fim, p.situacao as situacao_gravada, {SITUACAO} as situacao,
               m.papel
        from pesquisa p join pesquisa_membro m on m.pesquisa_id = p.id and m.usuario_id = :u
        where p.id = :p {"for update of p" if travar else ""}
        """,  # noqa: S608 — só trechos fixos
        u=usuario["id"],
        p=pesquisa_id,
    )
    if not pesquisa:
        raise HTTPException(404, "Pesquisa não encontrada.")
    if not permissoes.pode(pesquisa["papel"], acao):
        if permissoes.pode(permissoes.PESQUISADOR, acao):
            raise HTTPException(403, "Só a coordenação e os pesquisadores da pesquisa podem fazer isto.")
        raise HTTPException(403, "Só a coordenação da pesquisa pode fazer isto.")
    return pesquisa


def exigir_aberta(pesquisa: dict) -> None:
    # Usa a situação gravada: se só o período acabou, a coordenação ainda pode prorrogá-lo.
    if pesquisa["situacao_gravada"] not in ("rascunho", "em_coleta"):
        raise HTTPException(409, "Pesquisa encerrada não pode ser alterada.")


@router.get("/municipios")
def municipios(usuario: Usuario, banco: Banco) -> list[dict]:
    return linhas(banco, 'select codigo, nome from municipio order by nome collate "pt-BR-x-icu"')


class DadosPesquisa(Entrada):
    nome: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=160)]
    descricao: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] = ""
    inicio: date
    fim: date

    @model_validator(mode="after")
    def periodo(self):
        if self.fim < self.inicio:
            raise ValueError("O fim do período deve ser igual ou posterior ao início.")
        return self


class Localidade(Entrada):
    codigo: int
    meta: Annotated[int, Field(ge=1, le=100_000)]


class Localidades(Entrada):
    municipios: Annotated[list[Localidade], Field(max_length=184)]

    @model_validator(mode="after")
    def sem_repeticao(self):
        if len({m.codigo for m in self.municipios}) != len(self.municipios):
            raise ValueError("Há município repetido na lista.")
        return self


class NovaPesquisa(DadosPesquisa, Localidades):
    pass


def gravar_localidades(banco: Connection, pesquisa_id, localidades: list[Localidade]) -> None:
    executar(banco, "delete from pesquisa_municipio where pesquisa_id = :p", p=pesquisa_id)
    gravados = executar(
        banco,
        """
        insert into pesquisa_municipio (pesquisa_id, municipio_codigo, meta)
        select :p, m.codigo, x.meta
        from unnest(cast(:codigos as int[]), cast(:metas as int[])) as x (codigo, meta)
        join municipio m on m.codigo = x.codigo
        """,
        p=pesquisa_id,
        codigos=[m.codigo for m in localidades],
        metas=[m.meta for m in localidades],
    )
    if gravados != len(localidades):
        raise HTTPException(422, "Há município que não pertence ao Ceará na lista.")


@router.get("/pesquisas")
def listar(usuario: Usuario, banco: Banco) -> list[dict]:
    return linhas(
        banco,
        f"""
        select p.id, p.nome, p.inicio, p.fim, {SITUACAO} as situacao, m.papel,
               count(pm.*) as municipios, coalesce(sum(pm.meta), 0) as meta_total
        from pesquisa p
        join pesquisa_membro m on m.pesquisa_id = p.id and m.usuario_id = :u
        left join pesquisa_municipio pm on pm.pesquisa_id = p.id
        group by p.id, m.papel order by p.criado_em desc
        """,  # noqa: S608 — só trechos fixos
        u=usuario["id"],
    )


@router.post("/pesquisas", status_code=201)
def criar(dados: NovaPesquisa, usuario: Usuario, banco: Banco) -> dict:
    if not permissoes.pode_criar_pesquisa(usuario["perfil"]):
        raise HTTPException(403, "Para criar pesquisas, peça o perfil de pesquisador em Meu perfil.")
    try:
        segredo = cifra.ler_segredo(obter("CHAVE_CIFRA_PESQUISAS"))
    except ValueError as erro:
        raise HTTPException(503, "Serviço configurado de forma incorreta (variável CHAVE_CIFRA_PESQUISAS).") from erro
    pesquisa_id = str(uuid4())
    executar(
        banco,
        "insert into pesquisa (id, nome, descricao, inicio, fim, criado_por)"
        " values (:id, :nome, :descricao, :inicio, :fim, :por)",
        id=pesquisa_id,
        por=usuario["id"],
        **dados.model_dump(exclude={"municipios"}),
    )
    executar(
        banco,
        "insert into pesquisa_membro (pesquisa_id, usuario_id, papel) values (:p, :u, 'coordenador')",
        p=pesquisa_id,
        u=usuario["id"],
    )
    gravar_localidades(banco, pesquisa_id, dados.municipios)
    publica, privada = cifra.gerar_par(segredo, pesquisa_id)
    executar(
        banco,
        "insert into pesquisa_chave (pesquisa_id, publica_pem, privada_cifrada) values (:p, :pub, :priv)",
        p=pesquisa_id,
        pub=publica,
        priv=privada,
    )
    auditar(banco, usuario["id"], "criar", "pesquisa", pesquisa_id, nome=dados.nome)
    return {"id": pesquisa_id}


@router.get("/pesquisas/{pesquisa_id}")
def ver(pesquisa_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    pesquisa = exigir(banco, usuario, pesquisa_id, "ver")
    localidades = linhas(
        banco,
        """
        select m.codigo, m.nome, pm.meta from pesquisa_municipio pm
        join municipio m on m.codigo = pm.municipio_codigo
        where pm.pesquisa_id = :p order by m.nome collate "pt-BR-x-icu"
        """,
        p=pesquisa_id,
    )
    equipe = None
    if permissoes.pode(pesquisa["papel"], "ver_equipe"):
        equipe = linhas(
            banco,
            """
            select u.id, u.nome, u.email, u.situacao, m.papel from pesquisa_membro m
            join usuario u on u.id = m.usuario_id where m.pesquisa_id = :p order by u.nome, u.id
            """,
            p=pesquisa_id,
        )
    chave = linha(banco, "select publica_pem from pesquisa_chave where pesquisa_id = :p", p=pesquisa_id)
    formulario = linha(
        banco,
        """
        select (select max(versao) from formulario_versao where pesquisa_id = :p) as versao,
               exists (select 1 from formulario where pesquisa_id = :p) as tem_rascunho
        """,
        p=pesquisa_id,
    )
    ajustes = linha(
        banco,
        "select limite_pendentes, lembrete_copia_formularios, lembrete_copia_horas, cota_video_mb"
        " from pesquisa where id = :p",
        p=pesquisa_id,
    )
    envios = linha(
        banco,
        "select count(*) as total, count(*) filter (where coletor_id = :u) as meus"
        " from submissao where pesquisa_id = :p",
        p=pesquisa_id,
        u=usuario["id"],
    )
    editavel = pesquisa.pop("situacao_gravada") in ("rascunho", "em_coleta")
    return pesquisa | {
        "ajustes": ajustes,
        "envios": envios["total"] if permissoes.pode(pesquisa["papel"], "ver_todos_envios") else envios["meus"],
        "editavel": editavel and permissoes.pode(pesquisa["papel"], "editar"),
        "municipios": localidades,
        "meta_total": sum(m["meta"] for m in localidades),
        "equipe": equipe,
        "chave_publica": chave["publica_pem"] if chave else None,
        "formulario": formulario,
    }


@router.patch("/pesquisas/{pesquisa_id}")
def editar(pesquisa_id: UUID, dados: DadosPesquisa, usuario: Usuario, banco: Banco) -> dict:
    exigir_aberta(exigir(banco, usuario, pesquisa_id, "editar", travar=True))
    executar(
        banco,
        "update pesquisa set nome = :nome, descricao = :descricao, inicio = :inicio, fim = :fim,"
        " atualizado_em = now() where id = :id",
        id=pesquisa_id,
        **dados.model_dump(),
    )
    auditar(banco, usuario["id"], "editar", "pesquisa", pesquisa_id, **dados.model_dump(exclude={"descricao"}))
    return {"id": pesquisa_id}


@router.put("/pesquisas/{pesquisa_id}/municipios")
def definir_municipios(pesquisa_id: UUID, dados: Localidades, usuario: Usuario, banco: Banco) -> dict:
    pesquisa = exigir(banco, usuario, pesquisa_id, "editar", travar=True)
    exigir_aberta(pesquisa)
    if pesquisa["situacao_gravada"] == "em_coleta" and not dados.municipios:
        raise HTTPException(409, "Uma pesquisa em coleta precisa de pelo menos um município.")
    gravar_localidades(banco, pesquisa_id, dados.municipios)
    total = sum(m.meta for m in dados.municipios)
    auditar(
        banco,
        usuario["id"],
        "definir_municipios",
        "pesquisa",
        pesquisa_id,
        metas={str(m.codigo): m.meta for m in dados.municipios},
    )
    return {"meta_total": total}


class AjustesColeta(Entrada):
    limite_pendentes: int = Field(ge=1, le=1000)
    lembrete_copia_formularios: int = Field(ge=1, le=1000)
    lembrete_copia_horas: int = Field(ge=1, le=720)
    cota_video_mb: int = Field(ge=0, le=1000)


@router.put("/pesquisas/{pesquisa_id}/ajustes")
def ajustar_coleta(pesquisa_id: UUID, dados: AjustesColeta, usuario: Usuario, banco: Banco) -> dict:
    """Limite de pendências no aparelho, lembrete da cópia de segurança e cota de vídeo (plano, seção 6.3)."""
    pesquisa = exigir(banco, usuario, pesquisa_id, "ajustar_coleta", travar=True)
    exigir_aberta(pesquisa)
    executar(
        banco,
        "update pesquisa set limite_pendentes = :a, lembrete_copia_formularios = :b, lembrete_copia_horas = :c,"
        " cota_video_mb = :d, atualizado_em = now() where id = :p",
        a=dados.limite_pendentes,
        b=dados.lembrete_copia_formularios,
        c=dados.lembrete_copia_horas,
        d=dados.cota_video_mb,
        p=pesquisa_id,
    )
    auditar(banco, usuario["id"], "ajustar_coleta", "pesquisa", pesquisa_id, **dados.model_dump())
    return dados.model_dump()


class MudancaSituacao(Entrada):
    situacao: Literal["em_coleta", "encerrada", "arquivada"]


@router.post("/pesquisas/{pesquisa_id}/situacao")
def mudar_situacao(pesquisa_id: UUID, dados: MudancaSituacao, usuario: Usuario, banco: Banco) -> dict:
    pesquisa = exigir(banco, usuario, pesquisa_id, "mudar_situacao", travar=True)
    if not permissoes.pode_mudar(pesquisa["situacao"], dados.situacao):
        raise HTTPException(409, "Esta mudança de situação não é possível agora.")
    if dados.situacao == "em_coleta":
        pronta = linha(
            banco,
            """
            select exists (select 1 from pesquisa_municipio where pesquisa_id = :p) as tem_municipio,
                   exists (select 1 from formulario_versao where pesquisa_id = :p) as tem_formulario,
                   fim >= (now() at time zone 'America/Fortaleza')::date as no_prazo
            from pesquisa where id = :p
            """,
            p=pesquisa_id,
        )
        if not pronta["tem_municipio"]:
            raise HTTPException(409, "Inclua pelo menos um município antes de iniciar a coleta.")
        if not pronta["tem_formulario"]:
            raise HTTPException(409, "Publique o formulário antes de iniciar a coleta.")
        if not pronta["no_prazo"]:
            raise HTTPException(409, "O período da pesquisa já terminou. Ajuste as datas antes de iniciar.")
    executar(
        banco,
        "update pesquisa set situacao = :s, atualizado_em = now() where id = :id",
        s=dados.situacao,
        id=pesquisa_id,
    )
    auditar(banco, usuario["id"], "mudar_situacao", "pesquisa", pesquisa_id, situacao=dados.situacao)
    return {"situacao": dados.situacao}


@router.delete("/pesquisas/{pesquisa_id}", status_code=204)
def excluir(pesquisa_id: UUID, usuario: Usuario, banco: Banco) -> None:
    pesquisa = exigir(banco, usuario, pesquisa_id, "excluir", travar=True)
    if pesquisa["situacao_gravada"] != "rascunho":
        raise HTTPException(409, "Só é possível excluir um rascunho. Encerre e arquive a pesquisa.")
    executar(banco, "delete from pesquisa where id = :id", id=pesquisa_id)
    auditar(banco, usuario["id"], "excluir", "pesquisa", pesquisa_id, nome=pesquisa["nome"])


class NovoMembro(Entrada):
    email: Email
    papel: Papel
    nome: Nome | None = None


@router.post("/pesquisas/{pesquisa_id}/membros", status_code=201)
def incluir_membro(pesquisa_id: UUID, dados: NovoMembro, usuario: Usuario, banco: Banco) -> dict:
    """Inclui quem já tem conta; para quem não tem, cria o convite e devolve o código do link."""
    exigir_aberta(exigir(banco, usuario, pesquisa_id, "gerir_equipe", travar=True))
    pessoa = linha(banco, "select id, situacao from usuario where email = :e", e=dados.email)
    if pessoa and pessoa["situacao"] == "desativado":
        raise HTTPException(409, "A conta desta pessoa está desativada. Fale com a administração.")
    if pessoa and linha(
        banco,
        "select 1 from pesquisa_membro where pesquisa_id = :p and usuario_id = :u",
        p=pesquisa_id,
        u=pessoa["id"],
    ):
        raise HTTPException(409, "Esta pessoa já está na equipe.")
    codigo = None
    if pessoa:
        membro_id = pessoa["id"]
    else:
        if not dados.nome:
            raise HTTPException(422, "Esta pessoa ainda não tem conta. Informe o nome para gerar o convite.")
        membro_id, codigo = convites.convidar(banco, dados.nome, dados.email, usuario["id"])
    executar(
        banco,
        "insert into pesquisa_membro (pesquisa_id, usuario_id, papel) values (:p, :u, :papel)",
        p=pesquisa_id,
        u=membro_id,
        papel=dados.papel,
    )
    auditar(banco, usuario["id"], "incluir_membro", "pesquisa", pesquisa_id, membro=membro_id, papel=dados.papel)
    return {"usuario_id": membro_id, "codigo": codigo, "validade_horas": convites.VALIDADE_HORAS}


def exigir_outro_coordenador(banco: Connection, pesquisa_id: UUID, membro_id: UUID) -> None:
    outro = linha(
        banco,
        "select 1 from pesquisa_membro where pesquisa_id = :p and papel = 'coordenador' and usuario_id <> :u limit 1",
        p=pesquisa_id,
        u=membro_id,
    )
    if not outro:
        raise HTTPException(409, "A pesquisa precisa de pelo menos um coordenador.")


class MudancaPapel(Entrada):
    papel: Papel


@router.patch("/pesquisas/{pesquisa_id}/membros/{membro_id}")
def mudar_papel(pesquisa_id: UUID, membro_id: UUID, dados: MudancaPapel, usuario: Usuario, banco: Banco) -> dict:
    exigir_aberta(exigir(banco, usuario, pesquisa_id, "gerir_equipe", travar=True))
    if dados.papel != "coordenador":
        exigir_outro_coordenador(banco, pesquisa_id, membro_id)
    if not executar(
        banco,
        "update pesquisa_membro set papel = :papel where pesquisa_id = :p and usuario_id = :u",
        papel=dados.papel,
        p=pesquisa_id,
        u=membro_id,
    ):
        raise HTTPException(404, "Esta pessoa não está na equipe.")
    auditar(banco, usuario["id"], "mudar_papel", "pesquisa", pesquisa_id, membro=membro_id, papel=dados.papel)
    return {"papel": dados.papel}


@router.delete("/pesquisas/{pesquisa_id}/membros/{membro_id}", status_code=204)
def remover_membro(pesquisa_id: UUID, membro_id: UUID, usuario: Usuario, banco: Banco) -> None:
    exigir(banco, usuario, pesquisa_id, "gerir_equipe", travar=True)
    exigir_outro_coordenador(banco, pesquisa_id, membro_id)
    if not executar(
        banco,
        "delete from pesquisa_membro where pesquisa_id = :p and usuario_id = :u",
        p=pesquisa_id,
        u=membro_id,
    ):
        raise HTTPException(404, "Esta pessoa não está na equipe.")
    auditar(banco, usuario["id"], "remover_membro", "pesquisa", pesquisa_id, membro=membro_id)


@router.post("/pesquisas/{pesquisa_id}/membros/{membro_id}/link", status_code=201)
def novo_link_convite(pesquisa_id: UUID, membro_id: UUID, usuario: Usuario, banco: Banco) -> dict:
    """Refaz o convite vencido. Só para convites que a própria pessoa criou; os demais são com a administração."""
    exigir(banco, usuario, pesquisa_id, "gerir_equipe")
    convite = linha(
        banco,
        """
        select 1 from pesquisa_membro m
        join usuario u on u.id = m.usuario_id and u.situacao = 'convidado'
        where m.pesquisa_id = :p and m.usuario_id = :u and :eu = (
          select l.criado_por from link_acesso l where l.usuario_id = u.id order by l.id desc limit 1)
        """,
        p=pesquisa_id,
        u=membro_id,
        eu=usuario["id"],
    )
    if not convite:
        raise HTTPException(409, "Só quem convidou, ou a administração, pode gerar outro link para esta pessoa.")
    codigo = convites.gerar_link(banco, membro_id, "convite", usuario["id"])
    auditar(banco, usuario["id"], "gerar_link_convite", "usuario", membro_id)
    return {"codigo": codigo, "validade_horas": convites.VALIDADE_HORAS}
