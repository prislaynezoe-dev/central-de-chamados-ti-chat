-- =====================================================================
-- INSTALAÇÃO COMPLETA (banco novo): cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Equivale a rodar, em ordem: 0001, seed.sql, 0002 a 0008.
-- Rode UMA vez só, num projeto novo.
-- =====================================================================

-- >>>>>>>>>> supabase/migrations/20261209000001_schema.sql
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

-- >>>>>>>>>> supabase/seed.sql
-- =====================================================================
-- Dados iniciais (úteis em produção): setores, categorias e artigos de ajuda
-- =====================================================================
insert into setores (nome) values
  ('Fiscal'), ('Contábil'), ('Pessoal/DP'), ('Financeiro'), ('Atendimento'), ('Diretoria'), ('T.I.')
on conflict (nome) do nothing;

insert into categorias (nome, icone, descricao, sla_horas, ordem) values
  ('Computador',       'monitor',       'Lento, travando, não liga, tela azul',          8, 1),
  ('Internet / Wi-Fi', 'wifi',          'Sem internet, Wi-Fi caindo, site não abre',     4, 2),
  ('Impressora',       'printer',       'Não imprime, papel preso, scanner',             8, 3),
  ('E-mail',           'mail',          'Outlook, caixa cheia, não envia ou não recebe', 8, 4),
  ('Sistemas',         'layout-grid',   'Sistema contábil/fiscal, certificado digital',  8, 5),
  ('Acesso / Senha',   'key-round',     'Esqueci a senha, acesso a pastas e sistemas',   4, 6),
  ('Telefone / Ramal', 'phone',         'Ramal mudo, transferência, headset',            8, 7),
  ('Outros',           'circle-help',   'Qualquer outra coisa',                         24, 8)
on conflict (nome) do nothing;

insert into artigos (titulo, resumo, conteudo, categoria_id, palavras_chave) values
  ('Wi-Fi caiu? Tente isto antes',
   'Desligue e ligue o Wi-Fi do computador. Leva 1 minuto.',
   E'Clique no ícone de Wi-Fi no canto inferior direito da tela.\nClique em "Wi-Fi" para desligar e espere 10 segundos.\nClique de novo para ligar e escolha a rede do escritório.\nSe ainda não funcionar, reinicie o computador.\nContinua sem internet? Abra um chamado e diga se outras pessoas da sala também estão sem.',
   (select id from categorias where nome = 'Internet / Wi-Fi'), 'wifi wi-fi internet rede caiu sem conexão site'),
  ('Computador lento? 3 passos rápidos',
   'Feche programas que não está usando e reinicie o computador.',
   E'Salve seus arquivos abertos.\nFeche programas e abas do navegador que não está usando.\nReinicie o computador (Iniciar > Ligar/Desligar > Reiniciar). Desligar não é a mesma coisa!\nSe continuar lento depois de reiniciar, abra um chamado.',
   (select id from categorias where nome = 'Computador'), 'lento travando travou devagar demora computador pc notebook'),
  ('Impressora não imprime',
   'Confira se ela está ligada, com papel e se escolheu a impressora certa.',
   E'Veja se a impressora está ligada e sem luz vermelha piscando.\nConfira se tem papel na bandeja.\nNa hora de imprimir, confira o nome da impressora escolhida.\nAbra Configurações > Impressoras e cancele documentos presos na fila.\nSe aparecer "papel preso", não puxe com força: abra um chamado.',
   (select id from categorias where nome = 'Impressora'), 'impressora imprimir imprime papel preso scanner digitalizar'),
  ('Esqueci minha senha do Microsoft 365',
   'Use "Esqueci minha senha" na tela de login da Microsoft.',
   E'Acesse https://passwordreset.microsoftonline.com\nDigite seu e-mail da empresa e siga as instruções.\nSe não tiver um celular cadastrado, abra um chamado em Acesso / Senha.',
   (select id from categorias where nome = 'Acesso / Senha'), 'senha esqueci bloqueado bloqueada login acesso microsoft 365 office'),
  ('Outlook não envia ou não recebe',
   'Confira a internet e veja se o Outlook está "Trabalhando offline".',
   E'Confira se a internet está funcionando abrindo um site qualquer.\nNo Outlook, vá na aba "Enviar/Receber" e veja se "Trabalhar Offline" está ativado. Se estiver, clique para desativar.\nVeja se a caixa de saída tem algum e-mail com anexo muito grande (acima de 20 MB).\nFeche e abra o Outlook de novo.',
   (select id from categorias where nome = 'E-mail'), 'outlook email e-mail enviar receber caixa cheia offline anexo'),
  ('Ramal mudo ou sem sinal',
   'Confira o cabo do telefone e tire da tomada por 10 segundos.',
   E'Veja se o cabo de rede do telefone está bem encaixado.\nTire o telefone da tomada, espere 10 segundos e ligue de novo.\nSe usar headset, teste sem ele.\nAinda mudo? Abra um chamado informando o número do ramal.',
   (select id from categorias where nome = 'Telefone / Ramal'), 'ramal telefone mudo sem sinal headset ligação'),
  ('Certificado digital não aparece',
   'Confira se o token está conectado e reinicie o navegador.',
   E'Confira se o token ou cartão está bem encaixado na USB.\nFeche todas as janelas do navegador e abra de novo.\nSe o certificado venceu, avise a T.I. com antecedência para renovar.',
   (select id from categorias where nome = 'Sistemas'), 'certificado digital token e-cnpj ecnpj ecac sefaz assinatura');

