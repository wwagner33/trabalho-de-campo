-- Fase 2 — construtor de formulários (plano, seções 6.2 e 9.3).
-- Cada pesquisa tem um rascunho editável e versões publicadas imutáveis (seção 6.2.6).

-- Rascunho: um por pesquisa. A revisão impede que duas pessoas sobrescrevam o trabalho uma da outra.
create table public.formulario (
  pesquisa_id uuid primary key references public.pesquisa (id) on delete cascade,
  rascunho jsonb not null check (jsonb_typeof(rascunho) = 'object'),
  revisao integer not null default 1 check (revisao >= 1),
  atualizado_por uuid not null references public.usuario (id),
  atualizado_em timestamptz not null default now()
);

-- Versões publicadas: 1, 2, 3... Os envios da coleta (Fase 3) ficarão ligados a uma delas.
create table public.formulario_versao (
  pesquisa_id uuid not null references public.pesquisa (id) on delete cascade,
  versao integer not null check (versao >= 1),
  definicao jsonb not null check (jsonb_typeof(definicao) = 'object'),
  publicada_por uuid not null references public.usuario (id),
  publicada_em timestamptz not null default now(),
  primary key (pesquisa_id, versao)
);

-- Versão publicada não muda. Só desaparece junto com a sua pesquisa (exclusão de rascunho, em cascata):
-- quando a cascata chega aqui, a linha da pesquisa já não existe.
create function public.formulario_versao_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.pesquisa where id = old.pesquisa_id) then
      return old;
    end if;
  end if;
  raise exception 'Versão publicada do formulário não pode ser alterada.';
end;
$$;
create trigger formulario_versao_imutavel before update or delete on public.formulario_versao
  for each row execute function public.formulario_versao_imutavel();
create trigger formulario_versao_sem_truncate before truncate on public.formulario_versao
  for each statement execute function public.formulario_versao_imutavel();
revoke execute on function public.formulario_versao_imutavel() from public, anon, authenticated;

-- ---------------------------------------------------------------- proteção
do $$
declare t text;
begin
  foreach t in array array['formulario', 'formulario_versao']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

update public.configuracao set valor = '"fase-2"'::jsonb, atualizado_em = now() where chave = 'versao_esquema';
