# Supabase (banco, autenticação e arquivos)

- `config.jsonc`: configuração do Supabase **local** (CLI + Docker), usado no desenvolvimento. O cadastro público está desligado (`enable_signup: false`), como no plano (decisão D4).
- `dados/`: municípios do Ceará (IBGE), gerados por `scripts/baixar_municipios.py` e carregados por `scripts/carregar_municipios.py`.
- `migrations/`: esquema do banco em SQL versionado. Cada migração é aplicada primeiro no ambiente local e só depois no projeto de demonstração, com confirmação do coordenador.

Projeto remoto de demonstração: **trabalho-de-campo** (região `sa-east-1`, São Paulo).

```bash
npx supabase start          # sobe o Supabase local (requer Docker)
npx supabase db reset       # recria o banco local e aplica as migrações
python scripts/preparar_local.py  # depois do start ou do reset: .env.local e municípios
npx supabase stop           # desliga
```
