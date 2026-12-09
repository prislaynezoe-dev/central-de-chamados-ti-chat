-- =====================================================================
-- Central de Ajuda T.I. — estrutura do banco (Supabase / PostgreSQL)
-- =====================================================================

-- ---------- Tipos ----------
create type perfil_usuario as enum ('colaborador', 'atendente', 'admin');
create type urgencia_chamado as enum ('consigo', 'atrapalha', 'parado');
create type prioridade_chamado as enum ('baixa', 'media', 'alta');
create type status_chamado as enum ('aberto', 'em_atendimento', 'aguardando', 'resolvido');

-- ---------- Cadastros ----------
create table setores (
  id   smallserial primary key,
  nome text not null unique
);

create table categorias (
  id        smallserial primary key,
  nome      text not null unique,
  icone     text not null default 'circle-help',   -- nome do ícone Lucide
  descricao text not null default '',
  sla_horas int  not null default 24,              -- prazo de resolução para prioridade média
  ordem     smallint not null default 0,
  ativa     boolean not null default true
);

create table profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nome        text not null,
  email       text not null,
  setor_id    smallint references setores (id),
  perfil      perfil_usuario not null default 'colaborador',
  ramal       text,
  equipamento text,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

-- ---------- Chamados ----------
create table protocolo_seq (
  ano    int primary key,
  ultimo int not null
);

create table chamados (
  id                   bigserial primary key,
  protocolo            text not null unique,
  solicitante_id       uuid not null references profiles (id),
  categoria_id         smallint not null references categorias (id),
  descricao            text not null check (char_length(descricao) between 3 and 4000),
  urgencia             urgencia_chamado not null default 'atrapalha',
  prioridade           prioridade_chamado not null default 'media',
  status               status_chamado not null default 'aberto',
  responsavel_id       uuid references profiles (id),
  prazo_em             timestamptz,
  anexo_path           text,
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now(),
  primeira_resposta_em timestamptz,
  aguardando_desde     timestamptz,
  aviso_encerramento   boolean not null default false,
  resolvido_em         timestamptz,
  avaliacao            smallint check (avaliacao between 1 and 3),
  avaliacao_comentario text
);
create index on chamados (solicitante_id);
create index on chamados (status);
create index on chamados (responsavel_id);

create table comentarios (
  id         bigserial primary key,
  chamado_id bigint not null references chamados (id) on delete cascade,
  autor_id   uuid references profiles (id),             -- null = mensagem automática do sistema
  texto      text not null check (char_length(texto) between 1 and 4000),
  interno    boolean not null default false,             -- nota interna: só a T.I. vê
  anexo_path text,
  criado_em  timestamptz not null default now()
);
create index on comentarios (chamado_id);

-- Histórico de mudanças (alimenta a linha do tempo e as notificações por e-mail)
create table chamado_eventos (
  id         bigserial primary key,
  chamado_id bigint not null references chamados (id) on delete cascade,
  tipo       text not null,          -- criado | status | responsavel | prioridade | avaliado
  de         text,
  para       text,
  autor_id   uuid references profiles (id),
  criado_em  timestamptz not null default now()
);
create index on chamado_eventos (chamado_id);

-- ---------- Base de conhecimento (sugestões de autoatendimento) ----------
create table artigos (
  id             serial primary key,
  titulo         text not null,
  resumo         text not null,
  conteudo       text not null,          -- passo a passo, um passo por linha
  categoria_id   smallint references categorias (id),
  palavras_chave text not null default '',
  publicado      boolean not null default true,
  atualizado_em  timestamptz not null default now()
);

-- =====================================================================
-- Funções auxiliares
-- =====================================================================
create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and perfil in ('atendente', 'admin') and ativo);
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and perfil = 'admin' and ativo);
$$;

-- Cria o perfil automaticamente no primeiro login (Microsoft ou e-mail)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, nome, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Antes de inserir chamado: protocolo, prioridade, prazo
create or replace function chamado_antes_inserir() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ano int := extract(year from now() at time zone 'America/Sao_Paulo');
  v_num int;
  v_sla int;
