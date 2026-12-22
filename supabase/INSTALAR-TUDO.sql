-- =====================================================================
-- INSTALAÇÃO COMPLETA (banco novo): cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Equivale a rodar, em ordem: 0001, seed.sql, 0002 a 0014.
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

-- 0010 · Anexos enviados pela T.I. + bloqueio de pessoas inativas (v14)
--  1. O colaborador passa a abrir os anexos que a T.I. mandou nos chamados dele
--     (antes só abria arquivos da própria pasta; o arquivo da T.I. fica na pasta da T.I.).
--     Notas internas continuam invisíveis para o colaborador, inclusive o anexo.
--  2. Quem está com "Ativo" desmarcado em Pessoas não consegue abrir chamado.
-- Pode rodar quantas vezes quiser.

-- ---------- 1. Leitura de anexos dos chamados ----------
-- Pode ver o arquivo: T.I. ativa, quem enviou (própria pasta), ou o solicitante
-- do chamado onde o arquivo está (anexo do chamado ou de comentário não interno).
create or replace function pode_ver_anexo(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff()
      or split_part(p_path, '/', 1) = auth.uid()::text
      or exists (select 1 from chamados c
                  where c.anexo_path = p_path and c.solicitante_id = auth.uid())
      or exists (select 1 from comentarios m join chamados c on c.id = m.chamado_id
                  where m.anexo_path = p_path and not m.interno and c.solicitante_id = auth.uid());
$$;
revoke all on function pode_ver_anexo(text) from public;
grant execute on function pode_ver_anexo(text) to authenticated;

drop policy if exists "vê os próprios anexos ou todos se T.I." on storage.objects;
drop policy if exists "vê anexos dos próprios chamados ou todos se T.I." on storage.objects;
create policy "vê anexos dos próprios chamados ou todos se T.I." on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and pode_ver_anexo(name));

-- ---------- 2. Pessoa inativa não abre chamado ----------
-- Gatilho com mensagem clara (aparece na tela de Novo chamado)...
create or replace function chamado_bloquear_inativo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- No SQL Editor não há usuário logado (auth.uid() nulo) → liberado
  if auth.uid() is not null
     and not exists (select 1 from profiles where id = auth.uid() and ativo) then
    raise exception 'Seu cadastro está inativo e não pode abrir chamados. Fale com a T.I.';
  end if;
  return new;
end $$;

drop trigger if exists chamado_0_bloquear_inativo on chamados;
-- o nome começa com "0" para rodar antes do gatilho que gera o protocolo
create trigger chamado_0_bloquear_inativo
  before insert on chamados
  for each row execute function chamado_bloquear_inativo();

-- ...e a regra de acesso também exige cadastro ativo (dupla proteção)
drop policy if exists "abre chamado em nome próprio" on chamados;
create policy "abre chamado em nome próprio" on chamados for insert to authenticated
  with check (solicitante_id = auth.uid()
              and exists (select 1 from profiles p where p.id = auth.uid() and p.ativo));

notify pgrst, 'reload schema';

-- 0011 · Excluir pessoa sem perder histórico (v15)
-- O botão "Excluir" (Pessoas, só T.I.) deixa de apagar os chamados da pessoa.
-- Agora os chamados ficam, anonimizados: aparecem como "Pessoa excluída",
-- sem nome, setor, ramal nem equipamento. Descrição, conversa, anexos,
-- datas e avaliação continuam lá (estatísticas da T.I. não mudam).
-- Chamados que ainda estavam abertos são encerrados com uma nota automática.
-- Pode rodar quantas vezes quiser.

-- 1) O chamado pode ficar sem solicitante (= pessoa excluída)
alter table chamados alter column solicitante_id drop not null;

-- 2) Marca de autor excluído nos comentários
--    null = autor normal (ou mensagem automática do ELO, quando autor_id também é null)
--    'solicitante' = era a pessoa que abriu o chamado · 'equipe' = era alguém da T.I.
alter table comentarios add column if not exists autor_excluido text
  check (autor_excluido in ('solicitante', 'equipe'));

-- 3) Anonimizar não muda a data de "atualizado em" do chamado
create or replace function chamado_manter_data_ao_anonimizar() returns trigger
language plpgsql as $$
begin
  if old.solicitante_id is not null and new.solicitante_id is null
     and new.status = old.status then
    new.atualizado_em := old.atualizado_em;
  end if;
  return new;
end $$;

-- o nome começa com "chamado_zz" para rodar depois de chamado_ao_atualizar
drop trigger if exists chamado_zz_manter_data_ao_anonimizar on chamados;
create trigger chamado_zz_manter_data_ao_anonimizar
  before update of solicitante_id on chamados
  for each row execute function chamado_manter_data_ao_anonimizar();

