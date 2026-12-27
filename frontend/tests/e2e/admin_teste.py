"""Cria um administrador fictício no Supabase LOCAL e imprime o código do link de acesso. Usado por gestao.spec.ts."""

import os
import secrets
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RAIZ / "backend"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(RAIZ / ".env.local")
if not any(h in os.environ["DATABASE_URL"] for h in ("127.0.0.1", "localhost")):
    raise SystemExit("Só no banco local.")

from app import convites  # noqa: E402
from app.banco import motor  # noqa: E402

with motor().begin() as banco:
    email = f"admin-{secrets.token_hex(5)}@exemplo.br"
    print(convites.convidar(banco, "Administradora Fictícia", email, None, perfil="administrador")[1])
