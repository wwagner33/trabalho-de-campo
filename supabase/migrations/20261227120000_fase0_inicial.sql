-- Fase 0 — base do banco da Plataforma Trabalho de Campo.
-- Princípio (plano, seção 5.1): toda leitura e escrita passa pela API Python.
-- Por isso, os papéis públicos do Supabase (anon e authenticated) não recebem acesso às tabelas do esquema public.

-- Extensão geográfica, usada a partir da Fase 1 (municípios) e da Fase 4 (ponto em polígono).
create extension if not exists postgis with schema extensions;

-- Tabelas, sequências e funções criadas daqui em diante também ficam fechadas aos papéis públicos.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

-- Parâmetros do sistema (ex.: modo de aceite do perfil de pesquisador, item a.vi da especificação).
create table public.configuracao (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now()
);

comment on table public.configuracao is 'Parâmetros do sistema. Acesso apenas pela API Python.';

-- Segurança em nível de linha ligada e sem políticas: a chave pública do Supabase não lê nem grava nada.
alter table public.configuracao enable row level security;
revoke all on table public.configuracao from anon, authenticated;

insert into public.configuracao (chave, valor) values
  ('aceite_pesquisador', '"manual"'::jsonb),
  ('versao_esquema', '"fase-0"'::jsonb);
