-- Aplicado por scripts/restaurar_copia.sh, na mesma transação, depois dos dados (ADR 0011, D60).
--
-- Num projeto novo do Supabase, os privilégios padrão do esquema public concedem tudo aos papéis anon e
-- authenticated; a cópia recria as tabelas e, com elas, essas concessões, porque os `revoke` das migrações não
-- fazem parte do que o `supabase db dump` exporta (verificado na restauração de teste de 28/12/2026). Este
-- arquivo repõe o isolamento das migrações: a chave pública do Supabase não alcança nenhuma tabela, sequência
-- ou função de public, e o acesso aos dados passa só pela API.

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- Conferência: qualquer sobra desfaz a restauração inteira (a transação é única).
do $$
declare
  sobra text;
begin
  select string_agg(c.relname, ', ') into sobra
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and ((c.relkind in ('r', 'v', 'm', 'p')
          and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
               or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete,truncate,references,trigger')))
      or (c.relkind = 'S'
          and (has_sequence_privilege('anon', c.oid, 'usage,select,update')
               or has_sequence_privilege('authenticated', c.oid, 'usage,select,update'))));
  if sobra is not null then
    raise exception 'anon ou authenticated ainda alcançam: %', sobra;
  end if;

  select string_agg(c.relname, ', ') into sobra
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if sobra is not null then
    raise exception 'tabelas de public sem segurança em nível de linha: %', sobra;
  end if;
end
$$;
