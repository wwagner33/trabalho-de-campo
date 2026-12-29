"""Cria o primeiro administrador (decisão D18) e mostra o link de primeiro acesso, válido por 72 horas.

Uso: python scripts/criar_admin.py --nome "Nome" --email pessoa@exemplo.br --site http://localhost:3000
Requer SUPABASE_URL, SUPABASE_SECRET_KEY e DATABASE_URL no ambiente ou em .env.local.
Recusa-se a rodar se já houver administrador: os demais são promovidos na própria interface.
"""

import argparse
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "backend"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(RAIZ / ".env.local")

from app import convites  # noqa: E402
from app.banco import linha, motor  # noqa: E402


def principal() -> None:
    argumentos = argparse.ArgumentParser()
    for nome in ("nome", "email", "site"):
        argumentos.add_argument(f"--{nome}", required=True)
    a = argumentos.parse_args()
    with motor().begin() as banco:
        if linha(banco, "select 1 from usuario where perfil = 'administrador'"):
            raise SystemExit("Já existe um administrador.")
        _, codigo = convites.convidar(banco, a.nome, a.email.lower(), None, perfil="administrador")
    print(f"{a.site.rstrip('/')}/acesso#{codigo}")


if __name__ == "__main__":
    principal()
