-- =====================================================================
-- ATUALIZAÇÃO ÚNICA: cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Junta as atualizações 0004 a 0008 (grupos, senha, gestores, perfis, canais e Gerenciar).
-- Pode rodar mesmo que você já tenha rodado alguma delas antes.
-- =====================================================================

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

-- >>>>>>>>>> CONFERÊNCIA (o resultado aparece embaixo, em "Results")
select
  (select count(*) from pg_proc where proname = 'salvar_grupo')          as salvar_grupo_versoes,  -- deve ser 1
  (select count(*) from pg_proc where proname = 'canais_gerenciaveis')   as lista_canais_ok,       -- deve ser 1
  (select count(*) from profiles where perfil = 'admin')                 as pessoas_ti,
  (select count(*) from profiles where gestor)                           as pessoas_gestao;
