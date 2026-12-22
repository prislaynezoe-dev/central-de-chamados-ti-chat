-- =====================================================================
-- ELO · Atualização v21. Cole tudo no SQL Editor do Supabase e clique em Run.
-- Rode ANTES de subir os arquivos do site no GitHub.
-- =====================================================================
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