-- >>>>>>>>>> supabase/migrations/20261209000002_chat.sql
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

-- >>>>>>>>>> supabase/migrations/20261209000003_cadastro_previo.sql
-- =====================================================================
-- Cadastro prévio dos colaboradores (planilha)
-- A T.I. importa a lista de pessoas com setor, ramal, equipamento e perfil.
-- No primeiro login (Microsoft ou e-mail) a pessoa já entra com tudo certo.
-- Se a pessoa já tiver entrado antes, os dados são aplicados na hora da importação.
-- =====================================================================
create table if not exists cadastro_previo (
  email        text primary key,
  nome         text,
  setor        text,             -- nome exato do setor: Fiscal, Contábil, Pessoal/DP, Financeiro, Atendimento, Diretoria, T.I.
  perfil       text not null default 'colaborador' check (perfil in ('colaborador', 'atendente', 'admin')),
  ramal        text,
  equipamento  text,
  moderador_chat boolean not null default false,
  aplicado_em  timestamptz
);
alter table cadastro_previo enable row level security;
create policy "admin gerencia cadastro prévio" on cadastro_previo for all to authenticated
  using (is_admin()) with check (is_admin());

-- Normaliza e-mail e confere o setor antes de gravar (erro claro se o setor não existir)
create or replace function cadastro_previo_normalizar() returns trigger
language plpgsql as $$
begin
  new.email := lower(trim(new.email));
  new.setor := nullif(trim(new.setor), '');
  new.perfil := lower(coalesce(nullif(trim(new.perfil), ''), 'colaborador'));
  if new.setor is not null and not exists (select 1 from setores where lower(nome) = lower(new.setor)) then
    raise exception 'Setor "%" não existe (linha de %). Use: %', new.setor, new.email,
      (select string_agg(nome, ', ' order by nome) from setores);
  end if;
  return new;
end $$;

drop trigger if exists cadastro_previo_normalizar on cadastro_previo;
create trigger cadastro_previo_normalizar
  before insert or update on cadastro_previo
  for each row execute function cadastro_previo_normalizar();

