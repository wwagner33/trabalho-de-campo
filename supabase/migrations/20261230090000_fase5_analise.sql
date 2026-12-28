-- Fase 5 — análise e exportação: códigos de valores ausentes por pesquisa (plano, seção 6.2.3; D32).
-- Como nas fases anteriores, só a API Python acessa as tabelas: RLS ligada, sem políticas, nenhum privilégio público.
-- As exportações ficam na auditoria existente (somente inserção); nenhuma tabela nova.

-- "Não se aplica" (pergunta não exibida) e "Sem resposta" (pergunta opcional em branco), separados para as variáveis
-- numéricas e categóricas e para as de texto. A API confere os valores; o banco só garante a forma.
alter table public.pesquisa
  add column ausentes jsonb not null
    default '{"nsa_numero": -7, "sr_numero": -9, "nsa_texto": "NSA", "sr_texto": ""}'::jsonb
    check (
      jsonb_typeof(ausentes) = 'object'
      and jsonb_typeof(ausentes -> 'nsa_numero') = 'number'
      and jsonb_typeof(ausentes -> 'sr_numero') = 'number'
      and jsonb_typeof(ausentes -> 'nsa_texto') = 'string'
      and jsonb_typeof(ausentes -> 'sr_texto') = 'string'
    );
