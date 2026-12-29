# Atalhos de desenvolvimento local (Linux/macOS). Requer Node.js 22 e Python 3.12.
.PHONY: instalar banco api web testar e2e construir medir

instalar:
	cd frontend && npm ci
	python3 -m venv .venv && . .venv/bin/activate && pip install -r backend/requirements-dev.txt

# Sobe o Supabase local (Docker), grava .env.local e carrega os municípios.
banco:
	npx --yes supabase@3.8.0 start
	. .venv/bin/activate && python scripts/preparar_local.py

api:
	. .venv/bin/activate && cd backend && uvicorn main:app --reload --port 8000 --env-file ../.env.local

web:
	cd frontend && API_LOCAL_URL=http://127.0.0.1:8000 npm run dev

testar:
	. .venv/bin/activate && cd backend && ruff check . && pytest -q
	cd frontend && npm run lint && npm run typecheck && npm test

construir:
	cd frontend && API_LOCAL_URL=http://127.0.0.1:8000 npm run build

e2e: construir
	. .venv/bin/activate && cd frontend && npx playwright test

medir:
	@test -n "$(URL)" || (echo "Uso: make medir URL=https://seu-endereco.vercel.app" && exit 1)
	python3 scripts/medir_partida_fria.py $(URL)