create or replace function aplicar_cadastro_previo(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare c cadastro_previo%rowtype;
begin
  select * into c from cadastro_previo where email = lower(trim(p_email));
  if not found then return; end if;
  update profiles p set
    nome         = coalesce(nullif(trim(c.nome), ''), p.nome),
    setor_id     = coalesce((select id from setores where lower(nome) = lower(c.setor)), p.setor_id),
    perfil       = c.perfil::perfil_usuario,
    ramal        = coalesce(nullif(trim(c.ramal), ''), p.ramal),
    equipamento  = coalesce(nullif(trim(c.equipamento), ''), p.equipamento),
    pode_moderar = c.moderador_chat
  where lower(p.email) = c.email;
  if found then
    update cadastro_previo set aplicado_em = now() where email = c.email;
  end if;
end $$;

-- Ao importar/alterar a planilha: aplica em quem já entrou
create or replace function cadastro_previo_aplicar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform aplicar_cadastro_previo(new.email);
  return null;
end $$;

drop trigger if exists cadastro_previo_aplicar on cadastro_previo;
create trigger cadastro_previo_aplicar
  after insert or update of nome, setor, perfil, ramal, equipamento, moderador_chat on cadastro_previo
  for each row execute function cadastro_previo_aplicar();

-- No primeiro login: cria o perfil (como antes) e aplica o cadastro prévio
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, nome, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    lower(new.email)
  )
  on conflict (id) do nothing;
  perform aplicar_cadastro_previo(new.email);
  return new;
end $$;

-- >>>>>>>>>> supabase/migrations/20261210000004_grupos_e_senha.sql
-- =====================================================================
-- Atualização 4 (v4)
--  1. Grupos no chat, criados pela T.I. (administrador), com opção
--     "só gestores enviam mensagens" (ex.: grupo de avisos da gestão)
--  2. Senha provisória: quem entra com e-mail e senha pela primeira vez
--     precisa criar uma senha própria
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- ---------- 1. Grupos ----------