-- 4) Nova exclusão
create or replace function excluir_usuario(p_email text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare
  v_id uuid;
  v_chamados int;
  v_encerrados int;
begin
  -- No SQL Editor não há usuário logado (auth.uid() nulo) → liberado; no site, só T.I.
  if auth.uid() is not null and not is_admin() then
    raise exception 'Só a T.I. pode excluir pessoas.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then return 'Não encontrei ' || p_email || ' em Authentication.'; end if;
  if v_id = auth.uid() then raise exception 'Você não pode excluir a sua própria conta.'; end if;

  -- Comentários dela: ficam, sem o nome
  update comentarios co set autor_id = null, autor_excluido = 'solicitante'
    from chamados ch
   where co.chamado_id = ch.id and ch.solicitante_id = v_id and co.autor_id = v_id;
  update comentarios set autor_id = null, autor_excluido = 'equipe' where autor_id = v_id;

  -- Chamados dela ainda abertos: nota automática + encerrados
  insert into comentarios (chamado_id, autor_id, texto, interno)
  select id, null, 'A pessoa que abriu este chamado foi excluída do ELO. Chamado encerrado automaticamente.', false
    from chamados where solicitante_id = v_id and status <> 'resolvido';
  update chamados set status = 'resolvido' where solicitante_id = v_id and status <> 'resolvido';
  get diagnostics v_encerrados = row_count;

  -- Chamados dela: ficam, anonimizados
  update chamados set solicitante_id = null where solicitante_id = v_id;
  get diagnostics v_chamados = row_count;

  -- Onde ela era responsável/autora: fica sem nome
  update chamados        set responsavel_id = null where responsavel_id = v_id;
  update chamado_eventos set autor_id = null       where autor_id = v_id;
  update canais          set criado_por = null     where criado_por = v_id;
  update moderacao_log   set moderador_id = null   where moderador_id = v_id;
  delete from cadastro_previo where email = lower(trim(p_email));
  delete from auth.users where id = v_id;   -- apaga também o perfil (cascade)

  return 'Excluído: ' || p_email || ' · ' || v_chamados || ' chamado(s) mantido(s) como "Pessoa excluída"'
         || case when v_encerrados > 0 then ', ' || v_encerrados || ' encerrado(s)' else '' end;
end $$;
revoke all on function excluir_usuario(text) from public;
grant execute on function excluir_usuario(text) to authenticated;

notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261214000012_horario_comercial.sql
-- =====================================================================
-- 0012 · Prazo (SLA) contado só em horário comercial
--  - expediente_config: dias da semana, horário, almoço e fuso (1 linha só)
--  - feriados: dias sem expediente (nacionais já vêm cadastrados)
--  - O prazo de cada chamado novo passa a somar horas ÚTEIS
--  - Ao sair de "Aguardando solicitante", o prazo é empurrado pelo
--    tempo útil que ficou pausado
-- Configuração pela tela: perfil T.I. → Prazos.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- ---------- Tabelas ----------
create table if not exists expediente_config (
  id             smallint primary key default 1 check (id = 1),
  ativo          boolean  not null default true,                -- false = prazo corrido 24h (como antes)
  fuso           text     not null default 'America/Sao_Paulo',
  dias           smallint[] not null default '{1,2,3,4,5}',     -- 1 = segunda … 7 = domingo
  inicio         time     not null default '08:00',
  fim            time     not null default '18:00',
  almoco_inicio  time              default '12:00',             -- vazio = sem pausa de almoço
  almoco_fim     time              default '13:00',
  atualizado_em  timestamptz not null default now(),
  constraint expediente_horario_ok check (fim > inicio),
  constraint expediente_almoco_par check ((almoco_inicio is null) = (almoco_fim is null)),
  constraint expediente_almoco_ok check (almoco_inicio is null
    or (almoco_inicio > inicio and almoco_fim > almoco_inicio and almoco_fim < fim)),
  constraint expediente_dias_ok check (dias <@ '{1,2,3,4,5,6,7}'::smallint[])
);
insert into expediente_config default values on conflict (id) do nothing;

create table if not exists feriados (
  data      date primary key,
  descricao text not null default ''
);

-- Feriados nacionais (2026–2027). Carnaval entra como folga (ponto facultativo).
-- Feriados estaduais e municipais: cadastre pela tela Prazos.
insert into feriados (data, descricao) values
  ('2026-12-25', 'Natal'),
  ('2027-01-01', 'Confraternização Universal'),
  ('2027-02-08', 'Carnaval'),
  ('2027-02-09', 'Carnaval'),
  ('2027-03-26', 'Sexta-feira Santa'),
  ('2027-04-21', 'Tiradentes'),
  ('2027-05-01', 'Dia do Trabalho'),
  ('2027-05-27', 'Corpus Christi'),
  ('2027-09-07', 'Independência do Brasil'),
  ('2027-10-12', 'Nossa Senhora Aparecida'),
  ('2027-11-02', 'Finados'),
  ('2027-11-15', 'Proclamação da República'),
  ('2027-11-20', 'Dia Nacional de Zumbi e da Consciência Negra'),
  ('2027-12-25', 'Natal')
on conflict (data) do nothing;

-- ---------- Funções de cálculo ----------

-- Faixas de trabalho de um dia (vazio se for folga ou feriado)
create or replace function expediente_janelas(c expediente_config, d date)
returns table (ini timestamptz, fim timestamptz)
language plpgsql stable set search_path = public as $$
begin
  if not (extract(isodow from d)::smallint = any (c.dias)) then return; end if;
  if exists (select 1 from feriados f where f.data = d) then return; end if;
  if c.almoco_inicio is null then
    return query select (d + c.inicio) at time zone c.fuso, (d + c.fim) at time zone c.fuso;
  else
    return query select (d + c.inicio) at time zone c.fuso, (d + c.almoco_inicio) at time zone c.fuso
      union all  select (d + c.almoco_fim) at time zone c.fuso, (d + c.fim) at time zone c.fuso;
  end if;
end $$;

-- Soma N minutos úteis a partir de um instante
create or replace function somar_minutos_uteis(p_inicio timestamptz, p_minutos int)
returns timestamptz language plpgsql stable set search_path = public as $$
declare
  c expediente_config;
  v_resto double precision := greatest(p_minutos, 0) * 60.0;   -- em segundos
  d date;
  j record;
  a timestamptz;
  v_dur double precision;
begin
  select * into c from expediente_config where id = 1;
  if not found or not c.ativo or cardinality(c.dias) = 0 or p_minutos <= 0 then
    return p_inicio + make_interval(mins => greatest(p_minutos, 0));
  end if;

  d := (p_inicio at time zone c.fuso)::date;
  for i in 1 .. 3660 loop            -- proteção: no máximo ~10 anos de calendário
    for j in select * from expediente_janelas(c, d) order by 1 loop
      a := greatest(p_inicio, j.ini);
      if j.fim > a then
        v_dur := extract(epoch from j.fim - a);
        if v_dur >= v_resto then
          return a + make_interval(secs => v_resto);
        end if;
        v_resto := v_resto - v_dur;
      end if;
    end loop;
    d := d + 1;
  end loop;
  return p_inicio + make_interval(mins => p_minutos);   -- não deve chegar aqui
end $$;

-- Minutos úteis entre dois instantes
create or replace function minutos_uteis_entre(p_de timestamptz, p_ate timestamptz)
returns int language plpgsql stable set search_path = public as $$
declare
  c expediente_config;
  d date;
  j record;
  v_seg double precision := 0;
begin
  if p_ate <= p_de then return 0; end if;
  select * into c from expediente_config where id = 1;
  if not found or not c.ativo or cardinality(c.dias) = 0 then
    return round(extract(epoch from p_ate - p_de) / 60)::int;
  end if;

  d := (p_de at time zone c.fuso)::date;
  while d <= (p_ate at time zone c.fuso)::date loop
    for j in select * from expediente_janelas(c, d) loop
      if least(j.fim, p_ate) > greatest(j.ini, p_de) then
        v_seg := v_seg + extract(epoch from least(j.fim, p_ate) - greatest(j.ini, p_de));
      end if;
    end loop;
    d := d + 1;
  end loop;
  return round(v_seg / 60)::int;
end $$;

-- ---------- Chamado novo: prazo em horas úteis ----------
create or replace function chamado_antes_inserir() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ano int := extract(year from now() at time zone 'America/Sao_Paulo');
  v_num int;
  v_sla int;
  v_horas int;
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
  v_horas := case new.prioridade
    when 'alta' then greatest(1, v_sla / 4)
    when 'media' then v_sla
    else v_sla * 2 end;
  -- Conta só horário comercial (configurável em Prazos)
  new.prazo_em := somar_minutos_uteis(new.criado_em, v_horas * 60);

  new.status := 'aberto';
  new.atualizado_em := now();
  -- Só a T.I. escolhe o responsável
  if auth.uid() is not null and not is_staff() then
    new.responsavel_id := null;
  end if;
  return new;
end $$;

-- ---------- Ao atualizar: + pausa do prazo enquanto aguarda o solicitante ----------
create or replace function chamado_ao_atualizar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now();

  if new.status is distinct from old.status then
    -- Saiu de "Aguardando solicitante" (sem ser para resolvido): o prazo anda
    -- para frente o mesmo tempo útil que ficou parado
    if old.status = 'aguardando' and new.status <> 'resolvido'
       and old.aguardando_desde is not null and new.prazo_em is not null then
      new.prazo_em := somar_minutos_uteis(new.prazo_em, minutos_uteis_entre(old.aguardando_desde, now()));
    end if;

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

-- ---------- Regras de acesso ----------
alter table expediente_config enable row level security;
alter table feriados enable row level security;

drop policy if exists "todos leem expediente" on expediente_config;
drop policy if exists "admin altera expediente" on expediente_config;
drop policy if exists "todos leem feriados" on feriados;
drop policy if exists "admin gerencia feriados" on feriados;

create policy "todos leem expediente" on expediente_config for select to authenticated using (true);
create policy "admin altera expediente" on expediente_config for update to authenticated using (is_admin()) with check (is_admin());
create policy "todos leem feriados" on feriados for select to authenticated using (true);
create policy "admin gerencia feriados" on feriados for all to authenticated using (is_admin()) with check (is_admin());

grant select on expediente_config, feriados to authenticated;
grant update on expediente_config to authenticated;
grant insert, delete, update on feriados to authenticated;
grant execute on function somar_minutos_uteis(timestamptz, int), minutos_uteis_entre(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261214000013_base_conhecimento.sql
-- 0013 · Base de conhecimento pela tela (v17)
--  1. Artigos de ajuda: contador "resolveu sem chamado" e quem editou por último
--  2. Respostas prontas para a T.I. usar na conversa do chamado
-- Pode rodar quantas vezes quiser.

-- ---------- 1. Artigos ----------
alter table artigos add column if not exists resolveu      integer not null default 0;   -- "Resolveu! Não preciso mais"
alter table artigos add column if not exists atualizado_por uuid references profiles (id) on delete set null;

-- Mantém atualizado_em / atualizado_por em dia a cada edição
create or replace function artigos_carimbar() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(auth.uid(), new.atualizado_por);
  return new;
end $$;
drop trigger if exists artigos_carimbar on artigos;
create trigger artigos_carimbar before insert or update of titulo, resumo, conteudo, categoria_id, palavras_chave, publicado
  on artigos for each row execute function artigos_carimbar();

-- O colaborador não pode editar artigos; esta função só soma 1 no contador
create or replace function artigo_resolveu(p_artigo int) returns void
language sql security definer set search_path = public as $$
  update artigos set resolveu = resolveu + 1 where id = p_artigo and publicado;
$$;
revoke all on function artigo_resolveu(int) from public;
grant execute on function artigo_resolveu(int) to authenticated;

-- ---------- 2. Respostas prontas ----------
create table if not exists respostas_prontas (
  id            serial primary key,
  titulo        text not null,                       -- nome curto para achar na lista
  texto         text not null,                       -- aceita {nome} = primeiro nome do solicitante
  categoria_id  smallint references categorias (id) on delete set null,  -- vazio = serve para todas
  ativo         boolean not null default true,
  usos          integer not null default 0,
  atualizado_em timestamptz not null default now()
);
alter table respostas_prontas enable row level security;

drop policy if exists "T.I. gerencia respostas prontas" on respostas_prontas;
create policy "T.I. gerencia respostas prontas" on respostas_prontas for all to authenticated
  using (is_staff()) with check (is_staff());

create or replace function resposta_pronta_usada(p_resposta int) returns void
language sql security definer set search_path = public as $$
  update respostas_prontas set usos = usos + 1 where id = p_resposta and is_staff();
$$;
revoke all on function resposta_pronta_usada(int) from public;
grant execute on function resposta_pronta_usada(int) to authenticated;

-- Algumas respostas para começar (só se a tabela estiver vazia)
insert into respostas_prontas (titulo, texto, categoria_id)
select * from (values
  ('Reiniciar e testar', 'Oi, {nome}! Pode reiniciar o computador (Iniciar > Ligar/Desligar > Reiniciar) e me dizer se resolveu? Desligar não é a mesma coisa.', null::smallint),
  ('Pedir um print', 'Oi, {nome}! Pode mandar um print da tela com a mensagem de erro? É só apertar a tecla Print Screen e colar aqui com Ctrl+V.', null),
  ('Já estou vendo', 'Oi, {nome}! Já peguei seu chamado e estou olhando. Te aviso aqui assim que tiver novidade.', null),
  ('Resolvido, confirmar', 'Pronto, {nome}! Fiz o ajuste. Pode testar e me dizer se ficou tudo certo?', null),
  ('Outras pessoas sem internet?', 'Oi, {nome}! Outras pessoas da sua sala também estão sem internet, ou só você?', (select id from categorias where nome = 'Internet / Wi-Fi')),
  ('Papel preso', 'Oi, {nome}! Não puxe o papel com força, por favor. Já estou indo até a impressora.', (select id from categorias where nome = 'Impressora'))
) as v(titulo, texto, categoria_id)
where not exists (select 1 from respostas_prontas);

notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261214000014_notificacoes_excel_seguranca.sql
-- 0014 · Notificações (sino e aviso na tela), anexos Excel e reforço de segurança (v18)
-- Pode rodar quantas vezes quiser. Rode depois da v17.

-- =====================================================================
-- 1. Anexos em Excel (Ajuda T.I. e Comunicação)
-- =====================================================================
-- .xlsx, .xls e .csv. Planilhas com macro (.xlsm) continuam bloqueadas.
update storage.buckets
   set allowed_mime_types = array[
     'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
     'application/vnd.ms-excel',
     'text/csv']
 where id in ('anexos', 'chat');

-- =====================================================================
-- 2. Pessoa ativa: função única usada nas regras
-- =====================================================================
create or replace function sou_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and ativo);
$$;

-- Chat: quem está inativo deixa de ler e de escrever em qualquer conversa
create or replace function sou_membro(p_canal bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from canal_membros m join profiles p on p.id = m.usuario_id
                  where m.canal_id = p_canal and m.usuario_id = auth.uid() and p.ativo);
$$;

-- Lista de colegas: só quem está ativo enxerga
drop policy if exists "vê colegas ativos (para o chat)" on profiles;
create policy "vê colegas ativos (para o chat)" on profiles for select to authenticated
  using (ativo and sou_ativo());
drop policy if exists "vê o próprio perfil, a equipe de T.I. e (se T.I.) todos" on profiles;
create policy "vê o próprio perfil, a equipe de T.I. e (se T.I.) todos" on profiles for select to authenticated
  using (id = auth.uid() or (perfil in ('atendente', 'admin') and sou_ativo()) or is_staff());

-- Comentar em chamado: só quem está ativo
drop policy if exists "comenta nos próprios chamados" on comentarios;
create policy "comenta nos próprios chamados" on comentarios for insert to authenticated
  with check (
    autor_id = auth.uid() and sou_ativo() and (
      is_staff() or (not interno and exists (select 1 from chamados c where c.id = chamado_id and c.solicitante_id = auth.uid()))
    ));

-- Enviar arquivos: só quem está ativo
drop policy if exists "envia anexos na própria pasta" on storage.objects;
create policy "envia anexos na própria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and (storage.foldername(name))[1] = auth.uid()::text and sou_ativo());

drop policy if exists "chat: envia anexo em conversa que participa" on storage.objects;
create policy "chat: envia anexo em conversa que participa" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and (storage.foldername(name))[2] = auth.uid()::text
              and pode_postar(((storage.foldername(name))[1])::bigint));

