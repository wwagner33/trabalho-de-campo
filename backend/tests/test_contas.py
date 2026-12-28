"""Convite, links de uso único, sessão e administração, com o Supabase local de verdade."""

import os

import httpx2 as httpx
import jwt
import pytest

from app.banco import executar, linha, motor
from tests.conftest import SENHA, Pessoa, email_novo, entrar, pedir_token


def definir(cliente, codigo, senha=SENHA):
    return cliente.post("/api/v1/acesso/definir-senha", json={"codigo": codigo, "senha": senha})


def convidar(admin, email=None):
    return admin.ok("POST", "/convites", {"nome": "Convidada Fictícia", "email": email or email_novo()})


def test_cadastro_direto_e_recusado(admin):
    r = httpx.post(
        f"{os.environ['SUPABASE_URL']}/auth/v1/signup",
        headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]},
        json={"email": email_novo("intruso"), "password": SENHA},
    )
    assert r.status_code in (400, 403, 422), r.text


@pytest.mark.parametrize(
    "tabela", ["usuario", "link_acesso", "pesquisa", "pesquisa_chave", "municipio", "auditoria", "configuracao"]
)
def test_papeis_publicos_nao_leem_o_banco(admin, tabela):
    with motor().connect() as banco:
        for papel in ("anon", "authenticated"):
            r = linha(
                banco,
                "select has_table_privilege(:p, :t, 'select,insert,update,delete') as pode, relrowsecurity as rls"
                " from pg_class where oid = cast(:t as regclass)",
                p=papel,
                t=f"public.{tabela}",
            )
            assert r == {"pode": False, "rls": True}


def test_convite_vale_uma_vez_e_cria_equipe_de_campo(admin, cliente):
    email = email_novo()
    convite = convidar(admin, email.upper())
    consulta = cliente.post("/api/v1/acesso/consultar", json={"codigo": convite["codigo"]}).json()
    assert consulta == {"tipo": "convite", "nome": "Convidada Fictícia", "email": email}
    assert not pedir_token(email).is_success  # sem senha definida, não entra
    assert definir(cliente, convite["codigo"], "curta").status_code == 422
    assert definir(cliente, convite["codigo"]).json() == {"email": email}
    assert definir(cliente, convite["codigo"], "outra-senha-longa").status_code == 410
    assert Pessoa(cliente, convite["usuario_id"], email).ok("GET", "/eu")["perfil"] == "campo"


def test_link_vencido_e_link_substituido_nao_valem(admin, cliente):
    convite = convidar(admin)
    novo = admin.ok("POST", f"/admin/usuarios/{convite['usuario_id']}/link")
    assert definir(cliente, convite["codigo"]).status_code == 410
    with motor().begin() as banco:
        executar(
            banco,
            "update link_acesso set expira_em = now() - interval '1 second' where usuario_id = :u",
            u=convite["usuario_id"],
        )
    assert definir(cliente, novo["codigo"]).status_code == 410


def test_codigo_do_link_nao_fica_no_banco(admin):
    codigo = convidar(admin)["codigo"]
    with motor().connect() as banco:
        assert not linha(banco, "select 1 from link_acesso l where l::text like :c", c=f"%{codigo}%")
        assert not linha(banco, "select 1 from auditoria a where a::text like :c", c=f"%{codigo}%")


def test_convite_repetido_e_recusado(admin):
    email = email_novo()
    convidar(admin, email)
    assert admin.chamar("POST", "/convites", {"nome": "Outra", "email": email}).status_code == 409


def test_erro_de_validacao_nao_devolve_a_senha(cliente):
    r = definir(cliente, "x" * 30, "segredo")
    assert r.status_code == 422
    assert r.json()["detail"] == "Confira o campo senha."


def test_token_ausente_adulterado_ou_de_outra_chave(admin, cliente):
    def eu(token):
        return cliente.get("/api/v1/eu", headers={"Authorization": f"Bearer {token}"}).status_code

    assert cliente.get("/api/v1/eu").status_code == 401
    cabeca, corpo, assinatura = admin.token.split(".")
    assert eu(f"{cabeca}.{corpo}.{'A' * len(assinatura)}") == 401
    dados = jwt.decode(admin.token, options={"verify_signature": False})
    assert eu(jwt.encode(dados, "chave-inventada-com-32-caracteres!!", algorithm="HS256")) == 401
    assert eu(jwt.encode(dados, None, algorithm="none")) == 401


