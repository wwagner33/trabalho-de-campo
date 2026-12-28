"""Matriz de permissões (plano, seção 5.6). Único lugar que diz quem pode o quê."""

ADMINISTRADOR, PESQUISADOR, CAMPO, COORDENADOR = "administrador", "pesquisador", "campo", "coordenador"

# Perfis globais que podem criar pesquisas; quem cria torna-se coordenador.
# O administrador inclui as permissões do pesquisador (D25).
CRIAM_PESQUISA = frozenset({ADMINISTRADOR, PESQUISADOR})

# Ação na pesquisa -> papéis, dentro da pesquisa, que podem executá-la. O perfil global não abre nenhuma delas (P7).
ACOES_NA_PESQUISA: dict[str, frozenset[str]] = {
    "ver": frozenset({COORDENADOR, PESQUISADOR, CAMPO}),
    "ver_equipe": frozenset({COORDENADOR, PESQUISADOR}),
    "editar": frozenset({COORDENADOR}),
    "gerir_equipe": frozenset({COORDENADOR}),
    "mudar_situacao": frozenset({COORDENADOR}),
    "excluir": frozenset({COORDENADOR}),
    "ver_formulario": frozenset({COORDENADOR, PESQUISADOR, CAMPO}),
    "editar_formulario": frozenset({COORDENADOR, PESQUISADOR}),
    "publicar_formulario": frozenset({COORDENADOR}),
    # Fase 3. A equipe de campo vê e retifica só os próprios envios (filtro nas consultas).
    "coletar": frozenset({COORDENADOR, PESQUISADOR, CAMPO}),
    "ver_envios": frozenset({COORDENADOR, PESQUISADOR, CAMPO}),
    "ver_todos_envios": frozenset({COORDENADOR, PESQUISADOR}),
    "ver_identificados": frozenset({COORDENADOR}),
    "retificar_qualquer": frozenset({COORDENADOR}),
    "importar_copia": frozenset({COORDENADOR, PESQUISADOR, CAMPO}),
    "ajustar_coleta": frozenset({COORDENADOR}),
    # Fase 4. A equipe de campo vê só o próprio progresso (filtro nas consultas, como em ver_envios).
    "ver_monitoramento": frozenset({COORDENADOR, PESQUISADOR, CAMPO}),
    # Fase 5. A exportação identificada usa ver_identificados (só a coordenação, com auditoria).
    "analisar": frozenset({COORDENADOR, PESQUISADOR}),
    "exportar": frozenset({COORDENADOR, PESQUISADOR}),
    "ajustar_ausentes": frozenset({COORDENADOR}),
}


def pode_criar_pesquisa(perfil: str) -> bool:
    return perfil in CRIAM_PESQUISA


def pode(papel: str, acao: str) -> bool:
    return papel in ACOES_NA_PESQUISA[acao]


# Mudanças de situação pedidas pela coordenação. O fim do período encerra a pesquisa sozinho (ver api/pesquisas.py).
MUDANCAS = {("rascunho", "em_coleta"), ("em_coleta", "encerrada"), ("encerrada", "arquivada")}


def pode_mudar(de: str, para: str) -> bool:
    return (de, para) in MUDANCAS
