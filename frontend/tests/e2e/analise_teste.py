"""Dados fictícios no Supabase LOCAL para analise.spec.ts (critérios de aceite da Fase 5).

    preparar   uma pesquisa em coleta com 40 formulários fictícios (Caucaia e Brejo Santo) e imprime JSON com os
               e-mails, a pesquisa e os números esperados, calculados aqui com o módulo statistics da biblioteca
               padrão, a partir das respostas enviadas (sem passar pelo código de análise da plataforma).

Os formulários passam pelo mesmo caminho do aplicativo de coleta (POST /coleta/sincronizar), com aparelho habilitado.
"""

import json
import random
import statistics
import sys
from collections import Counter
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from monitoramento_teste import (  # noqa: E402
    BREJO_SANTO,
    CAUCAIA,
    SENHA,
    agora,
    formulario,
    pessoa,
    pontos_em,
)

N = 40
ESCALA = {"tipo": "escala", "min": 1, "max": 5, "rotulo_min": "Discordo", "rotulo_max": "Concordo"}
FORMULARIO = {
    "titulo": "Formulário fictício de análise",
    "descricao": "",
    "secoes": [
        {
            "titulo": "Entrevista",
            "perguntas": [
                {"variavel": "cpf", "enunciado": "CPF", "tipo": "texto_curto", "sensivel": "hash"},
                {
                    "variavel": "sexo",
                    "enunciado": "Sexo",
                    "tipo": "escolha_unica",
                    "opcoes": [{"valor": 1, "rotulo": "Feminino"}, {"valor": 2, "rotulo": "Masculino"}],
                },
                {
                    "variavel": "escolaridade",
                    "enunciado": "Escolaridade",
                    "tipo": "escolha_unica",
                    "mensuracao": "ordinal",
                    "opcoes": [
                        {"valor": 1, "rotulo": "Nenhuma"},
                        {"valor": 2, "rotulo": "Fundamental"},
                        {"valor": 3, "rotulo": "Médio"},
                        {"valor": 4, "rotulo": "Superior"},
                    ],
                },
                {"variavel": "renda", "enunciado": "Renda mensal", "tipo": "decimal", "min": 0},
                *({"variavel": f"l{k}", "enunciado": f"Afirmação {k}"} | ESCALA for k in (1, 2, 3)),
            ],
        }
    ],
}


def respostas(i: int, r: random.Random) -> dict:
    escolaridade = 1 + i % 4
    base = r.randrange(1, 6)
    resposta = {
        "cpf": f"{100 + i:03d}.{200 + i:03d}.{300 + i:03d}-{i % 100:02d}",
        "sexo": 1 + (i % 3 == 0),
        "escolaridade": escolaridade,
        **{f"l{k}": min(5, max(1, base + r.choice((-1, 0, 1)))) for k in (1, 2, 3)},
    }
    if i % 9 != 4:  # alguns sem renda
        resposta["renda"] = round(700 + 400 * escolaridade + r.uniform(-250, 250), 2)
    return resposta


def preparar() -> dict:
    from fastapi.testclient import TestClient

    from main import app

    r = random.Random(5)  # noqa: S311 — sequência reprodutível de teste, não criptografia
    with TestClient(app) as http:
        coordenacao = pessoa(http, "pesquisador", "Coordenadora Fictícia")
        pesquisadora = pessoa(http, "pesquisador", "Pesquisadora Fictícia")
        campo = pessoa(http, "campo", "Ana Fictícia")
        hoje = agora().date()
        pid = coordenacao.ok(
            "POST",
            "/pesquisas",
            {
                "nome": "Pesquisa fictícia de análise",
                "descricao": "Dados inventados para os testes da Fase 5.",
                "inicio": str(hoje - timedelta(days=5)),
                "fim": str(hoje + timedelta(days=30)),
                "municipios": [{"codigo": CAUCAIA, "meta": 30}, {"codigo": BREJO_SANTO, "meta": 10}],
            },
        )["id"]
        coordenacao.ok("POST", f"/pesquisas/{pid}/membros", {"email": pesquisadora.email, "papel": "pesquisador"})
        coordenacao.ok("POST", f"/pesquisas/{pid}/membros", {"email": campo.email, "papel": "campo"})
        revisao = coordenacao.ok("GET", f"/pesquisas/{pid}/formulario")["revisao"]
        corpo = {"formulario": FORMULARIO, "revisao": revisao}
        revisao = coordenacao.ok("PUT", f"/pesquisas/{pid}/formulario", corpo)["revisao"]
        coordenacao.ok("POST", f"/pesquisas/{pid}/formulario/publicar", {"revisao": revisao})
        coordenacao.ok("POST", f"/pesquisas/{pid}/situacao", {"situacao": "em_coleta"})

        pontos = {CAUCAIA: pontos_em(CAUCAIA, 1)[0], BREJO_SANTO: pontos_em(BREJO_SANTO, 1)[0]}
        todas, envios = [], []
        for i in range(N):
            municipio = BREJO_SANTO if i % 4 == 0 else CAUCAIA
            resposta = respostas(i, r)
            todas.append((municipio, resposta))
            envio = formulario(pid, municipio, pontos[municipio], agora() - timedelta(minutes=i))
            envio["revisoes"][0]["respostas"] = resposta
            envios.append(envio)
        campo.aparelho().enviar(envios)

    rendas = [x["renda"] for _, x in todas if "renda" in x]
    escolaridade = Counter(x["escolaridade"] for _, x in todas)
    brejo = [x for m, x in todas if m == BREJO_SANTO]
    return {
        "pesquisa": pid,
        "coordenacao": coordenacao.email,
        "pesquisadora": pesquisadora.email,
        "campo": campo.email,
        "senha": SENHA,
        "esperado": {
            "formularios": N,
            "renda_n": len(rendas),
            "renda_media": statistics.fmean(rendas),
            "renda_desvio": statistics.stdev(rendas),
            "escolaridade": [escolaridade[k] for k in (1, 2, 3, 4)],
            "brejo_santo": len(brejo),
            "brejo_santo_feminino": sum(1 for x in brejo if x["sexo"] == 1),
            "cpfs": [x["cpf"] for _, x in todas],
        },
    }


if __name__ == "__main__":
    if sys.argv[1:] == ["preparar"]:
        print(json.dumps(preparar(), ensure_ascii=False))
    else:
        raise SystemExit(__doc__)