-- =====================================================================
-- 3. Login bloqueado para quem está inativo
-- =====================================================================
-- Desmarcar "Ativo" em Pessoas bloqueia o login (Microsoft e senha) na hora.
-- Marcar de novo libera. Quem já estava com a tela aberta perde o acesso em até 1 hora.
create or replace function perfil_bloquear_login() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if tg_op = 'INSERT' or new.ativo is distinct from old.ativo then
    update auth.users
       set banned_until = case when new.ativo then null else '2999-12-31 00:00:00+00'::timestamptz end
     where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists perfil_bloquear_login on profiles;
create trigger perfil_bloquear_login
  after insert or update of ativo on profiles
  for each row execute function perfil_bloquear_login();

-- quem já está inativo hoje fica bloqueado
update auth.users u set banned_until = '2999-12-31 00:00:00+00'::timestamptz
  from profiles p where p.id = u.id and not p.ativo and u.banned_until is null;

-- =====================================================================
-- 4. Campos que só o sistema preenche (ninguém "força" valores pela API)
-- =====================================================================
create or replace function chamado_bloquear_inativo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- No SQL Editor não há usuário logado (auth.uid() nulo) → liberado
  if auth.uid() is not null then
    if not sou_ativo() then
      raise exception 'Seu cadastro está inativo e não pode abrir chamados. Fale com a T.I.';
    end if;
    new.criado_em            := now();
    new.primeira_resposta_em := null;
    new.aguardando_desde     := null;
    new.aviso_encerramento   := false;
    new.resolvido_em         := null;
    new.avaliacao            := null;
    new.avaliacao_comentario := null;
    -- o anexo precisa estar na pasta de quem abre o chamado
    if new.anexo_path is not null and split_part(new.anexo_path, '/', 1) <> auth.uid()::text then
      raise exception 'Anexo inválido.';
    end if;
  end if;
  return new;