def test_redefinir_senha_encerra_as_sessoes(admin, fabrica, cliente):
    pessoa = fabrica()
    link = admin.ok("POST", f"/admin/usuarios/{pessoa.id}/link")
    assert link["tipo"] == "redefinicao"
    pessoa.ok("GET", "/eu")  # gerar o link não derruba ninguém
    assert definir(cliente, link["codigo"], "nova-senha-ficticia").is_success
    assert pessoa.chamar("GET", "/eu").status_code == 401
    assert not pedir_token(pessoa.email).is_success
    entrar(pessoa.email, "nova-senha-ficticia")


def test_desativar_vale_na_hora_e_reativar_devolve_o_acesso(admin, fabrica):
    pessoa = fabrica()
    admin.ok("PATCH", f"/admin/usuarios/{pessoa.id}", {"situacao": "desativado"})
    assert pessoa.chamar("GET", "/eu").status_code == 401
    assert Pessoa(pessoa.http, pessoa.id, pessoa.email).chamar("GET", "/eu").status_code == 403
    assert admin.chamar("POST", f"/admin/usuarios/{pessoa.id}/link").status_code == 409
    assert admin.ok("PATCH", f"/admin/usuarios/{pessoa.id}", {"situacao": "ativo"})["situacao"] == "ativo"
    Pessoa(pessoa.http, pessoa.id, pessoa.email).ok("GET", "/eu")


def test_reativar_quem_nunca_entrou_volta_a_convidado(admin):
    convite = convidar(admin)
    rota = f"/admin/usuarios/{convite['usuario_id']}"
    admin.ok("PATCH", rota, {"situacao": "desativado"})
    assert admin.ok("PATCH", rota, {"situacao": "ativo"})["situacao"] == "convidado"


def test_solicitacao_nos_modos_manual_e_automatico(admin, fabrica):
    admin.ok("PATCH", "/admin/configuracao", {"aceite_pesquisador": "manual"})
    aprovada, negada, automatica = fabrica(), fabrica(), fabrica()
    try:
        for pessoa in (aprovada, negada):
            assert pessoa.ok("POST", "/eu/solicitacao-perfil") == {"situacao": "pendente"}
            assert pessoa.chamar("POST", "/eu/solicitacao-perfil").status_code == 409
        pendentes = {s["usuario_id"]: s["id"] for s in admin.ok("GET", "/admin/solicitacoes")}
        admin.ok("PATCH", f"/admin/solicitacoes/{pendentes[aprovada.id]}", {"aprovar": True})
        admin.ok("PATCH", f"/admin/solicitacoes/{pendentes[negada.id]}", {"aprovar": False})
        repetida = admin.chamar("PATCH", f"/admin/solicitacoes/{pendentes[negada.id]}", {"aprovar": True})
        assert repetida.status_code == 409
        assert aprovada.ok("GET", "/eu")["perfil"] == "pesquisador"
        assert negada.ok("GET", "/eu")["perfil"] == "campo"

        admin.ok("PATCH", "/admin/configuracao", {"aceite_pesquisador": "automatico"})
        assert automatica.ok("POST", "/eu/solicitacao-perfil") == {"situacao": "automatica"}
        assert automatica.ok("GET", "/eu")["perfil"] == "pesquisador"
    finally:
        admin.ok("PATCH", "/admin/configuracao", {"aceite_pesquisador": "manual"})


def test_auditoria_registra_e_nao_pode_ser_alterada(admin, fabrica):
    pessoa = fabrica()
    admin.ok("PATCH", f"/admin/usuarios/{pessoa.id}", {"perfil": "pesquisador"})
    registro = next(a for a in admin.ok("GET", "/admin/auditoria") if a["entidade_id"] == pessoa.id)
    assert registro["acao"] == "alterar_usuario"
    assert registro["detalhes"]["depois"] == {"perfil": "pesquisador", "situacao": "ativo"}
    for sql in ("update auditoria set acao = 'x'", "delete from auditoria", "truncate auditoria"):
        with pytest.raises(Exception, match="somente inserções"), motor().begin() as banco:
            executar(banco, sql)


