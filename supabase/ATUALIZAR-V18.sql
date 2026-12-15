-- =====================================================================
-- ATUALIZAÇÃO v18 · Notificações (sino e aviso na tela), anexos Excel e segurança
-- Rode DEPOIS das atualizações v14, v15, v16 e v17.
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================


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