end $$;

create or replace function comentario_antes_inserir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.criado_em := now();
    new.autor_excluido := null;
    if new.anexo_path is not null and split_part(new.anexo_path, '/', 1) <> auth.uid()::text then
      raise exception 'Anexo inválido.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists comentario_0_antes_inserir on comentarios;
create trigger comentario_0_antes_inserir
  before insert on comentarios
  for each row execute function comentario_antes_inserir();

-- Chat: o anexo precisa estar na pasta "conversa/autor" da própria mensagem
create or replace function mensagem_antes_inserir() returns trigger
language plpgsql as $$
begin
  new.texto := trim(regexp_replace(new.texto, '[\u0000-\u0008\u000B\u000C\u000E-\u001F‪-‮⁦-⁩]', '', 'g'));
  new.criada_em := now();
  new.removida := false;
  new.editada := false;
  if auth.uid() is not null and new.anexo_path is not null
     and new.anexo_path not like new.canal_id::text || '/' || auth.uid()::text || '/%' then
    raise exception 'Anexo inválido.';
  end if;
  return new;
end $$;

-- =====================================================================
-- 5. Central de notificações (sino)
-- =====================================================================
create table if not exists notificacoes (
  id          bigserial primary key,
  usuario_id  uuid not null references profiles (id) on delete cascade,
  tipo        text not null,              -- chamado_novo | chamado_status | chamado_resposta | chamado_atribuido | chamado_avaliado
  titulo      text not null,
  texto       text not null default '',
  link        text,
  chamado_id  bigint references chamados (id) on delete cascade,
  lida        boolean not null default false,
  criada_em   timestamptz not null default now()
);
create index if not exists notificacoes_usuario on notificacoes (usuario_id, id desc);
alter table notificacoes enable row level security;

drop policy if exists "vê as próprias notificações" on notificacoes;
create policy "vê as próprias notificações" on notificacoes for select to authenticated
  using (usuario_id = auth.uid());
-- sem insert/update/delete direto: só pelas funções abaixo

-- Tempo real (o sino atualiza sozinho)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notificacoes') then
    alter publication supabase_realtime add table notificacoes;
  end if;
end $$;

create or replace function marcar_notificacoes_lidas(p_ids bigint[] default null) returns void
language sql security definer set search_path = public as $$
  update notificacoes set lida = true
   where usuario_id = auth.uid() and not lida and (p_ids is null or id = any (p_ids));
$$;

-- Cria uma notificação (uso interno)
create or replace function notificar_usuario(p_usuario uuid, p_tipo text, p_titulo text, p_texto text, p_chamado bigint)
returns void language sql security definer set search_path = public as $$
  insert into notificacoes (usuario_id, tipo, titulo, texto, link, chamado_id)
  select p_usuario, p_tipo, left(p_titulo, 200), left(coalesce(p_texto, ''), 300), '/chamados/' || p_chamado, p_chamado
   where p_usuario is not null
     and exists (select 1 from profiles where id = p_usuario and ativo);
$$;

create or replace function rotulo_status(p text) returns text
language sql immutable as $$
  select case p when 'aberto' then 'Aberto' when 'em_atendimento' then 'Em atendimento'
                when 'aguardando' then 'Aguardando você' when 'resolvido' then 'Resolvido' else p end;
$$;

-- Cada nova etapa do chamado gera aviso para quem participa
create or replace function evento_notificar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c chamados%rowtype;
  v_cat text;
  v_quem text;
  v_ti uuid;
