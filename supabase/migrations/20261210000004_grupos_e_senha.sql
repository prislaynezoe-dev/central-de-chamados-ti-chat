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
