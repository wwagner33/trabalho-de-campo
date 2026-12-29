-- Fase 3 — coleta sem internet: aparelhos, envios com revisões, mídias, relatórios de campo e cópias de segurança.
-- Como nas fases anteriores, só a API Python acessa estas tabelas: RLS ligada, sem políticas, nenhum privilégio público.

-- ------------------------------------------------------- ajustes da coleta
alter table public.pesquisa
  add column limite_pendentes integer not null default 100 check (limite_pendentes between 1 and 1000),
  add column lembrete_copia_formularios integer not null default 20 check (lembrete_copia_formularios between 1 and 1000),
  add column lembrete_copia_horas integer not null default 24 check (lembrete_copia_horas between 1 and 720),
  add column cota_video_mb integer not null default 200 check (cota_video_mb between 0 and 1000);

-- --------------------------------------------------------------- aparelhos
create table public.dispositivo (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuario (id),
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  plataforma text not null check (plataforma in ('android', 'ios', 'outro')),
  segredo_resumo bytea not null, -- SHA-256 do segredo guardado no aparelho; o segredo em si nunca é guardado
  sessao_id uuid,                -- última sessão do Supabase Auth vista neste aparelho (encerrada na revogação)
  habilitado_em timestamptz not null default now(),
  ultimo_contato timestamptz,
  ultima_sincronizacao timestamptz,
  revogado_em timestamptz,
  revogado_por uuid references public.usuario (id),
  apagar_dados boolean not null default false
);
create index dispositivo_usuario on public.dispositivo (usuario_id);
create index dispositivo_revogado_por on public.dispositivo (revogado_por);
-- Conferido a cada requisição: a sessão de um aparelho revogado deixa de valer (app/sessao.py).
create index dispositivo_sessao_revogada on public.dispositivo (sessao_id) where revogado_em is not null;

-- ----------------------------------------------------------------- envios
-- O identificador nasce no aparelho: reenviar o mesmo formulário não cria outro.
create table public.submissao (
  id uuid primary key,
  pesquisa_id uuid not null references public.pesquisa (id) on delete restrict,
  versao integer not null,
  coletor_id uuid not null references public.usuario (id),
  dispositivo_id uuid references public.dispositivo (id),
  ponto extensions.geometry (Point, 4326),
  precisao_m real check (precisao_m >= 0),
  gps_em timestamptz,
  municipio_detectado integer references public.municipio (codigo),
  iniciada_em timestamptz not null,
  finalizada_em timestamptz not null,
  recebida_em timestamptz not null default now(),
  origem text not null default 'sincronizacao' check (origem in ('sincronizacao', 'copia')),
  -- Cópia da revisão mais recente, para consultas simples (a verdade está em submissao_revisao).
  revisao_atual integer not null default 1,
  municipio_codigo integer not null references public.municipio (codigo),
  localidade text not null default '',
  foreign key (pesquisa_id, versao) references public.formulario_versao (pesquisa_id, versao),
  check (finalizada_em >= iniciada_em),
  check ((ponto is null) = (precisao_m is null))
);
create index submissao_pesquisa on public.submissao (pesquisa_id, finalizada_em);
create index submissao_coletor on public.submissao (coletor_id);
create index submissao_dispositivo on public.submissao (dispositivo_id);
create index submissao_municipio on public.submissao (municipio_codigo);
create index submissao_municipio_detectado on public.submissao (municipio_detectado);