-- Quem pode escrever numa conversa:
--  - conversa normal: qualquer participante
--  - conversa "só gestores": administradores do sistema, gestores do grupo
--    (papel = 'admin' em canal_membros) e, nos canais gerais (#avisos), a Diretoria
create or replace function pode_postar(p_canal bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from canais c
     where c.id = p_canal and not c.arquivado
       and sou_membro(c.id)
       and (not c.somente_leitura
            or is_admin()
            or exists (select 1 from canal_membros m
                        where m.canal_id = c.id and m.usuario_id = auth.uid() and m.papel = 'admin')
            or (c.tipo = 'geral'
                and exists (select 1 from profiles p join setores s on s.id = p.setor_id
                             where p.id = auth.uid() and s.nome = 'Diretoria')))
  );
$$;

-- Cria (p_id nulo) ou altera um grupo. Só administradores.
-- p_membros: quem participa; p_gestores: quem pode escrever quando p_so_gestores = true
-- (gestores entram automaticamente como participantes)
create or replace function salvar_grupo(
  p_id bigint, p_nome text, p_descricao text, p_so_gestores boolean, p_membros uuid[], p_gestores uuid[]
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_nome text := trim(regexp_replace(coalesce(p_nome, ''), '^#+', ''));
  v_gestores uuid[] := coalesce(p_gestores, '{}');
  v_todos uuid[];
begin
  if not is_admin() then
    raise exception 'Só administradores podem criar ou alterar grupos.';
  end if;
  if char_length(v_nome) < 2 or char_length(v_nome) > 40 then
    raise exception 'Dê um nome ao grupo (de 2 a 40 letras).';
  end if;
  if p_so_gestores and cardinality(v_gestores) = 0 then
    raise exception 'Escolha pelo menos um gestor: só eles vão poder escrever neste grupo.';
  end if;
  v_todos := array(select distinct u from unnest(coalesce(p_membros, '{}') || v_gestores) u);
  if cardinality(v_todos) = 0 then
    raise exception 'Escolha quem vai participar do grupo.';
  end if;

  if p_id is null then
    insert into canais (nome, descricao, tipo, privado, somente_leitura, ordem, criado_por)
    values (v_nome, coalesce(trim(p_descricao), ''), 'grupo', true, coalesce(p_so_gestores, false), 50, auth.uid())
    returning id into v_id;
  else
    update canais set nome = v_nome, descricao = coalesce(trim(p_descricao), ''), somente_leitura = coalesce(p_so_gestores, false)
     where id = p_id and tipo = 'grupo' and not arquivado
    returning id into v_id;
    if v_id is null then raise exception 'Grupo não encontrado. Ele pode ter sido arquivado.'; end if;
  end if;

  delete from canal_membros where canal_id = v_id and usuario_id <> all (v_todos);
  insert into canal_membros (canal_id, usuario_id, papel)
  select v_id, p.id, case when p.id = any (v_gestores) then 'admin' else 'membro' end
    from profiles p
   where p.id = any (v_todos) and p.ativo
  on conflict (canal_id, usuario_id) do update set papel = excluded.papel;

  return v_id;
end $$;

-- Participantes de um grupo (para a tela de edição). Só administradores.
create or replace function membros_grupo(p_id bigint)
returns table (usuario_id uuid, gestor boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só administradores podem ver a configuração do grupo.'; end if;
  return query select m.usuario_id, m.papel = 'admin' from canal_membros m where m.canal_id = p_id;
end $$;

-- Arquiva um grupo (some da lista de todos; as mensagens ficam guardadas). Só administradores.
create or replace function arquivar_grupo(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só administradores podem arquivar grupos.'; end if;
  update canais set arquivado = true where id = p_id and tipo = 'grupo';
  if not found then raise exception 'Grupo não encontrado.'; end if;
end $$;

-- ---------- 2. Senha provisória ----------

alter table profiles add column if not exists trocar_senha boolean not null default false;

-- No primeiro login: cria o perfil, aplica a planilha e, se a conta é de
-- e-mail e senha (criada pela T.I. com senha provisória), pede senha nova
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, nome, email, trocar_senha)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    lower(new.email),
    coalesce(new.raw_app_meta_data ->> 'provider', 'email') = 'email'
  )
  on conflict (id) do nothing;
  perform aplicar_cadastro_previo(new.email);
  return new;
end $$;

-- A própria pessoa avisa que já criou a senha dela
create or replace function senha_trocada() returns void
language sql security definer set search_path = public as $$
  update profiles set trocar_senha = false where id = auth.uid();
$$;

-- Avisa a API do Supabase para enxergar as funções novas na hora
notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261210000005_gestores.sql
-- =====================================================================
-- Atualização 5 (v5): marcação "Gestor" nas pessoas
-- Gestores (além da Diretoria e dos administradores) publicam no #avisos.
-- A marcação fica na tela Pessoas (coluna "Gestor") ou na planilha (coluna gestor).
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

alter table profiles add column if not exists gestor boolean not null default false;
alter table cadastro_previo add column if not exists gestor boolean not null default false;

create or replace function pode_postar(p_canal bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from canais c
     where c.id = p_canal and not c.arquivado
       and sou_membro(c.id)
       and (not c.somente_leitura
            or is_admin()
            -- gestor escolhido no próprio grupo
            or exists (select 1 from canal_membros m
                        where m.canal_id = c.id and m.usuario_id = auth.uid() and m.papel = 'admin')
            -- canais gerais (#avisos): Diretoria e quem está marcado como Gestor
            or (c.tipo = 'geral'
                and exists (select 1 from profiles p left join setores s on s.id = p.setor_id
                             where p.id = auth.uid() and p.ativo and (p.gestor or s.nome = 'Diretoria'))))
  );
$$;

-- A planilha também pode marcar gestores
create or replace function aplicar_cadastro_previo(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare c cadastro_previo%rowtype;
begin
  select * into c from cadastro_previo where email = lower(trim(p_email));
  if not found then return; end if;
  update profiles p set
    nome         = coalesce(nullif(trim(c.nome), ''), p.nome),
    setor_id     = coalesce((select id from setores where lower(nome) = lower(c.setor)), p.setor_id),
    perfil       = c.perfil::perfil_usuario,
    ramal        = coalesce(nullif(trim(c.ramal), ''), p.ramal),
    equipamento  = coalesce(nullif(trim(c.equipamento), ''), p.equipamento),
    pode_moderar = c.moderador_chat,
    gestor       = c.gestor
  where lower(p.email) = c.email;
  if found then
    update cadastro_previo set aplicado_em = now() where email = c.email;
  end if;
end $$;

drop trigger if exists cadastro_previo_aplicar on cadastro_previo;
create trigger cadastro_previo_aplicar
  after insert or update of nome, setor, perfil, ramal, equipamento, moderador_chat, gestor on cadastro_previo
  for each row execute function cadastro_previo_aplicar();

update canais set descricao = 'Comunicados oficiais da empresa. Só a Diretoria e os gestores publicam aqui.'
 where tipo = 'geral' and nome = 'avisos';

notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261210000006_perfis_planilha.sql
-- =====================================================================
-- Atualização 6 (v6): perfis da planilha em linguagem simples
--   admin                 -> acesso total
--   diretoria e gestores  -> colaborador que publica no #avisos (gestor)
--   ti                    -> equipe da T.I. (atende chamados)
--   colaborador           -> a maioria
-- Os nomes antigos (atendente) continuam aceitos. Pode rodar mais de uma vez.
-- =====================================================================

create or replace function cadastro_previo_normalizar() returns trigger
language plpgsql as $$
declare v_perfil text;
begin
  new.email := lower(trim(new.email));
  new.setor := nullif(trim(new.setor), '');
  v_perfil := lower(regexp_replace(coalesce(nullif(trim(new.perfil), ''), 'colaborador'), '\s+', ' ', 'g'));
  v_perfil := translate(v_perfil, 'áàâãéêíóôõúç', 'aaaaeeiooouc');

  if v_perfil in ('admin', 'administrador', 'admin (acesso total)') then
    new.perfil := 'admin';
  elsif v_perfil in ('ti', 't.i', 't.i.', 'atendente', 'suporte') then
    new.perfil := 'atendente';
  elsif v_perfil in ('diretoria e gestores', 'diretoria', 'gestor', 'gestores', 'diretor', 'diretores') then
    new.perfil := 'colaborador';
    new.gestor := true;
  elsif v_perfil = 'colaborador' then
    new.perfil := 'colaborador';
  else
    raise exception 'Perfil "%" não existe (linha de %). Use: admin, diretoria e gestores, ti ou colaborador.', new.perfil, new.email;
  end if;

  if new.setor is not null and not exists (select 1 from setores where lower(nome) = lower(new.setor)) then
    raise exception 'Setor "%" não existe (linha de %). Use: %', new.setor, new.email,
      (select string_agg(nome, ', ' order by nome) from setores);
  end if;
  return new;
end $$;

-- Renomeia o exemplo da planilha que veio com o modelo
update cadastro_previo set nome = 'Suporte Redes (Deivid)' where nome = 'Suporte Hardware (terceirizado)';
update profiles set nome = 'Suporte Redes (Deivid)' where nome = 'Suporte Hardware (terceirizado)';

notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261210000007_perfis_ti_canais.sql
-- =====================================================================
-- Atualização 7 (v8): perfis finais e canais criados pela T.I.
--   ti                    -> acesso total (no banco: perfil 'admin')
--   diretoria e gestores  -> acesso normal + publica no #avisos (gestor)
--   colaborador           -> acesso normal, sem publicar no #avisos
-- A T.I. pode criar CANAIS (toda a empresa participa) e GRUPOS (pessoas escolhidas).
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- 1. Quem era "atendente" (T.I.) passa a ter acesso total
update profiles set perfil = 'admin' where perfil = 'atendente';
update cadastro_previo set perfil = 'admin' where perfil = 'atendente';

-- 2. Planilha: "ti" agora significa acesso total
create or replace function cadastro_previo_normalizar() returns trigger
language plpgsql as $$
declare v_perfil text;
begin
  new.email := lower(trim(new.email));
  new.setor := nullif(trim(new.setor), '');
  v_perfil := lower(regexp_replace(coalesce(nullif(trim(new.perfil), ''), 'colaborador'), '\s+', ' ', 'g'));
  v_perfil := translate(v_perfil, 'áàâãéêíóôõúç', 'aaaaeeiooouc');

  if v_perfil in ('ti', 't.i', 't.i.', 'admin', 'administrador', 'atendente', 'suporte', 'ti (acesso total)') then
    new.perfil := 'admin';
    new.gestor := false;
  elsif v_perfil in ('diretoria e gestores', 'diretoria', 'gestor', 'gestores', 'diretor', 'diretores') then
    new.perfil := 'colaborador';
    new.gestor := true;
  elsif v_perfil = 'colaborador' then
    new.perfil := 'colaborador';
    new.gestor := false;
  else
    raise exception 'Perfil "%" não existe (linha de %). Use: ti, diretoria e gestores ou colaborador.', new.perfil, new.email;
  end if;

  if new.setor is not null and not exists (select 1 from setores where lower(nome) = lower(new.setor)) then
    raise exception 'Setor "%" não existe (linha de %). Use: %', new.setor, new.email,
      (select string_agg(nome, ', ' order by nome) from setores);
  end if;
  return new;
end $$;

-- 3. Canais e grupos criados pela T.I.
--    p_toda_empresa = true cria um CANAL (todos entram automaticamente, inclusive quem chegar depois).
--    No canal, p_membros é ignorado; só valem os gestores (quem escreve, se "só gestores").
drop function if exists salvar_grupo(bigint, text, text, boolean, uuid[], uuid[]);
create or replace function salvar_grupo(
  p_id bigint, p_nome text, p_descricao text, p_so_gestores boolean, p_membros uuid[], p_gestores uuid[],
  p_toda_empresa boolean default false
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_tipo tipo_canal;
  v_nome text := trim(regexp_replace(coalesce(p_nome, ''), '^#+', ''));
  v_gestores uuid[] := coalesce(p_gestores, '{}');
  v_todos uuid[];
begin
  if not is_admin() then
    raise exception 'Só a T.I. pode criar ou alterar canais e grupos.';
  end if;
  if char_length(v_nome) < 2 or char_length(v_nome) > 40 then
    raise exception 'Dê um nome (de 2 a 40 letras).';
  end if;

  if p_id is null then
    v_tipo := case when coalesce(p_toda_empresa, false) then 'geral'::tipo_canal else 'grupo'::tipo_canal end;
    if v_tipo = 'geral' then v_nome := lower(regexp_replace(v_nome, '\s+', '-', 'g')); end if;
  else
    select tipo into v_tipo from canais where id = p_id and not arquivado;
    if v_tipo is null or v_tipo not in ('grupo', 'geral') then
      raise exception 'Canal ou grupo não encontrado. Ele pode ter sido arquivado.';
    end if;
  end if;

  if v_tipo = 'grupo' then
    v_todos := array(select distinct u from unnest(coalesce(p_membros, '{}') || v_gestores) u);
    if cardinality(v_todos) = 0 then raise exception 'Escolha quem vai participar do grupo.'; end if;
    if p_so_gestores and cardinality(v_gestores) = 0 then
      raise exception 'Escolha pelo menos um gestor: só eles vão poder escrever neste grupo.';
    end if;
  end if;

  if p_id is null then
    insert into canais (nome, descricao, tipo, privado, somente_leitura, ordem, criado_por)
    values (v_nome, coalesce(trim(p_descricao), ''), v_tipo, v_tipo = 'grupo', coalesce(p_so_gestores, false),
            case when v_tipo = 'geral' then 5 else 50 end, auth.uid())
    returning id into v_id;   -- canal geral: o gatilho já coloca todos os ativos
  else
    update canais set nome = v_nome, descricao = coalesce(trim(p_descricao), ''), somente_leitura = coalesce(p_so_gestores, false)
     where id = p_id
    returning id into v_id;
  end if;

  if v_tipo = 'grupo' then
    delete from canal_membros where canal_id = v_id and usuario_id <> all (v_todos);
    insert into canal_membros (canal_id, usuario_id, papel)
    select v_id, p.id, case when p.id = any (v_gestores) then 'admin' else 'membro' end
      from profiles p where p.id = any (v_todos) and p.ativo
    on conflict (canal_id, usuario_id) do update set papel = excluded.papel;
  else
    update canal_membros set papel = case when usuario_id = any (v_gestores) then 'admin' else 'membro' end
     where canal_id = v_id;
  end if;
  return v_id;
end $$;

create or replace function membros_grupo(p_id bigint)
returns table (usuario_id uuid, gestor boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só a T.I. pode ver a configuração.'; end if;
  return query select m.usuario_id, m.papel = 'admin' from canal_membros m where m.canal_id = p_id;
end $$;

create or replace function arquivar_grupo(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só a T.I. pode arquivar canais e grupos.'; end if;
  update canais set arquivado = true where id = p_id and tipo in ('grupo', 'geral');
  if not found then raise exception 'Canal ou grupo não encontrado.'; end if;
end $$;

notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261211000008_gestao_gerencia_canais.sql
-- =====================================================================
-- Atualização 8 (v12): "Gerenciar canais e grupos" liberado para T.I. (admin)
-- e para Diretoria e gestores. Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- Quem pode criar/editar/arquivar canais e grupos
create or replace function pode_gerir_canais() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p left join setores s on s.id = p.setor_id
     where p.id = auth.uid() and p.ativo
       and (p.perfil = 'admin' or p.gestor or s.nome = 'Diretoria')
  );
$$;

-- Lista para a tela "Canais e grupos" (inclui os que a pessoa não participa)
create or replace function canais_gerenciaveis()
returns table (id bigint, tipo tipo_canal, nome text, descricao text, somente_leitura boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not pode_gerir_canais() then raise exception 'Só a T.I., a Diretoria e os gestores podem gerenciar canais e grupos.'; end if;
  return query select c.id, c.tipo, c.nome, c.descricao, c.somente_leitura
    from canais c where c.tipo in ('grupo', 'geral') and not c.arquivado
   order by c.tipo, c.nome;
end $$;

-- Remove a versão antiga (6 parâmetros), se ainda existir
drop function if exists salvar_grupo(bigint, text, text, boolean, uuid[], uuid[]);

create or replace function salvar_grupo(
  p_id bigint, p_nome text, p_descricao text, p_so_gestores boolean, p_membros uuid[], p_gestores uuid[],
  p_toda_empresa boolean default false
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_tipo tipo_canal;
  v_nome text := trim(regexp_replace(coalesce(p_nome, ''), '^#+', ''));
  v_gestores uuid[] := coalesce(p_gestores, '{}');
  v_todos uuid[];
begin
  if not pode_gerir_canais() then
    raise exception 'Só a T.I., a Diretoria e os gestores podem criar ou alterar canais e grupos.';
  end if;
  if char_length(v_nome) < 2 or char_length(v_nome) > 40 then
    raise exception 'Dê um nome (de 2 a 40 letras).';
  end if;

  if p_id is null then
    v_tipo := case when coalesce(p_toda_empresa, false) then 'geral'::tipo_canal else 'grupo'::tipo_canal end;
    if v_tipo = 'geral' then v_nome := lower(regexp_replace(v_nome, '\s+', '-', 'g')); end if;
  else
    select tipo into v_tipo from canais where id = p_id and not arquivado;
    if v_tipo is null or v_tipo not in ('grupo', 'geral') then
      raise exception 'Canal ou grupo não encontrado. Ele pode ter sido arquivado.';
    end if;
  end if;

  if v_tipo = 'grupo' then
    v_todos := array(select distinct u from unnest(coalesce(p_membros, '{}') || v_gestores || array[auth.uid()]) u);
    if p_so_gestores and cardinality(v_gestores) = 0 then
      raise exception 'Escolha pelo menos um gestor: só eles vão poder escrever neste grupo.';
    end if;
  end if;

  if p_id is null then
    insert into canais (nome, descricao, tipo, privado, somente_leitura, ordem, criado_por)
    values (v_nome, coalesce(trim(p_descricao), ''), v_tipo, v_tipo = 'grupo', coalesce(p_so_gestores, false),
            case when v_tipo = 'geral' then 5 else 50 end, auth.uid())
    returning id into v_id;
  else
    update canais set nome = v_nome, descricao = coalesce(trim(p_descricao), ''), somente_leitura = coalesce(p_so_gestores, false)
     where id = p_id
    returning id into v_id;
  end if;

  if v_tipo = 'grupo' then
    delete from canal_membros where canal_id = v_id and usuario_id <> all (v_todos);
    insert into canal_membros (canal_id, usuario_id, papel)
    select v_id, p.id, case when p.id = any (v_gestores) then 'admin' else 'membro' end
      from profiles p where p.id = any (v_todos) and p.ativo
    on conflict (canal_id, usuario_id) do update set papel = excluded.papel;
  else
    update canal_membros set papel = case when usuario_id = any (v_gestores) then 'admin' else 'membro' end
     where canal_id = v_id;
  end if;
  return v_id;
end $$;

create or replace function membros_grupo(p_id bigint)
returns table (usuario_id uuid, gestor boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not pode_gerir_canais() then raise exception 'Só a T.I., a Diretoria e os gestores podem ver a configuração.'; end if;
  return query select m.usuario_id, m.papel = 'admin' from canal_membros m where m.canal_id = p_id;
end $$;

create or replace function arquivar_grupo(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pode_gerir_canais() then raise exception 'Só a T.I., a Diretoria e os gestores podem arquivar canais e grupos.'; end if;
  update canais set arquivado = true where id = p_id and tipo in ('grupo', 'geral');
  if not found then raise exception 'Canal ou grupo não encontrado.'; end if;
end $$;

grant execute on function pode_gerir_canais(), canais_gerenciaveis(), salvar_grupo(bigint, text, text, boolean, uuid[], uuid[], boolean),
  membros_grupo(bigint), arquivar_grupo(bigint) to authenticated;

notify pgrst, 'reload schema';
-- 0009 · Excluir usuário (botão "Excluir" em Pessoas, só T.I.)
-- Apaga a conta e os chamados que a pessoa abriu; mensagens/comentários ficam sem autor.
-- Pode rodar quantas vezes quiser.
create or replace function excluir_usuario(p_email text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare v_id uuid;
begin
  -- No SQL Editor não há usuário logado (auth.uid() nulo) → liberado; no site, só T.I.
  if auth.uid() is not null and not is_admin() then
    raise exception 'Só a T.I. pode excluir pessoas.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then return 'Não encontrei ' || p_email || ' em Authentication.'; end if;
  if v_id = auth.uid() then raise exception 'Você não pode excluir a sua própria conta.'; end if;

  delete from chamados        where solicitante_id = v_id;
  update chamados        set responsavel_id = null where responsavel_id = v_id;
  update comentarios     set autor_id = null       where autor_id = v_id;
  update chamado_eventos set autor_id = null       where autor_id = v_id;
  update canais          set criado_por = null     where criado_por = v_id;
  update moderacao_log   set moderador_id = null   where moderador_id = v_id;
  delete from cadastro_previo where email = lower(trim(p_email));
  delete from auth.users where id = v_id;   -- apaga também o perfil (cascade)
  return 'Excluído: ' || p_email;
end $$;
revoke all on function excluir_usuario(text) from public;
grant execute on function excluir_usuario(text) to authenticated;
