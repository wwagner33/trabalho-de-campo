-- Fase 1 — usuários, convites, pesquisas, municípios, metas e auditoria.
-- Como na Fase 0, só a API Python acessa estas tabelas: RLS ligada, sem políticas, e nenhum privilégio aos papéis públicos.

-- ---------------------------------------------------------------- usuários
create table public.usuario (
  id uuid primary key references auth.users (id) on delete restrict,
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  email text not null check (email = lower(email)),
  perfil text not null default 'campo' check (perfil in ('administrador', 'pesquisador', 'campo')),
  situacao text not null default 'convidado' check (situacao in ('convidado', 'ativo', 'desativado')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index usuario_email_unico on public.usuario (email);
comment on table public.usuario is 'Pessoas da plataforma. O identificador é o mesmo do Supabase Auth.';

create table public.solicitacao_perfil (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.usuario (id),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'aprovada', 'negada', 'automatica')),
  criada_em timestamptz not null default now(),
  decidida_por uuid references public.usuario (id),
  decidida_em timestamptz
);
create unique index solicitacao_pendente_unica on public.solicitacao_perfil (usuario_id) where situacao = 'pendente';
create index solicitacao_decidida_por on public.solicitacao_perfil (decidida_por);

-- ------------------------------------------------------------- municípios
create table public.municipio (
  codigo integer primary key check (codigo between 2300000 and 2399999),
  nome text not null,
  geom extensions.geometry (MultiPolygon, 4326) not null,
  malha_obtida_em date not null
);
create index municipio_geom on public.municipio using gist (geom);
comment on table public.municipio is
  'Municípios do Ceará (IBGE). Malha simplificada para visualização; carga por scripts/carregar_municipios.py.';

-- --------------------------------------------------------------- pesquisas
create table public.pesquisa (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 3 and 160),
  descricao text not null default '' check (char_length(descricao) <= 4000),
  inicio date not null,
  fim date not null,
  situacao text not null default 'rascunho' check (situacao in ('rascunho', 'em_coleta', 'encerrada', 'arquivada')),
  criado_por uuid not null references public.usuario (id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim >= inicio)
);
create index pesquisa_criado_por on public.pesquisa (criado_por);

-- Par de chaves da pesquisa (D24). A privada só existe cifrada (AES-256-GCM) com um segredo da aplicação.
create table public.pesquisa_chave (
  pesquisa_id uuid primary key references public.pesquisa (id) on delete cascade,
  publica_pem text not null,
  privada_cifrada bytea not null,
  criada_em timestamptz not null default now()
);

create table public.pesquisa_membro (
  pesquisa_id uuid not null references public.pesquisa (id) on delete cascade,
  usuario_id uuid not null references public.usuario (id),
  papel text not null check (papel in ('coordenador', 'pesquisador', 'campo')),
  incluido_em timestamptz not null default now(),
  primary key (pesquisa_id, usuario_id)
);
create index pesquisa_membro_usuario on public.pesquisa_membro (usuario_id);

create table public.pesquisa_municipio (
  pesquisa_id uuid not null references public.pesquisa (id) on delete cascade,
  municipio_codigo integer not null references public.municipio (codigo),
  meta integer not null check (meta between 1 and 100000),
  primary key (pesquisa_id, municipio_codigo)
);
create index pesquisa_municipio_codigo on public.pesquisa_municipio (municipio_codigo);

-- -------------------------------------- links de uso único (convite e senha)
create table public.link_acesso (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.usuario (id),
  tipo text not null check (tipo in ('convite', 'redefinicao')),
  resumo bytea not null unique, -- SHA-256 do código; o código em si nunca é guardado
  criado_por uuid references public.usuario (id),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  usado_em timestamptz,
  cancelado_em timestamptz
);
create index link_acesso_usuario on public.link_acesso (usuario_id);
create index link_acesso_criado_por on public.link_acesso (criado_por);

-- --------------------------------------------------------------- auditoria
create table public.auditoria (
  id bigint generated always as identity primary key,
  ator_id uuid references public.usuario (id),
  acao text not null,
  entidade text not null,
  entidade_id text,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index auditoria_ator on public.auditoria (ator_id);
create index auditoria_entidade on public.auditoria (entidade, entidade_id);

create function public.auditoria_somente_insercao() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'A auditoria aceita somente inserções.';
end;
$$;
create trigger auditoria_imutavel before update or delete on public.auditoria
  for each row execute function public.auditoria_somente_insercao();
create trigger auditoria_sem_truncate before truncate on public.auditoria
  for each statement execute function public.auditoria_somente_insercao();
revoke execute on function public.auditoria_somente_insercao() from public, anon, authenticated;

-- ---------------------------------------------------------------- proteção
do $$
declare t text;
begin
  foreach t in array array['usuario', 'solicitacao_perfil', 'municipio', 'pesquisa', 'pesquisa_chave',
                           'pesquisa_membro', 'pesquisa_municipio', 'link_acesso', 'auditoria']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

update public.configuracao set valor = '"fase-1"'::jsonb, atualizado_em = now() where chave = 'versao_esquema';