begin
  select * into c from chamados where id = new.chamado_id;
  if not found then return new; end if;
  select nome into v_cat from categorias where id = c.categoria_id;
  select split_part(nome, ' ', 1) into v_quem from profiles where id = new.autor_id;

  if new.tipo = 'criado' then
    perform notificar_usuario(c.solicitante_id, 'chamado_novo', 'Recebemos seu chamado #' || c.protocolo,
      'A equipe de T.I. vai olhar em breve.', c.id);
    for v_ti in select id from profiles where ativo and perfil in ('atendente', 'admin') and id <> c.solicitante_id loop
      perform notificar_usuario(v_ti, 'chamado_novo',
        'Novo chamado #' || c.protocolo || case when c.prioridade = 'alta' then ' (urgente)' else '' end,
        coalesce((select split_part(nome, ' ', 1) from profiles where id = c.solicitante_id), 'Alguém') || ' · ' || coalesce(v_cat, '') || ': ' || left(c.descricao, 120), c.id);
    end loop;

  elsif new.tipo = 'status' then
    if new.autor_id is distinct from c.solicitante_id then
      perform notificar_usuario(c.solicitante_id, 'chamado_status',
        'Chamado #' || c.protocolo || ': ' || rotulo_status(new.para),
        case new.para
          when 'em_atendimento' then 'A equipe de T.I. já está cuidando do seu pedido.'
          when 'aguardando' then 'Precisamos de uma informação sua para continuar.'
          when 'resolvido' then 'Seu pedido foi resolvido. Conte como foi o atendimento.'
          else 'Seu pedido voltou para a fila.' end, c.id);
    end if;
    if c.responsavel_id is not null and new.autor_id is distinct from c.responsavel_id then
      perform notificar_usuario(c.responsavel_id, 'chamado_status',
        'Chamado #' || c.protocolo || ': ' || replace(rotulo_status(new.para), 'você', 'solicitante'),
        coalesce(v_quem, 'Sistema') || ' mudou o status.', c.id);
    end if;

  elsif new.tipo = 'responsavel' and new.para is not null then
    if new.para::uuid is distinct from new.autor_id then
      perform notificar_usuario(new.para::uuid, 'chamado_atribuido', 'Chamado #' || c.protocolo || ' atribuído a você',
        coalesce(v_cat, '') || ': ' || left(c.descricao, 120), c.id);
    end if;
    perform notificar_usuario(c.solicitante_id, 'chamado_status', 'Chamado #' || c.protocolo || ': responsável definido',
      coalesce((select nome from profiles where id = new.para::uuid), 'A T.I.') || ' vai cuidar do seu pedido.', c.id);

  elsif new.tipo = 'avaliado' and c.responsavel_id is not null then
    perform notificar_usuario(c.responsavel_id, 'chamado_avaliado', 'Chamado #' || c.protocolo || ' foi avaliado',
      case new.para when '3' then 'Avaliação: ótimo' when '2' then 'Avaliação: bom' else 'Avaliação: ruim' end, c.id);
  end if;
  return new;
end $$;

drop trigger if exists evento_notificar on chamado_eventos;
create trigger evento_notificar
  after insert on chamado_eventos
  for each row execute function evento_notificar();

-- Nova mensagem na conversa do chamado
create or replace function comentario_notificar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c chamados%rowtype;
  v_quem text;
  v_ti uuid;
  v_trecho text := left(new.texto, 160);
begin
  select * into c from chamados where id = new.chamado_id;
  if not found then return new; end if;
  select split_part(nome, ' ', 1) into v_quem from profiles where id = new.autor_id;

  if new.interno then
    if c.responsavel_id is not null and new.autor_id is distinct from c.responsavel_id then
      perform notificar_usuario(c.responsavel_id, 'chamado_resposta', 'Nota interna em #' || c.protocolo,
        coalesce(v_quem, 'T.I.') || ': ' || v_trecho, c.id);
    end if;
  elsif new.autor_id is not null and new.autor_id = c.solicitante_id then
    if c.responsavel_id is not null then
      perform notificar_usuario(c.responsavel_id, 'chamado_resposta', 'Nova resposta em #' || c.protocolo,
        coalesce(v_quem, 'Solicitante') || ': ' || v_trecho, c.id);
    else
      for v_ti in select id from profiles where ativo and perfil in ('atendente', 'admin') and id <> c.solicitante_id loop
        perform notificar_usuario(v_ti, 'chamado_resposta', 'Nova resposta em #' || c.protocolo,
          coalesce(v_quem, 'Solicitante') || ': ' || v_trecho, c.id);
      end loop;
    end if;
  else
    perform notificar_usuario(c.solicitante_id, 'chamado_resposta', 'Nova mensagem no chamado #' || c.protocolo,
      coalesce(v_quem, 'ELO') || ': ' || v_trecho, c.id);
    if c.responsavel_id is not null and new.autor_id is distinct from c.responsavel_id and new.autor_id is not null then
      perform notificar_usuario(c.responsavel_id, 'chamado_resposta', 'Nova mensagem em #' || c.protocolo,
        coalesce(v_quem, 'T.I.') || ': ' || v_trecho, c.id);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists comentario_notificar on comentarios;
create trigger comentario_notificar
  after insert on comentarios
  for each row execute function comentario_notificar();

-- Limpeza: avisos com mais de 90 dias (rodar 1x por dia com pg_cron, junto com a retenção do chat)
create or replace function limpar_notificacoes() returns void
language sql security definer set search_path = public as $$
  delete from notificacoes where criada_em < now() - interval '90 days';
$$;

-- =====================================================================
-- 6. Quem pode chamar cada função pela API
-- =====================================================================
-- Ninguém sem login chama nada; quem tem login chama só o que o site usa
-- (e as funções usadas nas regras de acesso).
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- Rotinas de manutenção: só o próprio banco
revoke execute on function encerrar_chamados_sem_resposta() from authenticated;
revoke execute on function aplicar_retencao_chat() from authenticated;
revoke execute on function sincronizar_canais_padrao(uuid) from authenticated;
revoke execute on function aplicar_cadastro_previo(text) from authenticated;
revoke execute on function notificar_usuario(uuid, text, text, text, bigint) from authenticated;
revoke execute on function limpar_notificacoes() from authenticated;

-- Tabelas novas: só quem tem login
revoke all on notificacoes from anon;

notify pgrst, 'reload schema';