def test_segundo_fator_passa_a_ser_exigido_e_pode_ser_removido(admin, fabrica):
    """Com um fator verificado, o token só de senha (aal1) deixa de valer. O fluxo com código está no teste da tela."""
    pessoa = fabrica()
    with motor().begin() as banco:
        executar(
            banco,
            "insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)"
            " values (gen_random_uuid(), :u, 'totp', 'verified', 'x', now(), now())",
            u=pessoa.id,
        )
    assert pessoa.chamar("GET", "/eu").status_code == 401
    admin.ok("DELETE", f"/admin/usuarios/{pessoa.id}/segundo-fator")
    assert Pessoa(pessoa.http, pessoa.id, pessoa.email).ok("GET", "/eu")["segundo_fator"] is False


def test_trocar_a_senha_pede_a_atual_e_encerra_as_outras_sessoes(fabrica):
    # ASVS 5.0, 6.2.2 e 6.2.3: a própria pessoa troca a senha, informando a atual.
    pessoa = fabrica()
    outra = Pessoa(pessoa.http, pessoa.id, pessoa.email)  # outra sessão, como a de um aparelho de coleta
    outra.ok("GET", "/eu")
    nova = "outra-senha-ficticia"
    errada = pessoa.chamar("POST", "/eu/senha", {"atual": "senha-errada-ficticia", "nova": nova})
    assert errada.status_code == 400
    assert errada.json()["detail"] == "A senha atual não confere."
    comum = pessoa.chamar("POST", "/eu/senha", {"atual": SENHA, "nova": "Password1234"})
    assert comum.status_code == 422
    assert "muito usada" in comum.json()["detail"]
    assert pessoa.chamar("POST", "/eu/senha", {"atual": SENHA, "nova": SENHA}).status_code == 422
    outra.ok("GET", "/eu")  # nada mudou com as tentativas recusadas

    assert pessoa.ok("POST", "/eu/senha", {"atual": SENHA, "nova": nova}) == {"trocada": True}
    # Todas as sessões terminam, inclusive a de quem trocou: entra-se de novo com a senha nova.
    assert pessoa.chamar("GET", "/eu").status_code == 401
    assert outra.chamar("GET", "/eu").status_code == 401
    assert not pedir_token(pessoa.email).is_success
    entrar(pessoa.email, nova)
    with motor().connect() as banco:
        assert linha(banco, "select 1 from auditoria where acao = 'trocar_senha' and ator_id = :id", id=pessoa.id)


def test_sair_invalida_o_token_na_hora(fabrica):
    # ASVS 5.0, 7.4.1: o token assinado ainda não venceu, mas a sessão dele acabou; a API confere a sessão no banco.
    pessoa = fabrica()
    outra = Pessoa(pessoa.http, pessoa.id, pessoa.email)
    pessoa.ok("GET", "/eu")
    r = httpx.post(
        f"{os.environ['SUPABASE_URL']}/auth/v1/logout?scope=local",
        headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"], "Authorization": f"Bearer {pessoa.token}"},
        timeout=20,
    )
    assert r.status_code == 204, r.text
    assert pessoa.chamar("GET", "/eu").status_code == 401
    outra.ok("GET", "/eu")  # sair de uma sessão não encerra as outras


def test_troca_de_senha_suspensa_depois_de_cinco_recusas(fabrica):
    # ASVS 5.0, 6.3.1: quem tiver só a sessão aberta não descobre a senha atual por tentativa.
    pessoa = fabrica()
    for _ in range(5):
        r = pessoa.chamar("POST", "/eu/senha", {"atual": "senha-errada-ficticia", "nova": "outra-senha-ficticia"})
        assert r.status_code == 400
    r = pessoa.chamar("POST", "/eu/senha", {"atual": SENHA, "nova": "outra-senha-ficticia"})
    assert r.status_code == 429
    assert "Espere 15 minutos" in r.json()["detail"]
    pessoa.ok("GET", "/eu")  # a sessão continua, e a senha não mudou
    entrar(pessoa.email, SENHA)
    with motor().connect() as banco:
        n = linha(
            banco,
            "select count(*) as n from auditoria where acao = 'trocar_senha_recusada' and ator_id = :id",
            id=pessoa.id,
        )["n"]
    assert n == 5


def test_senha_comum_e_recusada_no_link_e_o_link_continua_valendo(admin, cliente):
    # ASVS 5.0, 6.2.4: senhas comuns de 10 caracteres ou mais, sem diferença de maiúsculas.
    convite = convidar(admin)
    r = definir(cliente, convite["codigo"], "QWERTYUIOP")
    assert r.status_code == 422
    assert "muito usada" in r.json()["detail"]
    assert definir(cliente, convite["codigo"]).is_success
