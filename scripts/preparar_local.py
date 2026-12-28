"""Prepara o ambiente local depois de `npx supabase start`: grava .env.local e carrega os municípios.

Uso: python scripts/preparar_local.py
As chaves gravadas são as do Supabase local, sem valor fora deste computador. .env.local não é versionado.
Um .env.local que aponte para outro endereço (projeto remoto) nunca é alterado.
"""

import base64
import json
import os
import secrets
import shutil
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ARQUIVO = RAIZ / ".env.local"


def principal() -> None:
    npx = shutil.which("npx") or "npx"
    saida = subprocess.run(
        [npx, "--yes", "supabase@3.8.0", "status", "-o", "json"], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8"
    )
    if saida.returncode:
        raise SystemExit("Supabase local parado. Rode antes: npx supabase start")
    estado = json.loads(saida.stdout[saida.stdout.index("{") : saida.stdout.rindex("}") + 1])
    valores = {
        "API_LOCAL_URL": "http://127.0.0.1:8000",
        "SUPABASE_URL": estado["API_URL"],
        "SUPABASE_PUBLISHABLE_KEY": estado.get("PUBLISHABLE_KEY") or estado["ANON_KEY"],
        "SUPABASE_SECRET_KEY": estado.get("SECRET_KEY") or estado["SERVICE_ROLE_KEY"],
        "DATABASE_URL": estado["DB_URL"],
        "CHAVE_CIFRA_PESQUISAS": base64.urlsafe_b64encode(secrets.token_bytes(32)).decode(),
        # Fase 5: chave mestra da pseudonimização (HMAC); cada pesquisa deriva a sua.
        "CHAVE_PSEUDONIMIZACAO": secrets.token_urlsafe(32),
    }
    if ARQUIVO.exists():
        atuais = dict(linha.split("=", 1) for linha in ARQUIVO.read_text(encoding="utf-8").splitlines() if "=" in linha)
        if atuais.get("SUPABASE_URL") not in (None, "", valores["SUPABASE_URL"]):
            raise SystemExit(".env.local aponta para outro projeto; não foi alterado.")
        valores = (
            atuais
            | valores
            # As chaves locais já gravadas são mantidas: trocá-las tornaria ilegíveis os dados de teste.
            | {c: atuais.get(c) or valores[c] for c in ("CHAVE_CIFRA_PESQUISAS", "CHAVE_PSEUDONIMIZACAO")}
        )
    ARQUIVO.write_text("".join(f"{k}={v}\n" for k, v in valores.items()), encoding="utf-8")
    print(".env.local gravado.")
    subprocess.run(
        [sys.executable, str(RAIZ / "scripts/carregar_municipios.py")],
        check=True,
        env=os.environ | {"DATABASE_URL": valores["DATABASE_URL"]},
    )


if __name__ == "__main__":
    principal()
