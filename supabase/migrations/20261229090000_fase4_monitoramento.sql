-- Fase 4 — monitoramento: relógio do aparelho e pendências informadas pelo aparelho (plano, seção 6.4).
-- Como nas fases anteriores, só a API Python acessa estas tabelas: RLS ligada, sem políticas, nenhum privilégio público.

-- Diferença, em segundos, entre a hora do servidor e a do aparelho no momento do envio (positiva: aparelho atrasado).
-- Nula quando o envio veio de uma cópia de segurança ou de um aparelho que ainda não a informa.
alter table public.submissao
  add column desvio_relogio_s integer;

-- O que cada aparelho disse ter guardado sem envio, por pesquisa, na última conversa com o servidor.
create table public.dispositivo_pendencia (
  dispositivo_id uuid not null references public.dispositivo (id),
  pesquisa_id uuid not null references public.pesquisa (id) on delete cascade,
  formularios integer not null check (formularios between 0 and 100000),
  relatorios integer not null check (relatorios between 0 and 100000),
  informado_em timestamptz not null default now(),
  primary key (dispositivo_id, pesquisa_id)
);
create index dispositivo_pendencia_pesquisa on public.dispositivo_pendencia (pesquisa_id);

alter table public.dispositivo_pendencia enable row level security;
revoke all on table public.dispositivo_pendencia from anon, authenticated;

-- Painel por coletor e evolução diária.
create index submissao_pesquisa_coletor on public.submissao (pesquisa_id, coletor_id);
