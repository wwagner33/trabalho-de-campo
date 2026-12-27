# ADR 0003 — Um único projeto Supabase remoto e banco fechado aos papéis públicos

- **Situação:** aceita (Fase 0, 27/12/2026), com premissa a confirmar (D10)
- **Contexto:** o plano gratuito permite dois projetos ativos; a conta já tem dois projetos pausados. A revisão de E1 chegou incompleta.
- **Decisão:** criar apenas o projeto `trabalho-de-campo` (`sa-east-1`, Postgres 17), usado pelas prévias e pela produção do protótipo; o desenvolvimento usa o Supabase local. Nenhum projeto existente foi apagado.
- **Banco:** PostGIS 3.3 habilitado; toda leitura e escrita pela API Python. Tabelas do esquema `public` com segurança em nível de linha ligada, sem políticas, e privilégios dos papéis `anon` e `authenticated` revogados, inclusive para tabelas futuras.
- **Evidências:** migração `fase0_inicial` aplicada; verificação por SQL: PostGIS funcional, `anon` e `authenticated` sem leitura, RLS ligada. O assessor de segurança do Supabase aponta apenas o aviso esperado (RLS sem políticas).
- **Consequências:** as migrações devem ser aplicadas ao projeto remoto antes da junção em `main`, com confirmação do coordenador. Projetos gratuitos pausam após 7 dias sem atividade: a tarefa de manutenção entra na Fase 6, e até lá basta usar ou reativar pelo painel.