-- 0015 · Chat: responder, apagar até 5 min, push e notas com alarme (v19)
-- =====================================================================
-- v19 · Chat: responder mensagem, apagar só a própria (até 5 min),
--       notificações push (mesmo com o ELO fechado) e notas com alarme
-- Pode rodar de novo sem problema.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Responder a uma mensagem específica
-- ---------------------------------------------------------------------
-- A coluna mensagens.resposta_a já existe desde a criação do chat.
create or replace function mensagem_antes_inserir() returns trigger
language plpgsql as $$
begin
  new.texto := trim(regexp_replace(new.texto, '[\u0000-\u0008\u000B\u000C\u000E-\u001F‪-‮⁦-⁩]', '', 'g'));
  new.criada_em := now();
  new.removida := false;
  new.editada := false;
  -- só dá para responder a uma mensagem da mesma conversa
  if new.resposta_a is not null
     and not exists (select 1 from mensagens m where m.id = new.resposta_a and m.canal_id = new.canal_id) then
    new.resposta_a := null;
  end if;
  return new;
end $$;

drop policy if exists "envia mensagem onde pode postar" on mensagens;
create policy "envia mensagem onde pode postar" on mensagens for insert to authenticated
  with check (autor_id = auth.uid() and pode_postar(canal_id));

