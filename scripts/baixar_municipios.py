"""Baixa do IBGE os limites e os nomes dos 184 municípios do Ceará e gera os arquivos versionados.

Uso: python scripts/baixar_municipios.py

Gera:
- supabase/dados/municipios-ce.geojson: malha intermediária, com nomes (carregada no banco);
- frontend/public/geo/municipios-ce.json: malha mínima, com nomes (mapa da interface).

Só usa a biblioteca padrão. Repetir no início de cada pesquisa nova, se o IBGE tiver publicado malha mais recente.
"""

import gzip
import json
import urllib.request
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
API = "https://servicodados.ibge.gov.br/api"
UF = 23
TOTAL = 184


def obter(url: str) -> object:
    requisicao = urllib.request.Request(url, headers={"Accept-Encoding": "gzip"})
    with urllib.request.urlopen(requisicao, timeout=90) as resposta:
        corpo = resposta.read()
        if resposta.headers.get("Content-Encoding") == "gzip":
            corpo = gzip.decompress(corpo)
    return json.loads(corpo)


def juntar(malha: dict, nomes: dict[int, str]) -> dict:
    """Une contornos e nomes pelo código do IBGE; recusa qualquer divergência."""
    contornos = {int(f["properties"]["codarea"]): f["geometry"] for f in malha["features"]}
    if set(contornos) != set(nomes) or len(contornos) != TOTAL or len(malha["features"]) != TOTAL:
        raise SystemExit(f"Contornos ({len(contornos)}) e nomes ({len(nomes)}) não coincidem nos {TOTAL} municípios.")
    return {
        "type": "FeatureCollection",
        "fonte": "IBGE, API de malhas geográficas (v4) e API de localidades (v1)",
        "obtido_em": date.today().isoformat(),
        "features": [
            {"type": "Feature", "properties": {"codigo": c, "nome": nomes[c]}, "geometry": contornos[c]}
            for c in sorted(contornos)
        ],
    }


def gravar(caminho: Path, dados: dict) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    caminho.write_text(texto + "\n", encoding="utf-8", newline="\n")
    print(f"{caminho.relative_to(RAIZ)}: {len(dados['features'])} municípios, {caminho.stat().st_size // 1024} KB")


def principal() -> None:
    lista = obter(f"{API}/v1/localidades/estados/{UF}/municipios")
    nomes = {int(m["id"]): m["nome"] for m in lista}
    destinos = {
        "intermediaria": RAIZ / "supabase/dados/municipios-ce.geojson",
        "minima": RAIZ / "frontend/public/geo/municipios-ce.json",
    }
    for qualidade, destino in destinos.items():
        malha = obter(
            f"{API}/v4/malhas/estados/{UF}?intrarregiao=municipio&qualidade={qualidade}"
            "&formato=application/vnd.geo%2Bjson"
        )
        gravar(destino, juntar(malha, nomes))


if __name__ == "__main__":
    principal()
