-- =====================================================================
-- Central de Comunicação Interna (chat) — estrutura, regras e tempo real
-- Rode DEPOIS de 20261209000001_schema.sql. Não altera nada da Central de T.I.
-- =====================================================================

-- Moderador do chat (ex.: RH, T.I.): marcação separada do perfil da Central de T.I.
alter table profiles add column if not exists pode_moderar boolean not null default false;

create type tipo_canal as enum ('setor', 'geral', 'grupo', 'direto');

create table canais (
  id                 bigserial primary key,
  nome               text not null,
  descricao          text not null default '',
  tipo               tipo_canal not null,
  privado            boolean not null default true,
  setor_id           smallint references setores (id),       -- canais de setor
  somente_leitura    boolean not null default false,          -- ex.: #avisos (só Diretoria e admin postam)
  arquivado          boolean not null default false,
  chave_direto       text unique,                             -- conversa direta: "idA:idB" em ordem
  ordem              smallint not null default 100,
  criado_por         uuid references profiles (id),
  criado_em          timestamptz not null default now(),
  ultima_mensagem_em timestamptz not null default now()
);
create unique index canais_setor_unico on canais (setor_id) where tipo = 'setor';

create table canal_membros (
  canal_id       bigint not null references canais (id) on delete cascade,
  usuario_id     uuid not null references profiles (id) on delete cascade,
  papel          text not null default 'membro' check (papel in ('membro', 'admin')),
  ultima_leitura timestamptz not null default now(),
  silenciado     boolean not null default false,
  entrou_em      timestamptz not null default now(),
  primary key (canal_id, usuario_id)
);
create index on canal_membros (usuario_id);

create table mensagens (
  id            bigserial primary key,
  canal_id      bigint not null references canais (id) on delete cascade,
  autor_id      uuid references profiles (id) on delete set null,
  texto         text not null default '' check (char_length(texto) <= 4000),
  anexo_path    text,
  anexo_nome    text,
  anexo_tipo    text,
  anexo_tamanho int check (anexo_tamanho <= 10485760),
  resposta_a    bigint references mensagens (id) on delete set null,   -- fase 2
  editada       boolean not null default false,                        -- fase 2
  removida      boolean not null default false,
  criada_em     timestamptz not null default now(),
  check (removida or char_length(trim(texto)) > 0 or anexo_path is not null)
);
-- índice principal: histórico por canal, do mais novo para o mais antigo (rolagem infinita)
create index mensagens_canal_id_desc on mensagens (canal_id, id desc);

create table reacoes (   -- fase 2
  mensagem_id bigint not null references mensagens (id) on delete cascade,
  usuario_id  uuid not null references profiles (id) on delete cascade,
  emoji       text not null check (char_length(emoji) <= 16),
  criada_em   timestamptz not null default now(),
  primary key (mensagem_id, usuario_id, emoji)
);

-- Registro de moderação (quem removeu, quando e o texto original)
create table moderacao_log (
  id             bigserial primary key,
  mensagem_id    bigint,
  canal_id       bigint,
  autor_id       uuid,
  moderador_id   uuid references profiles (id),
  motivo         text,
  texto_original text,
  criado_em      timestamptz not null default now()
);

-- Configuração do chat (uma linha só)
create table chat_config (
  id             smallint primary key default 1 check (id = 1),
  retencao_dias  int not null default 730 check (retencao_dias >= 30)   -- 2 anos
);
insert into chat_config default values;

-- =====================================================================
-- Funções auxiliares (security definer evita recursão nas regras de acesso)
-- =====================================================================
create or replace function sou_membro(p_canal bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from canal_membros where canal_id = p_canal and usuario_id = auth.uid());
$$;

create or replace function pode_postar(p_canal bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from canais c
     where c.id = p_canal and not c.arquivado
       and sou_membro(c.id)
       and (not c.somente_leitura
            or is_admin()
            or exists (select 1 from profiles p join setores s on s.id = p.setor_id
                        where p.id = auth.uid() and s.nome = 'Diretoria'))
  );
$$;

