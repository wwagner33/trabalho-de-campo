"""Carrega no banco os 184 municípios do Ceará, a partir de supabase/dados/municipios-ce.geojson.

Uso: DATABASE_URL=postgresql://... python scripts/carregar_municipios.py
Pode ser repetido: atualiza nomes e limites sem duplicar.
"""

import json
import os
from pathlib import Path

import psycopg

ARQUIVO = Path(__file__).resolve().parent.parent / "supabase/dados/municipios-ce.geojson"
SQL = """
insert into public.municipio (codigo, nome, geom, malha_obtida_em)
values (%s, %s,
        extensions.st_multi(extensions.st_collectionextract(extensions.st_makevalid(
            extensions.st_setsrid(extensions.st_geomfromgeojson(%s), 4326)), 3)), %s)
on conflict (codigo) do update
  set nome = excluded.nome, geom = excluded.geom, malha_obtida_em = excluded.malha_obtida_em
"""


def principal() -> None:
    dados = json.loads(ARQUIVO.read_text(encoding="utf-8"))
    linhas = [
        (f["properties"]["codigo"], f["properties"]["nome"], json.dumps(f["geometry"]), dados["obtido_em"])
        for f in dados["features"]
    ]
    with psycopg.connect(os.environ["DATABASE_URL"], prepare_threshold=None) as conexao:
        with conexao.cursor() as cursor:
            cursor.executemany(SQL, linhas)
        total = conexao.execute("select count(*) from public.municipio").fetchone()[0]
    print(f"{total} municípios no banco.")


if __name__ == "__main__":
    principal()
