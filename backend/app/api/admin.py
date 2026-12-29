"""Administração: pessoas, pedidos de perfil, configuração e auditoria."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException

from app import convites
from app.api.esquemas import Email, Entrada, Nome, Papel, Perfil
from app.banco import Banco, auditar, executar, linha, linhas
from app.sessao import Administrador

router = APIRouter(tags=["administração"])


class Convite(Entrada):
    nome: Nome
    email: Email


@router.post("/convites", status_code=201)
def convidar(dados: Convite, admin: Administrador, banco: Banco) -> dict:
    usuario_id, codigo = convites.convidar(banco, dados.nome, dados.email, admin["id"])
    return {"usuario_id": usuario_id, "codigo": codigo, "validade_horas": convites.VALIDADE_HORAS}


@router.get("/admin/usuarios")
def usuarios(admin: Administrador, banco: Banco) -> list[dict]:
    return linhas(
        banco,
        """
        select u.id, u.nome, u.email, u.perfil, u.situacao, u.criado_em,
               exists (select 1 from auth.mfa_factors f
                       where f.user_id = u.id and f.status = 'verified') as segundo_fator
        from usuario u order by u.nome, u.id
        """,
    )


class UsuarioMudanca(Entrada):
    perfil: Perfil | None = None
    situacao: Literal["ativo", "desativado"] | None = None


@router.patch("/admin/usuarios/{usuario_id}")
def alterar_usuario(usuario_id: UUID, dados: UsuarioMudanca, admin: Administrador, banco: Banco) -> dict:
    # Uma mudança por vez, para nunca restar a plataforma sem administrador.
    executar(banco, "select pg_advisory_xact_lock(hashtext('administradores'))")
    atual = linha(banco, "select perfil, situacao from usuario where id = :id for update", id=usuario_id)
    if not atual:
        raise HTTPException(404, "Pessoa não encontrada.")
    perfil = dados.perfil or atual["perfil"]
    situacao = dados.situacao or atual["situacao"]
    if dados.situacao == "ativo" and atual["situacao"] != "ativo":
        # Quem nunca definiu a senha volta a "convidado" e precisa de um link novo.
        ja_entrou = linha(
            banco, "select 1 from link_acesso where usuario_id = :id and usado_em is not null limit 1", id=usuario_id
        )
        situacao = "ativo" if ja_entrou else "convidado"
    outro_admin = linha(
        banco,
        "select 1 from usuario where perfil = 'administrador' and situacao = 'ativo' and id <> :id limit 1",
        id=usuario_id,
    )
    era_admin_ativo = atual["perfil"] == "administrador" and atual["situacao"] == "ativo"
    if era_admin_ativo and not outro_admin and (perfil != "administrador" or situacao != "ativo"):
        raise HTTPException(409, "A plataforma precisa de pelo menos um administrador ativo.")
    executar(
        banco,
        "update usuario set perfil = :p, situacao = :s, atualizado_em = now() where id = :id",
        p=perfil,
        s=situacao,
        id=usuario_id,
    )
    if perfil != "campo":
        executar(
            banco,
            "update solicitacao_perfil set situacao = 'aprovada', decidida_por = :a, decidida_em = now()"
            " where usuario_id = :id and situacao = 'pendente'",
            a=admin["id"],
            id=usuario_id,
        )
    if situacao == "desativado":
        convites.encerrar_sessoes(banco, usuario_id)
        executar(
            banco,
            "update link_acesso set cancelado_em = now()"
            " where usuario_id = :id and usado_em is null and cancelado_em is null",
            id=usuario_id,
        )
    auditar(
        banco,
        admin["id"],
        "alterar_usuario",
        "usuario",
        usuario_id,
        antes=atual,
        depois={"perfil": perfil, "situacao": situacao},
    )
    return {"perfil": perfil, "situacao": situacao}


@router.post("/admin/usuarios/{usuario_id}/link", status_code=201)
def novo_link(usuario_id: UUID, admin: Administrador, banco: Banco) -> dict:
    """Novo link: de primeiro acesso para quem ainda não entrou; de redefinição de senha para os demais."""
    alvo = linha(banco, "select situacao from usuario where id = :id", id=usuario_id)
    if not alvo:
        raise HTTPException(404, "Pessoa não encontrada.")
    if alvo["situacao"] == "desativado":
        raise HTTPException(409, "Reative a conta antes de gerar um link.")
    tipo = "convite" if alvo["situacao"] == "convidado" else "redefinicao"
    codigo = convites.gerar_link(banco, usuario_id, tipo, admin["id"])
    auditar(banco, admin["id"], f"gerar_link_{tipo}", "usuario", usuario_id)
    return {"codigo": codigo, "tipo": tipo, "validade_horas": convites.VALIDADE_HORAS}


@router.delete("/admin/usuarios/{usuario_id}/segundo-fator", status_code=204)
def remover_segundo_fator(usuario_id: UUID, admin: Administrador, banco: Banco) -> None:
    """Para quem perdeu o celular com o aplicativo de códigos."""
    if not executar(banco, "delete from auth.mfa_factors where user_id = :id", id=usuario_id):
        raise HTTPException(404, "Esta pessoa não usa o segundo fator.")
    convites.encerrar_sessoes(banco, usuario_id)
    auditar(banco, admin["id"], "remover_segundo_fator", "usuario", usuario_id)


@router.get("/admin/solicitacoes")
def solicitacoes(admin: Administrador, banco: Banco) -> list[dict]:
    return linhas(
        banco,
        """
        select s.id, s.criada_em, u.id as usuario_id, u.nome, u.email
        from solicitacao_perfil s join usuario u on u.id = s.usuario_id
        where s.situacao = 'pendente' order by s.id
        """,
    )


class Decisao(Entrada):
    aprovar: bool


@router.patch("/admin/solicitacoes/{solicitacao_id}")
def decidir(solicitacao_id: int, dados: Decisao, admin: Administrador, banco: Banco) -> dict:
    situacao = "aprovada" if dados.aprovar else "negada"
    pedido = linha(
        banco,
        "update solicitacao_perfil set situacao = :s, decidida_por = :a, decidida_em = now()"
        " where id = :id and situacao = 'pendente' returning usuario_id",
        s=situacao,
        a=admin["id"],
        id=solicitacao_id,
    )
    if not pedido:
        raise HTTPException(409, "Este pedido já foi decidido.")
    if dados.aprovar:
        executar(
            banco,
            "update usuario set perfil = 'pesquisador', atualizado_em = now() where id = :id and perfil = 'campo'",
            id=pedido["usuario_id"],
        )
    auditar(banco, admin["id"], f"solicitacao_{situacao}", "usuario", pedido["usuario_id"])
    return {"situacao": situacao}


class Configuracao(Entrada):
    aceite_pesquisador: Literal["automatico", "manual"]


@router.get("/admin/configuracao")
def configuracao(admin: Administrador, banco: Banco) -> dict:
    r = linha(banco, "select valor from configuracao where chave = 'aceite_pesquisador'")
    return {"aceite_pesquisador": r["valor"] if r else "manual"}


@router.patch("/admin/configuracao")
def alterar_configuracao(dados: Configuracao, admin: Administrador, banco: Banco) -> dict:
    executar(
        banco,
        "insert into configuracao (chave, valor) values ('aceite_pesquisador', to_jsonb(cast(:v as text)))"
        " on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()",
        v=dados.aceite_pesquisador,
    )
    auditar(banco, admin["id"], "alterar_configuracao", "configuracao", "aceite_pesquisador", **dados.model_dump())
    return dados.model_dump()


@router.get("/admin/pesquisas")
def pesquisas(admin: Administrador, banco: Banco) -> list[dict]:
    """Só o necessário para saber que a pesquisa existe; os dados exigem ser membro (P7)."""
    return linhas(
        banco,
        """
        select p.id, p.nome,
               exists (select 1 from pesquisa_membro m where m.pesquisa_id = p.id and m.usuario_id = :eu) as sou_membro
        from pesquisa p order by p.nome, p.id
        """,
        eu=admin["id"],
    )


class Inclusao(Entrada):
    papel: Papel


@router.post("/admin/pesquisas/{pesquisa_id}/entrar", status_code=201)
def entrar_na_pesquisa(pesquisa_id: UUID, dados: Inclusao, admin: Administrador, banco: Banco) -> dict:
    if not linha(banco, "select 1 from pesquisa where id = :id", id=pesquisa_id):
        raise HTTPException(404, "Pesquisa não encontrada.")
    novo = executar(
        banco,
        "insert into pesquisa_membro (pesquisa_id, usuario_id, papel) values (:p, :u, :papel) on conflict do nothing",
        p=pesquisa_id,
        u=admin["id"],
        papel=dados.papel,
    )
    if not novo:
        raise HTTPException(409, "Você já participa desta pesquisa.")
    auditar(banco, admin["id"], "administrador_entrou", "pesquisa", pesquisa_id, papel=dados.papel)
    return {"papel": dados.papel}


@router.get("/admin/auditoria")
def auditoria(admin: Administrador, banco: Banco) -> list[dict]:
    return linhas(
        banco,
        """
        select a.id, a.criado_em, a.acao, a.entidade, a.entidade_id, a.detalhes, u.nome as ator
        from auditoria a left join usuario u on u.id = a.ator_id order by a.id desc limit 100
        """,
    )