begin
  insert into protocolo_seq (ano, ultimo) values (v_ano, 1)
  on conflict (ano) do update set ultimo = protocolo_seq.ultimo + 1
  returning ultimo into v_num;

  new.protocolo := v_ano || '-' || lpad(v_num::text, 4, '0');

  -- Regra: "Estou parado" sobe automaticamente para prioridade alta
  new.prioridade := case new.urgencia
    when 'parado' then 'alta'
    when 'atrapalha' then 'media'
    else 'baixa' end;

  select sla_horas into v_sla from categorias where id = new.categoria_id;
  v_sla := coalesce(v_sla, 24);
  new.prazo_em := new.criado_em + make_interval(hours => case new.prioridade
    when 'alta' then greatest(1, v_sla / 4)
    when 'media' then v_sla
    else v_sla * 2 end);

  new.status := 'aberto';
  new.atualizado_em := now();
  -- Só a T.I. escolhe o responsável
  if auth.uid() is not null and not is_staff() then
    new.responsavel_id := null;
  end if;
  return new;
end $$;

create trigger chamado_antes_inserir
  before insert on chamados
  for each row execute function chamado_antes_inserir();

create or replace function chamado_depois_inserir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into chamado_eventos (chamado_id, tipo, para, autor_id)
  values (new.id, 'criado', 'aberto', new.solicitante_id);
  return new;
end $$;

create trigger chamado_depois_inserir
  after insert on chamados
  for each row execute function chamado_depois_inserir();

-- Ao atualizar: datas automáticas + histórico
create or replace function chamado_ao_atualizar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now();

  if new.status is distinct from old.status then
    if new.status = 'aguardando' then
      new.aguardando_desde := now();
      new.aviso_encerramento := false;
    else
      new.aguardando_desde := null;
    end if;
    if new.status = 'resolvido' then
      new.resolvido_em := now();
    elsif old.status = 'resolvido' then
      new.resolvido_em := null;
      new.avaliacao := null;
      new.avaliacao_comentario := null;
    end if;
    if new.primeira_resposta_em is null and new.status <> 'aberto' then
      new.primeira_resposta_em := now();
    end if;
    insert into chamado_eventos (chamado_id, tipo, de, para, autor_id)
    values (new.id, 'status', old.status, new.status, auth.uid());
  end if;

  if new.responsavel_id is distinct from old.responsavel_id then
    insert into chamado_eventos (chamado_id, tipo, de, para, autor_id)
    values (new.id, 'responsavel', old.responsavel_id::text, new.responsavel_id::text, auth.uid());
  end if;

  if new.prioridade is distinct from old.prioridade then
    insert into chamado_eventos (chamado_id, tipo, de, para, autor_id)
    values (new.id, 'prioridade', old.prioridade, new.prioridade, auth.uid());
  end if;

  if new.avaliacao is distinct from old.avaliacao and new.avaliacao is not null then
    insert into chamado_eventos (chamado_id, tipo, para, autor_id)
    values (new.id, 'avaliado', new.avaliacao::text, auth.uid());
  end if;

  return new;
end $$;

create trigger chamado_ao_atualizar
  before update on chamados
  for each row execute function chamado_ao_atualizar();

-- Comentário: registra primeira resposta da T.I.; se o solicitante responde
-- enquanto "Aguardando você", o chamado volta para "Em atendimento".
create or replace function comentario_depois_inserir() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ch chamados%rowtype;
begin
  select * into v_ch from chamados where id = new.chamado_id;

  if new.autor_id is not null and new.autor_id <> v_ch.solicitante_id and not new.interno
     and v_ch.primeira_resposta_em is null then
    update chamados set primeira_resposta_em = now() where id = v_ch.id;
  end if;

  if new.autor_id = v_ch.solicitante_id and v_ch.status = 'aguardando' then
    update chamados set status = 'em_atendimento' where id = v_ch.id;
  else
    update chamados set atualizado_em = now() where id = v_ch.id;
  end if;
  return new;
end $$;

create trigger comentario_depois_inserir
  after insert on comentarios
  for each row execute function comentario_depois_inserir();

