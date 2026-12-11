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
