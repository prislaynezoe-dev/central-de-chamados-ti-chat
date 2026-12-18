-- =====================================================================
-- ATUALIZAÇÃO v19 · Chat: responder mensagem, apagar só a própria (até 5 min),
--                   notificações push e notas com alarme
-- Rode DEPOIS da atualização v18.
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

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