-- Cada revisão é uma fotografia completa do formulário. Somente inserção (plano, seção 5.5).
create table public.submissao_revisao (
  id uuid primary key, -- gerado onde a revisão nasceu (aparelho ou web): reenviar não duplica
  submissao_id uuid not null references public.submissao (id) on delete restrict,
  numero integer not null check (numero >= 1),
  base_id uuid references public.submissao_revisao (id), -- revisão que a pessoa tinha diante de si ao retificar
  respostas jsonb not null,
  comentario text not null default '' check (char_length(comentario) <= 4000),
  municipio_codigo integer not null references public.municipio (codigo),
  localidade text not null default '' check (char_length(localidade) <= 200),
  motivo text check (motivo is null or char_length(btrim(motivo)) between 3 and 1000),
  autor_id uuid not null references public.usuario (id),
  dispositivo_id uuid references public.dispositivo (id),
  criada_em timestamptz not null,
  recebida_em timestamptz not null default now(),
  unique (submissao_id, numero),
  check ((numero = 1) = (motivo is null))
);
create index submissao_revisao_base on public.submissao_revisao (base_id);
create index submissao_revisao_autor on public.submissao_revisao (autor_id);
create index submissao_revisao_dispositivo on public.submissao_revisao (dispositivo_id);
create index submissao_revisao_municipio on public.submissao_revisao (municipio_codigo);

-- ------------------------------------------------------- relatórios de campo
create table public.relatorio_campo (
  id uuid primary key, -- gerado no aparelho
  pesquisa_id uuid not null references public.pesquisa (id) on delete restrict,
  autor_id uuid not null references public.usuario (id),
  dispositivo_id uuid references public.dispositivo (id),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  texto text not null default '' check (char_length(texto) <= 20000),
  escrito_em timestamptz not null,
  recebido_em timestamptz not null default now()
);
create index relatorio_campo_pesquisa on public.relatorio_campo (pesquisa_id);
create index relatorio_campo_autor on public.relatorio_campo (autor_id);
create index relatorio_campo_dispositivo on public.relatorio_campo (dispositivo_id);

-- ------------------------------------------------------------------ mídias
-- Fotos, áudios e vídeos dos formulários e o anexo dos relatórios. O arquivo vai do aparelho direto ao Storage.
create table public.midia (
  id uuid primary key, -- gerado no aparelho
  submissao_id uuid references public.submissao (id) on delete restrict,
  relatorio_id uuid references public.relatorio_campo (id) on delete restrict,
  variavel text,
  tipo text not null check (tipo in ('imagem', 'audio', 'video', 'documento')),
  nome text check (char_length(nome) <= 200),
  mime text not null,
  tamanho integer not null check (tamanho > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  caminho text not null unique,
  registrada_em timestamptz not null default now(),
  confirmada_em timestamptz,
  check ((submissao_id is null) <> (relatorio_id is null)),
  check ((tipo = 'documento') = (relatorio_id is not null)),
  check ((variavel is null) = (relatorio_id is not null))
);
create index midia_submissao on public.midia (submissao_id);
create index midia_relatorio on public.midia (relatorio_id);

-- ------------------------------------------------------ cópias de segurança
-- Arquivo cifrado com a chave pública da pesquisa (D20, D24), enviado pela web e aberto só pelo servidor.
create table public.copia_seguranca (
  id uuid primary key default gen_random_uuid(),
  pesquisa_id uuid not null references public.pesquisa (id) on delete restrict,
  enviada_por uuid not null references public.usuario (id),
  caminho text not null unique,
  criada_em timestamptz not null default now(),
  importada_em timestamptz,
  resumo jsonb
);
create index copia_seguranca_pesquisa on public.copia_seguranca (pesquisa_id);
create index copia_seguranca_enviada_por on public.copia_seguranca (enviada_por);

-- ---------------------------------------------------- revisões imutáveis
create function public.revisao_somente_insercao() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Revisão de formulário não pode ser alterada nem apagada.';
end;
$$;
create trigger submissao_revisao_imutavel before update or delete on public.submissao_revisao
  for each row execute function public.revisao_somente_insercao();
create trigger submissao_revisao_sem_truncate before truncate on public.submissao_revisao
  for each statement execute function public.revisao_somente_insercao();
revoke execute on function public.revisao_somente_insercao() from public, anon, authenticated;

-- ---------------------------------------------------------------- proteção
do $$
declare t text;
begin
  foreach t in array array['dispositivo', 'submissao', 'submissao_revisao', 'relatorio_campo', 'midia',
                           'copia_seguranca']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

update public.configuracao set valor = '"fase-3"'::jsonb, atualizado_em = now() where chave = 'versao_esquema';