create or replace function pode_moderar() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and ativo and (pode_moderar or perfil = 'admin'));
$$;

-- Entrada automática: todo mundo nos canais gerais; cada um no canal do seu setor
create or replace function sincronizar_canais_padrao(p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_setor smallint; v_ativo boolean;
begin
  select setor_id, ativo into v_setor, v_ativo from profiles where id = p_usuario;
  if not coalesce(v_ativo, false) then
    delete from canal_membros m using canais c
     where m.canal_id = c.id and m.usuario_id = p_usuario and c.tipo in ('geral', 'setor');
    return;
  end if;
  insert into canal_membros (canal_id, usuario_id)
  select id, p_usuario from canais where tipo = 'geral' and not arquivado
  on conflict do nothing;
  -- sai de canais de outros setores (entrou automaticamente) e entra no seu
  delete from canal_membros m using canais c
   where m.canal_id = c.id and m.usuario_id = p_usuario and c.tipo = 'setor'
     and c.setor_id is distinct from v_setor and m.papel = 'membro';
  insert into canal_membros (canal_id, usuario_id)
  select id, p_usuario from canais where tipo = 'setor' and setor_id = v_setor and not arquivado
  on conflict do nothing;
end $$;

create or replace function perfil_sincronizar_canais() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.setor_id is distinct from old.setor_id or new.ativo is distinct from old.ativo then
    perform sincronizar_canais_padrao(new.id);
  end if;
  return new;
end $$;

create trigger perfil_sincronizar_canais
  after insert or update of setor_id, ativo on profiles
  for each row execute function perfil_sincronizar_canais();

-- Canal novo de setor/geral já recebe as pessoas certas
create or replace function canal_preencher_membros() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo = 'geral' then
    insert into canal_membros (canal_id, usuario_id) select new.id, id from profiles where ativo on conflict do nothing;
  elsif new.tipo = 'setor' then
    insert into canal_membros (canal_id, usuario_id) select new.id, id from profiles where ativo and setor_id = new.setor_id on conflict do nothing;
  end if;
  return new;
end $$;

create trigger canal_preencher_membros
  after insert on canais
  for each row execute function canal_preencher_membros();

-- Mensagem nova: limpa caracteres invisíveis perigosos e atualiza a conversa
create or replace function mensagem_antes_inserir() returns trigger
language plpgsql as $$
begin
  new.texto := trim(regexp_replace(new.texto, '[\u0000-\u0008\u000B\u000C\u000E-\u001F‪-‮⁦-⁩]', '', 'g'));
  new.criada_em := now();
  new.removida := false;
  new.editada := false;
  return new;
end $$;

create trigger mensagem_antes_inserir
  before insert on mensagens
  for each row execute function mensagem_antes_inserir();

create or replace function mensagem_depois_inserir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update canais set ultima_mensagem_em = new.criada_em where id = new.canal_id;
  -- quem envia já "leu" a conversa
  update canal_membros set ultima_leitura = new.criada_em where canal_id = new.canal_id and usuario_id = new.autor_id;
  return new;
end $$;

create trigger mensagem_depois_inserir
  after insert on mensagens
  for each row execute function mensagem_depois_inserir();

-- =====================================================================
-- Ações (RPC)
-- =====================================================================

-- Abre (ou cria) a conversa direta com outra pessoa
create or replace function abrir_conversa_direta(p_outro uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_chave text; v_id bigint;
begin
  if auth.uid() is null then raise exception 'Sua sessão expirou. Entre de novo, por favor.'; end if;
  if p_outro = auth.uid() then raise exception 'Escolha outra pessoa para conversar.'; end if;
  if not exists (select 1 from profiles where id = p_outro and ativo) then
    raise exception 'Essa pessoa não está mais ativa no sistema.';
  end if;
  v_chave := least(auth.uid()::text, p_outro::text) || ':' || greatest(auth.uid()::text, p_outro::text);
  select id into v_id from canais where chave_direto = v_chave;
  if v_id is null then
    insert into canais (nome, tipo, privado, chave_direto, criado_por)
    values ('Conversa direta', 'direto', true, v_chave, auth.uid())
    returning id into v_id;
    insert into canal_membros (canal_id, usuario_id) values (v_id, auth.uid()), (v_id, p_outro);
  end if;
  return v_id;
end $$;

-- Lista de conversas com contador de não lidas e prévia da última mensagem
create or replace function minhas_conversas()
returns table (
  id bigint, nome text, descricao text, tipo tipo_canal, somente_leitura boolean, pode_postar boolean,
  outro_usuario_id uuid, silenciado boolean, nao_lidas int, ultima_leitura timestamptz,
  ultima_texto text, ultima_autor_id uuid, ultima_anexo boolean, ultima_em timestamptz, ordem smallint
)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome, c.descricao, c.tipo, c.somente_leitura, pode_postar(c.id),
         (select m2.usuario_id from canal_membros m2 where m2.canal_id = c.id and m2.usuario_id <> auth.uid() and c.tipo = 'direto' limit 1),
         m.silenciado,
         (select count(*)::int from (select 1 from mensagens x
             where x.canal_id = c.id and x.criada_em > m.ultima_leitura and x.autor_id is distinct from auth.uid() and not x.removida
             limit 100) t),
         m.ultima_leitura,
         u.texto, u.autor_id, u.anexo_path is not null, u.criada_em, c.ordem
    from canal_membros m
    join canais c on c.id = m.canal_id and not c.arquivado
    left join lateral (
      select x.texto, x.autor_id, x.anexo_path, x.criada_em from mensagens x
       where x.canal_id = c.id and not x.removida order by x.id desc limit 1
    ) u on true
   where m.usuario_id = auth.uid()
     and (c.tipo <> 'direto' or u.criada_em is not null or c.criado_por = auth.uid());
$$;

create or replace function marcar_lido(p_canal bigint) returns void
language sql security definer set search_path = public as $$
  update canal_membros set ultima_leitura = now() where canal_id = p_canal and usuario_id = auth.uid();
$$;

create or replace function silenciar_conversa(p_canal bigint, p_silenciar boolean) returns void
language sql security definer set search_path = public as $$
  update canal_membros set silenciado = p_silenciar where canal_id = p_canal and usuario_id = auth.uid();
$$;

-- Remover mensagem: a própria pessoa, moderador ou administrador (com registro)
create or replace function remover_mensagem(p_mensagem bigint, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v mensagens%rowtype;
begin
  select * into v from mensagens where id = p_mensagem;
  if not found or not sou_membro(v.canal_id) then raise exception 'Mensagem não encontrada.'; end if;
  if v.autor_id is distinct from auth.uid() and not pode_moderar() then
    raise exception 'Você só pode remover as suas próprias mensagens.';
  end if;
  if v.autor_id is distinct from auth.uid() then
    insert into moderacao_log (mensagem_id, canal_id, autor_id, moderador_id, motivo, texto_original)
    values (v.id, v.canal_id, v.autor_id, auth.uid(), nullif(trim(p_motivo), ''), v.texto);
  end if;
  update mensagens set removida = true, texto = '', anexo_path = null, anexo_nome = null where id = v.id;
  -- o arquivo anexo deixa de ser acessível (as regras do Storage exigem mensagem ativa)
end $$;

-- Retenção: apaga mensagens mais antigas que o configurado (rodar 1x por dia com pg_cron)
create or replace function aplicar_retencao_chat() returns int
language plpgsql security definer set search_path = public as $$
declare v_dias int; v_qtd int;
begin
  select retencao_dias into v_dias from chat_config where id = 1;
  delete from mensagens where criada_em < now() - make_interval(days => v_dias);
  get diagnostics v_qtd = row_count;
  return v_qtd;
end $$;

-- =====================================================================
-- Regras de acesso (RLS): só membros veem a conversa; diretas são privadas
-- =====================================================================
alter table canais enable row level security;
alter table canal_membros enable row level security;
alter table mensagens enable row level security;
alter table reacoes enable row level security;
alter table moderacao_log enable row level security;
alter table chat_config enable row level security;

create policy "vê canais de que participa" on canais for select to authenticated
  using (sou_membro(id) or (is_admin() and tipo <> 'direto'));
create policy "admin gerencia canais" on canais for all to authenticated
  using (is_admin() and tipo <> 'direto') with check (is_admin() and tipo <> 'direto');

create policy "vê membros das suas conversas" on canal_membros for select to authenticated
  using (usuario_id = auth.uid() or sou_membro(canal_id));
create policy "admin gerencia membros" on canal_membros for all to authenticated
  using (is_admin() and exists (select 1 from canais c where c.id = canal_id and c.tipo <> 'direto'))
  with check (is_admin() and exists (select 1 from canais c where c.id = canal_id and c.tipo <> 'direto'));

create policy "lê mensagens das suas conversas" on mensagens for select to authenticated
  using (sou_membro(canal_id));
create policy "envia mensagem onde pode postar" on mensagens for insert to authenticated
  with check (autor_id = auth.uid() and pode_postar(canal_id) and resposta_a is null);

create policy "vê reações das suas conversas" on reacoes for select to authenticated
  using (exists (select 1 from mensagens m where m.id = mensagem_id and sou_membro(m.canal_id)));

create policy "moderador lê o registro" on moderacao_log for select to authenticated using (pode_moderar());
create policy "todos leem config" on chat_config for select to authenticated using (true);
create policy "admin altera config" on chat_config for update to authenticated using (is_admin()) with check (is_admin());

-- Para conversar com qualquer colega, todos precisam ver nome e setor dos colegas ativos
create policy "vê colegas ativos (para o chat)" on profiles for select to authenticated using (ativo);

-- =====================================================================
-- Tempo real (Supabase Realtime): novas mensagens chegam na hora,
-- respeitando as regras acima (cada um só recebe o que pode ler)
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table mensagens;
  end if;
end $$;

-- =====================================================================
-- Anexos do chat: bucket privado, até 10 MB, imagens e PDF
-- Caminho: <id do canal>/<id do usuário>/<arquivo>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

create policy "chat: envia anexo em conversa que participa" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and (storage.foldername(name))[2] = auth.uid()::text
              and pode_postar(((storage.foldername(name))[1])::bigint));
create policy "chat: vê anexos das suas conversas" on storage.objects for select to authenticated
  using (bucket_id = 'chat' and sou_membro(((storage.foldername(name))[1])::bigint)
         and exists (select 1 from mensagens m where m.anexo_path = name and not m.removida));

-- =====================================================================
-- Canais padrão
-- =====================================================================
insert into canais (nome, descricao, tipo, privado, somente_leitura, ordem) values
  ('avisos', 'Comunicados oficiais da empresa. Só a Diretoria publica aqui.', 'geral', false, true, 1),
  ('geral',  'Assuntos de trabalho que interessam a todos.',                 'geral', false, false, 2),
  ('social', 'Aniversários, cafés e conversas leves.',                        'geral', false, false, 3);

-- Cada setor ganha seu canal (inclusive setores criados no futuro)
create or replace function setor_criar_canal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into canais (nome, descricao, tipo, privado, setor_id, ordem)
  values (lower(case new.nome when 'Pessoal/DP' then 'dp' when 'Contábil' then 'contabil' when 'T.I.' then 'ti'
                 else regexp_replace(new.nome, '[^A-Za-z0-9]+', '-', 'g') end),
          'Canal do setor ' || new.nome || '.', 'setor', true, new.id, 10 + new.id)
  on conflict do nothing;
  return new;
end $$;

create trigger setor_criar_canal
  after insert on setores
  for each row execute function setor_criar_canal();

insert into canais (nome, descricao, tipo, privado, setor_id, ordem)
select lower(case s.nome when 'Pessoal/DP' then 'dp' when 'Contábil' then 'contabil' when 'T.I.' then 'ti'
             else regexp_replace(s.nome, '[^A-Za-z0-9]+', '-', 'g') end),
       'Canal do setor ' || s.nome || '.', 'setor', true, s.id, 10 + s.id
  from setores s
on conflict do nothing;

-- quem já existe entra nos canais certos
select sincronizar_canais_padrao(id) from profiles;
