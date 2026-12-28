# Plataforma Trabalho de Campo

Plataforma de coleta, monitoramento e análise básica de dados de pesquisas de campo, com coleta em celular ou tablet **inclusive sem internet**. Protótipo do **Projeto Cientista Chefe Terra** (IDACE · UFC · FUNCAP), voltado ao Ceará e seus 184 municípios.

> **Situação: Fase 0 publicada em <https://trabalho-de-campo-ten.vercel.app>; Fases 1 (acesso e gestão), 2 (construtor de formulários), 3 (coleta sem internet e sincronização), 4 (monitoramento), 5 (análise e exportação) e 6 (endurecimento, pesquisa demonstrativa e kit do piloto) concluídas no ambiente local, a publicar.** Use apenas dados fictícios. O plano completo está em [`docs/plano-desenvolvimento.md`](docs/plano-desenvolvimento.md); relatórios: [`Fase 0`](docs/fase-0.md), [`Fase 1`](docs/fase-1.md), [`Fase 2`](docs/fase-2.md), [`Fase 3`](docs/fase-3.md), [`Fase 4`](docs/fase-4.md), [`Fase 5`](docs/fase-5.md) e [`Fase 6`](docs/fase-6.md). Manuais em [`docs/manuais/`](docs/manuais/README.md); kit do piloto em [`docs/piloto/`](docs/piloto/README.md).

## Como está organizado

| Pasta | Conteúdo |
|---|---|
| `frontend/` | Interface em Next.js. A rota `/coleta` é o aplicativo de coleta, instalável e capaz de funcionar sem internet (PWA), com os dados cifrados no aparelho; `/coleta/teste` guarda a prova da Fase 0. |
| `backend/` | Serviço em Python (FastAPI): regras, sincronização, análise e exportação. Rotas sob `/api/v1`. |
| `compartilhado/` | Regras e casos de teste comuns ao TypeScript e ao Python: condições, validação do formulário e limites. |
| `supabase/` | Configuração do Supabase local e migrações do banco (SQL versionado). |
| `scripts/` | Utilitários: municípios do IBGE, ambiente local, primeiro administrador, ícones, medição da partida a frio, pesquisa demonstrativa e cópia e restauração do banco. |
| `docs/` | Plano, relatórios de fase, decisões de arquitetura (`adr/`), segurança (com a revisão ASVS), operação (cópia do banco), manuais, kit do piloto e roteiros de teste. |
| `vercel.json` | Publica interface e API no mesmo endereço (Vercel Services). |

## Desenvolvimento local

Requisitos: Node.js 22, Python 3.12 e, para o banco local, Docker.

```bash
make instalar   # dependências do frontend e do backend (.venv)
make banco      # Supabase local (Docker), .env.local e os 184 municípios
make api        # terminal 1: FastAPI em http://127.0.0.1:8000
make web        # terminal 2: Next.js em http://localhost:3000 (encaminha /api ao FastAPI)
make testar     # lint, tipos e testes unitários
make e2e        # testes de ponta a ponta (celular Android emulado, inclusive sem internet, a web, o monitoramento, a análise e o desempenho)
```

Alternativa que reproduz a Vercel (dois serviços no mesmo endereço): `npx vercel dev --local`.

Primeiro administrador: `python scripts/criar_admin.py --nome "Nome" --email pessoa@exemplo.br --site http://localhost:3000` mostra o link para criar a senha.

No Windows, sem `make`, use os comandos do `Makefile` com `.venv\Scripts\python.exe`. Nos testes de ponta a ponta, defina `PYTHON` com esse caminho e, se quiser usar o Chrome instalado, `CHROME_PATH`. Se o Vitest falhar com "reading 'config'", abra a pasta com a letra do disco em maiúscula (`C:`).

> O service worker (uso sem internet) só é ativado no build de produção (`npm run build && npm start`), não no modo de desenvolvimento.

## Publicação na Vercel

1. Na Vercel, **Add New → Project** e importe este repositório do GitHub.
2. Mantenha a raiz do projeto na pasta principal do repositório: o `vercel.json` declara os serviços `frontend` e `api`.
3. Publique. Cada envio ao ramo `main` gera uma nova publicação; cada *pull request* gera uma prévia.

As variáveis de ambiente estão listadas em `.env.example` e devem ser cadastradas **somente** no painel da Vercel.

## Licença

[GPL-3.0-or-later](LICENSE).