-- ---------- Ações do colaborador (via RPC, com checagem de dono) ----------
create or replace function avaliar_chamado(p_chamado bigint, p_nota smallint, p_comentario text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update chamados
     set avaliacao = p_nota, avaliacao_comentario = nullif(trim(p_comentario), '')
   where id = p_chamado and solicitante_id = auth.uid() and status = 'resolvido';
  if not found then
    raise exception 'Não foi possível registrar a avaliação deste chamado.';
  end if;
end $$;

create or replace function reabrir_chamado(p_chamado bigint, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update chamados set status = 'em_atendimento'
   where id = p_chamado and solicitante_id = auth.uid() and status = 'resolvido';
  if not found then
    raise exception 'Não foi possível reabrir este chamado.';
  end if;
  insert into comentarios (chamado_id, autor_id, texto)
  values (p_chamado, auth.uid(), 'Reaberto: ' || coalesce(nullif(trim(p_motivo), ''), 'o problema continua.'));
end $$;

-- ---------- Encerramento automático (rodar 1x por dia com pg_cron) ----------
create or replace function dias_uteis_desde(p_inicio timestamptz) returns int
language sql stable as $$
  select count(*)::int
    from generate_series((p_inicio at time zone 'America/Sao_Paulo')::date + 1,
                         (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') d
   where extract(isodow from d) < 6;
$$;

create or replace function encerrar_chamados_sem_resposta() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  -- Aviso prévio no 4º dia útil
  for r in select id from chamados
            where status = 'aguardando' and not aviso_encerramento
              and dias_uteis_desde(aguardando_desde) >= 4 loop
    insert into comentarios (chamado_id, autor_id, texto)
    values (r.id, null, 'Ainda precisamos da sua resposta. Se não tivermos retorno até amanhã, este chamado será encerrado automaticamente. Você pode reabri-lo quando quiser.');
    update chamados set aviso_encerramento = true where id = r.id;
  end loop;

  -- Encerramento no 5º dia útil
  for r in select id from chamados
            where status = 'aguardando' and dias_uteis_desde(aguardando_desde) >= 5 loop
    insert into comentarios (chamado_id, autor_id, texto)
    values (r.id, null, 'Encerrado automaticamente após 5 dias úteis sem resposta. Se o problema continuar, é só reabrir.');
    update chamados set status = 'resolvido' where id = r.id;
  end loop;
end $$;

-- =====================================================================
-- Segurança (RLS): colaborador só vê os próprios chamados; T.I. vê todos
-- =====================================================================
alter table setores enable row level security;
alter table categorias enable row level security;
alter table profiles enable row level security;
alter table chamados enable row level security;
alter table comentarios enable row level security;
alter table chamado_eventos enable row level security;
alter table artigos enable row level security;
alter table protocolo_seq enable row level security;

create policy "todos leem setores" on setores for select to authenticated using (true);
create policy "admin gerencia setores" on setores for all to authenticated using (is_admin()) with check (is_admin());

create policy "todos leem categorias" on categorias for select to authenticated using (true);
create policy "admin gerencia categorias" on categorias for all to authenticated using (is_admin()) with check (is_admin());

create policy "vê o próprio perfil, a equipe de T.I. e (se T.I.) todos" on profiles for select to authenticated
  using (id = auth.uid() or perfil in ('atendente', 'admin') or is_staff());
create policy "admin gerencia perfis" on profiles for update to authenticated using (is_admin()) with check (is_admin());

create policy "vê os próprios chamados ou todos se T.I." on chamados for select to authenticated
  using (solicitante_id = auth.uid() or is_staff());
create policy "abre chamado em nome próprio" on chamados for insert to authenticated
  with check (solicitante_id = auth.uid());
create policy "T.I. atualiza chamados" on chamados for update to authenticated
  using (is_staff()) with check (is_staff());

create policy "vê comentários dos próprios chamados (sem notas internas)" on comentarios for select to authenticated
  using (is_staff() or (not interno and exists (select 1 from chamados c where c.id = chamado_id and c.solicitante_id = auth.uid())));
create policy "comenta nos próprios chamados" on comentarios for insert to authenticated
  with check (
    autor_id = auth.uid() and (
      is_staff() or (not interno and exists (select 1 from chamados c where c.id = chamado_id and c.solicitante_id = auth.uid()))
    ));

create policy "vê histórico dos próprios chamados" on chamado_eventos for select to authenticated
  using (is_staff() or exists (select 1 from chamados c where c.id = chamado_id and c.solicitante_id = auth.uid()));

create policy "todos leem artigos publicados" on artigos for select to authenticated using (publicado or is_staff());
create policy "T.I. gerencia artigos" on artigos for all to authenticated using (is_staff()) with check (is_staff());

-- =====================================================================
-- Anexos (Storage): bucket privado, até 10 MB, só imagens e PDF
-- Caminho: <id do usuário>/<arquivo>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

create policy "envia anexos na própria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "vê os próprios anexos ou todos se T.I." on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and ((storage.foldername(name))[1] = auth.uid()::text or is_staff()));