-- ---------------------------------------------------------------------
-- 2. Apagar mensagem: só quem escreveu, e só nos primeiros 5 minutos.
--    Ninguém (nem administrador ou moderador) apaga mensagem de outra pessoa.
-- ---------------------------------------------------------------------
create or replace function remover_mensagem(p_mensagem bigint, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v mensagens%rowtype;
begin
  select * into v from mensagens where id = p_mensagem;
  if not found or not sou_membro(v.canal_id) then raise exception 'Mensagem não encontrada.'; end if;
  if v.autor_id is distinct from auth.uid() then
    raise exception 'Você só pode apagar as suas próprias mensagens.';
  end if;
  if v.removida then return; end if;
  if v.criada_em < now() - interval '5 minutes' then
    raise exception 'Passaram mais de 5 minutos: esta mensagem ficou permanente e não pode mais ser apagada.';
  end if;
  update mensagens set removida = true, texto = '', anexo_path = null, anexo_nome = null where id = v.id;
end $$;

-- ---------------------------------------------------------------------
-- 3. Notificações push (aparecem mesmo com o ELO fechado)
-- ---------------------------------------------------------------------
create extension if not exists pg_net;

-- Configuração do envio (só o banco lê; ninguém pelo site)
create table if not exists push_config (
  id            int primary key default 1 check (id = 1),
  url_funcao    text,     -- ex.: https://abcdxyz.supabase.co/functions/v1/push
  segredo       text,     -- mesma senha do segredo PUSH_SEGREDO da função
  chave_publica text      -- chave pública VAPID (pode ser vista por todos)
);
insert into push_config (id) values (1) on conflict (id) do nothing;
alter table push_config enable row level security;
revoke all on push_config from anon, authenticated;

-- Cada navegador/celular em que a pessoa ativou os avisos
create table if not exists push_inscricoes (
  id          bigserial primary key,
  usuario_id  uuid not null references profiles (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  navegador   text,
  criada_em   timestamptz not null default now()
);
create index if not exists push_inscricoes_usuario on push_inscricoes (usuario_id);
alter table push_inscricoes enable row level security;
revoke all on push_inscricoes from anon, authenticated;
-- sem acesso direto: só pelas funções abaixo

create or replace function chave_push_publica() returns text
language sql stable security definer set search_path = public as $$
  select chave_publica from push_config where id = 1 and url_funcao is not null and segredo is not null;
$$;

create or replace function salvar_inscricao_push(p_endpoint text, p_p256dh text, p_auth text, p_navegador text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sua sessão expirou. Entre de novo, por favor.'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 or char_length(p_p256dh) > 200 or char_length(p_auth) > 100 then
    raise exception 'Inscrição de avisos inválida.';
  end if;
  -- o mesmo navegador passa a ser de quem entrou por último (computador compartilhado)
  insert into push_inscricoes (usuario_id, endpoint, p256dh, auth, navegador)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_navegador, 200))
  on conflict (endpoint) do update
    set usuario_id = excluded.usuario_id, p256dh = excluded.p256dh, auth = excluded.auth,
        navegador = excluded.navegador, criada_em = now();
end $$;

create or replace function remover_inscricao_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_inscricoes where endpoint = p_endpoint and usuario_id = auth.uid();
$$;

-- Pede para a função "push" enviar os avisos (não trava nem desfaz nada se falhar)
create or replace function pedir_push(p_dados jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c push_config%rowtype;
begin
  select * into c from push_config where id = 1;
  if c.url_funcao is null or c.segredo is null then return; end if;
  perform net.http_post(
    url := c.url_funcao,
    body := p_dados,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-elo-segredo', c.segredo),
    timeout_milliseconds := 10000
  );
exception when others then
  raise warning 'push não enviado: %', sqlerrm;
end $$;

-- Mensagem nova no chat
create or replace function mensagem_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pedir_push(jsonb_build_object('tipo', 'mensagem', 'id', new.id));
  return new;
end $$;
drop trigger if exists mensagem_push on mensagens;
create trigger mensagem_push after insert on mensagens
  for each row execute function mensagem_push();

-- Nova etapa de chamado (sino)
create or replace function notificacao_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pedir_push(jsonb_build_object('tipo', 'notificacao', 'id', new.id));
  return new;
end $$;
drop trigger if exists notificacao_push on notificacoes;
create trigger notificacao_push after insert on notificacoes
  for each row execute function notificacao_push();

-- ---------------------------------------------------------------------
-- 4. Notas com alarme (Comunicação → conversa individual)
--    Cada nota é só de quem escreveu.
-- ---------------------------------------------------------------------
create table if not exists notas_chat (
  id               bigserial primary key,
  canal_id         bigint not null references canais (id) on delete cascade,
  autor_id         uuid not null default auth.uid() references profiles (id) on delete cascade,
  texto            text not null check (char_length(trim(texto)) between 1 and 2000),
  alarme_em        timestamptz,              -- prazo: quando o alarme toca (vazio = sem alarme)
  concluida        boolean not null default false,
  alarme_visto_em  timestamptz,              -- a pessoa fechou o alarme
  push_enviado_em  timestamptz,              -- o servidor já mandou o aviso
  criada_em        timestamptz not null default now(),
  atualizada_em    timestamptz not null default now()
);
create index if not exists notas_chat_autor on notas_chat (autor_id, canal_id);
create index if not exists notas_chat_alarme on notas_chat (alarme_em) where not concluida and push_enviado_em is null;
alter table notas_chat enable row level security;

drop policy if exists "vê as próprias notas" on notas_chat;
create policy "vê as próprias notas" on notas_chat for select to authenticated
  using (autor_id = auth.uid());
drop policy if exists "cria nota nas suas conversas" on notas_chat;
create policy "cria nota nas suas conversas" on notas_chat for insert to authenticated
  with check (autor_id = auth.uid() and sou_membro(canal_id));
drop policy if exists "altera as próprias notas" on notas_chat;
create policy "altera as próprias notas" on notas_chat for update to authenticated
  using (autor_id = auth.uid()) with check (autor_id = auth.uid());
drop policy if exists "apaga as próprias notas" on notas_chat;
create policy "apaga as próprias notas" on notas_chat for delete to authenticated
  using (autor_id = auth.uid());

revoke all on notas_chat from anon;
revoke insert, update on notas_chat from authenticated;
grant select, delete on notas_chat to authenticated;
grant insert (canal_id, texto, alarme_em) on notas_chat to authenticated;
grant update (texto, alarme_em, concluida, alarme_visto_em) on notas_chat to authenticated;
grant usage on sequence notas_chat_id_seq to authenticated;

create or replace function nota_antes_salvar() returns trigger
language plpgsql as $$
begin
  new.texto := trim(new.texto);
  new.atualizada_em := now();
  if tg_op = 'INSERT' then
    new.criada_em := now();
    new.concluida := false;
    new.alarme_visto_em := null;
    new.push_enviado_em := null;
  elsif new.alarme_em is distinct from old.alarme_em then
    -- prazo mudou (ou adiou): o alarme vale de novo
    new.alarme_visto_em := null;
    new.push_enviado_em := null;
  end if;
  return new;
end $$;
drop trigger if exists nota_antes_salvar on notas_chat;
create trigger nota_antes_salvar before insert or update on notas_chat
  for each row execute function nota_antes_salvar();

-- Roda a cada minuto (pg_cron): manda o aviso dos alarmes que chegaram na hora
create or replace function disparar_alarmes_notas() returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_qtd int := 0;
begin
  for r in
    update notas_chat set push_enviado_em = now()
     where alarme_em <= now() and alarme_em > now() - interval '1 day'
       and not concluida and push_enviado_em is null and alarme_visto_em is null
    returning id
  loop
    perform pedir_push(jsonb_build_object('tipo', 'nota', 'id', r.id));
    v_qtd := v_qtd + 1;
  end loop;
  return v_qtd;
end $$;

revoke execute on function disparar_alarmes_notas() from public, anon, authenticated;
revoke execute on function pedir_push(jsonb) from public, anon, authenticated;
revoke execute on function mensagem_push() from public, anon, authenticated;
revoke execute on function notificacao_push() from public, anon, authenticated;
revoke execute on function chave_push_publica() from public, anon;
revoke execute on function salvar_inscricao_push(text, text, text, text) from public, anon;
revoke execute on function remover_inscricao_push(text) from public, anon;
grant execute on function chave_push_publica() to authenticated;
grant execute on function salvar_inscricao_push(text, text, text, text) to authenticated;
grant execute on function remover_inscricao_push(text) to authenticated;

-- Agenda o alarme a cada minuto (se o pg_cron estiver ativo)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'alarmes-notas';
    perform cron.schedule('alarmes-notas', '* * * * *', 'select disparar_alarmes_notas()');
  else
    raise notice 'pg_cron não está ativo: ative em Database → Extensions e rode este arquivo de novo para os alarmes chegarem com o ELO fechado.';
  end if;
end $$;

notify pgrst, 'reload schema';


-- 0016 · Mensagens de voz (áudio) nas conversas privadas (v20)
-- Pode rodar quantas vezes quiser. Rode depois da v19.
-- Emojis não precisam de nada no banco (são texto comum).

-- =====================================================================
-- 1. Pasta de anexos do chat aceita áudio
-- =====================================================================
-- WebM/Ogg (Chrome, Edge, Firefox) e MP4/M4A (Safari, iPhone). Limite continua 10 MB.
-- Só a pasta "chat" muda: os anexos dos chamados (pasta "anexos") continuam sem áudio.
update storage.buckets
   set allowed_mime_types = array[
     'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
     'application/vnd.ms-excel',
     'text/csv',
     'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac']
 where id = 'chat';

-- =====================================================================
-- 2. Áudio só em conversa privada (direta)
-- =====================================================================
create or replace function eh_conversa_direta(p_canal bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from canais where id = p_canal and tipo = 'direto');
$$;

-- Mensagem com áudio: só em conversa direta
drop policy if exists "envia mensagem onde pode postar" on mensagens;
create policy "envia mensagem onde pode postar" on mensagens for insert to authenticated
  with check (autor_id = auth.uid() and pode_postar(canal_id)
              and (coalesce(anexo_tipo, '') not like 'audio/%' or eh_conversa_direta(canal_id)));

-- Arquivo de áudio: só na pasta de uma conversa direta
drop policy if exists "chat: envia anexo em conversa que participa" on storage.objects;
create policy "chat: envia anexo em conversa que participa" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and (storage.foldername(name))[2] = auth.uid()::text
              and pode_postar(((storage.foldername(name))[1])::bigint)
              and (lower(name) !~ '\.(webm|ogg|m4a|mp4|mp3|aac)$'
                   or eh_conversa_direta(((storage.foldername(name))[1])::bigint)));

notify pgrst, 'reload schema';


-- 0017 · Chamar a atenção, editar mensagem, materiais do Conhecimento e foto de perfil (v21)
-- Pode rodar quantas vezes quiser. Rode depois da v20 e ANTES de subir o site novo.

-- =====================================================================
-- 1. Chamar a atenção (a tela da outra pessoa treme, como no MSN)
-- =====================================================================
-- É uma mensagem comum, marcada com "chamada". Por isso conta como não lida
-- e gera o aviso push sem precisar mexer na função "push".
alter table mensagens add column if not exists chamada boolean not null default false;

create or replace function mensagem_antes_inserir() returns trigger
language plpgsql as $$
begin
  new.texto := trim(regexp_replace(new.texto, '[\u0000-\u0008\u000B\u000C\u000E-\u001F\u202A-\u202E\u2066-\u2069]', '', 'g'));
  new.criada_em := now();
  new.removida := false;
  new.editada := false;
  -- só dá para responder a uma mensagem da mesma conversa
  if new.resposta_a is not null
     and not exists (select 1 from mensagens m where m.id = new.resposta_a and m.canal_id = new.canal_id) then
    new.resposta_a := null;
  end if;
  -- o anexo precisa estar na pasta "conversa/autor" da própria mensagem
  -- (regra da v18 que tinha saído sem querer na v19)
  if auth.uid() is not null and new.anexo_path is not null
     and new.anexo_path not like new.canal_id::text || '/' || auth.uid()::text || '/%' then
    raise exception 'Anexo inválido.';
  end if;
  -- chamar a atenção: só em conversa direta, com texto fixo e uma vez a cada 30 segundos
  if new.chamada then
    if not eh_conversa_direta(new.canal_id) then
      raise exception 'Só dá para chamar a atenção em conversas diretas.';
    end if;
    if exists (select 1 from mensagens m
                where m.canal_id = new.canal_id and m.autor_id = new.autor_id and m.chamada
                  and m.criada_em > now() - interval '30 seconds') then
      raise exception 'Você acabou de chamar a atenção. Espere 30 segundos para chamar de novo.';
    end if;
    new.texto := '🔔 Chamou a atenção';
    new.resposta_a := null;
    new.anexo_path := null; new.anexo_nome := null; new.anexo_tipo := null; new.anexo_tamanho := null;
  end if;
  return new;
end $$;

-- =====================================================================
-- 2. Editar mensagem (no lugar de apagar): só a própria, até 5 minutos
-- =====================================================================
create or replace function editar_mensagem(p_mensagem bigint, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare v mensagens%rowtype; v_texto text;
begin
  select * into v from mensagens where id = p_mensagem for update;
  if not found or not sou_membro(v.canal_id) then raise exception 'Mensagem não encontrada.'; end if;
  if v.autor_id is distinct from auth.uid() then
    raise exception 'Você só pode editar as suas próprias mensagens.';
  end if;
  if v.removida or v.chamada or coalesce(v.anexo_tipo, '') like 'audio/%' then
    raise exception 'Esta mensagem não pode ser editada.';
  end if;
  if not pode_postar(v.canal_id) then raise exception 'Você não pode mais escrever nesta conversa.'; end if;
  if v.criada_em < now() - interval '5 minutes' then
    raise exception 'Passaram mais de 5 minutos: esta mensagem não pode mais ser editada.';
  end if;
  v_texto := trim(regexp_replace(coalesce(p_texto, ''), '[\u0000-\u0008\u000B\u000C\u000E-\u001F\u202A-\u202E\u2066-\u2069]', '', 'g'));
  if v_texto = '' and v.anexo_path is null then raise exception 'A mensagem não pode ficar vazia.'; end if;
  if char_length(v_texto) > 4000 then raise exception 'A mensagem ficou grande demais (máximo 4000 letras).'; end if;
  if v_texto = v.texto then return; end if;
  update mensagens set texto = v_texto, editada = true where id = v.id;
end $$;
revoke all on function editar_mensagem(bigint, text) from public, anon;
grant execute on function editar_mensagem(bigint, text) to authenticated;

-- Apagar deixa de existir (as mensagens já apagadas continuam como estão)
drop function if exists remover_mensagem(bigint, text);

-- =====================================================================
-- 3. Materiais do Conhecimento (manuais, apresentações e vídeos)
-- =====================================================================
create or replace function sou_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p left join setores s on s.id = p.setor_id
                  where p.id = auth.uid() and p.ativo
                    and (p.gestor or s.nome = 'Diretoria' or p.perfil in ('atendente', 'admin')));
$$;

create table if not exists materiais (
  id              bigserial primary key,
  titulo          text not null check (char_length(trim(titulo)) between 1 and 120),
  descricao       text not null default '' check (char_length(descricao) <= 500),
  arquivo_path    text not null unique,
  arquivo_nome    text not null,
  arquivo_tipo    text not null check (arquivo_tipo in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm')),
  arquivo_tamanho bigint not null default 0,
  publico         text not null default 'todos' check (publico in ('todos', 'gestores')),  -- quem vê
  publicado       boolean not null default true,                                            -- false = rascunho (só a T.I.)
  criado_por      uuid default auth.uid() references profiles (id) on delete set null,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
alter table materiais enable row level security;
revoke all on materiais from anon;

create or replace function materiais_carimbar() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists materiais_carimbar on materiais;
create trigger materiais_carimbar before update of titulo, descricao, arquivo_path, publico, publicado on materiais
  for each row execute function materiais_carimbar();

drop policy if exists "vê os materiais publicados para o seu perfil" on materiais;
create policy "vê os materiais publicados para o seu perfil" on materiais for select to authenticated
  using (is_staff() or (publicado and sou_ativo() and (publico = 'todos' or sou_gestor())));
drop policy if exists "T.I. gerencia materiais" on materiais;
create policy "T.I. gerencia materiais" on materiais for all to authenticated
  using (is_staff()) with check (is_staff());

-- Pasta dos arquivos: privada. 50 MB é o máximo por arquivo no plano gratuito do Supabase.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materiais', 'materiais', false, 52428800,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;

create or replace function pode_ver_material(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() or exists (
    select 1 from materiais m
     where m.arquivo_path = p_path and m.publicado and sou_ativo()
       and (m.publico = 'todos' or sou_gestor()));
$$;

drop policy if exists "materiais: vê o que está publicado para o seu perfil" on storage.objects;
create policy "materiais: vê o que está publicado para o seu perfil" on storage.objects for select to authenticated
  using (bucket_id = 'materiais' and pode_ver_material(name));
drop policy if exists "materiais: T.I. envia" on storage.objects;
create policy "materiais: T.I. envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'materiais' and is_staff());
drop policy if exists "materiais: T.I. apaga" on storage.objects;
create policy "materiais: T.I. apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'materiais' and is_staff());

-- =====================================================================
-- 4. Foto de perfil ou avatar
-- =====================================================================
-- foto: vazio = iniciais · 'avatar:<nome>' = banco de avatares · 'foto:<caminho>' = foto enviada
alter table profiles add column if not exists foto text;

create or replace function definir_foto(p_foto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not sou_ativo() then raise exception 'Sua sessão expirou. Entre de novo, por favor.'; end if;
  if p_foto is not null
     and p_foto !~ '^avatar:[a-z0-9-]{1,40}$'
     and p_foto !~ ('^foto:' || auth.uid()::text || '/[A-Za-z0-9._-]{1,80}$') then
    raise exception 'Foto inválida.';
  end if;
  update profiles set foto = p_foto where id = auth.uid();
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('perfis', 'perfis', false, 1048576, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "perfis: quem está ativo vê as fotos" on storage.objects;
create policy "perfis: quem está ativo vê as fotos" on storage.objects for select to authenticated
  using (bucket_id = 'perfis' and sou_ativo());
drop policy if exists "perfis: cada um envia a sua foto" on storage.objects;
create policy "perfis: cada um envia a sua foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'perfis' and (storage.foldername(name))[1] = auth.uid()::text and sou_ativo());
drop policy if exists "perfis: cada um apaga a sua foto" on storage.objects;
create policy "perfis: cada um apaga a sua foto" on storage.objects for delete to authenticated
  using (bucket_id = 'perfis' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));

-- ---------- Quem pode chamar as funções novas ----------
revoke execute on function sou_gestor(), pode_ver_material(text), definir_foto(text), materiais_carimbar() from public, anon;
grant execute on function sou_gestor(), pode_ver_material(text), definir_foto(text) to authenticated;

notify pgrst, 'reload schema';
