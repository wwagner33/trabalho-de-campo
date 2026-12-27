# ADR 0001 — Interface e API no mesmo projeto da Vercel (Vercel Services)

- **Situação:** aceita (Fase 0, 27/12/2026)
- **Contexto:** a plataforma usa Next.js (interface e coleta offline) e Python/FastAPI (regras, análise). O plano prefere um repositório e um endereço (seção 8.5).
- **Decisão:** usar *Vercel Services*: `frontend/` (Next.js) e `backend/` (FastAPI, `main:app`) no mesmo projeto, com `/api/(.*)` encaminhado à API e o restante à interface (`vercel.json`). O prefixo `/api` é preservado, por isso as rotas Python ficam sob `/api/v1`.
- **Evidências:** a documentação da Vercel declara o recurso em beta em todos os planos. Localmente, `vercel dev --local` detectou os serviços `frontend [Next.js]` e `api [FastAPI]` e respondeu `/`, `/coleta` e `/api/v1/saude` pelo mesmo endereço.
- **Consequências:** sem CORS; publicação e reversão conjuntas. Por ser beta, a alternativa (risco R2) continua documentada: dois projetos Vercel, com CORS restrito ao domínio da interface.
- **Confirmado na publicação (27/12/2026):** funciona no plano Hobby; a API responde em `gru1` (São Paulo) pelo mesmo endereço da interface, <https://trabalho-de-campo-ten.vercel.app>.
