# Plataforma Trabalho de Campo

Plataforma de coleta, monitoramento e análise básica de dados de pesquisas de campo, com coleta em celular ou tablet **inclusive sem internet**. Protótipo do **Projeto Cientista Chefe Terra** (IDACE · UFC · FUNCAP), voltado ao Ceará e seus 184 municípios.

> **Situação: Fase 0 (fundação e provas de conceito), publicada em <https://trabalho-de-campo-ten.vercel.app>.** Use apenas dados fictícios. O plano completo está em [`docs/plano-desenvolvimento.md`](docs/plano-desenvolvimento.md) e o relatório desta fase em [`docs/fase-0.md`](docs/fase-0.md).

## Como está organizado

| Pasta | Conteúdo |
|---|---|
| `frontend/` | Interface em Next.js. A rota `/coleta` é o aplicativo de coleta, instalável e capaz de funcionar sem internet (PWA). |
| `backend/` | Serviço em Python (FastAPI): regras, sincronização, análise e exportação. Rotas sob `/api/v1`. |
| `supabase/` | Configuração do Supabase local e migrações do banco (SQL versionado). |
| `scripts/` | Utilitários: geração dos ícones e medição da partida a frio na Vercel. |
| `docs/` | Plano, relatórios de fase, decisões de arquitetura (`adr/`), segurança e roteiros de teste. |
| `vercel.json` | Publica interface e API no mesmo endereço (Vercel Services). |

## Desenvolvimento local

Requisitos: Node.js 22, Python 3.12 e, para o banco local, Docker.

```bash
make instalar   # dependências do frontend e do backend (.venv)
make api        # terminal 1: FastAPI em http://127.0.0.1:8000
make web        # terminal 2: Next.js em http://localhost:3000 (encaminha /api ao FastAPI)
make testar     # lint, tipos e testes unitários
make e2e        # testes de ponta a ponta (celular Android emulado, inclusive sem internet)
```

Alternativa que reproduz a Vercel (dois serviços no mesmo endereço): `npx vercel dev --local`.

Banco local (a partir da Fase 1): `npx supabase start` e `npx supabase db reset`.

> O service worker (uso sem internet) só é ativado no build de produção (`npm run build && npm start`), não no modo de desenvolvimento.

## Publicação na Vercel

1. Na Vercel, **Add New → Project** e importe este repositório do GitHub.
2. Mantenha a raiz do projeto na pasta principal do repositório: o `vercel.json` declara os serviços `frontend` e `api`.
3. Publique. Cada envio ao ramo `main` gera uma nova publicação; cada *pull request* gera uma prévia.

Na Fase 0, nenhuma variável de ambiente é necessária. As variáveis das fases seguintes estão listadas em `.env.example` e devem ser cadastradas **somente** no painel da Vercel.

## Licença

[GPL-3.0-or-later](LICENSE).
