"""Ponto de entrada do serviço Python. A Vercel o carrega como `main:app` (vercel.json)."""

from app.principal import criar_app

app = criar_app()
