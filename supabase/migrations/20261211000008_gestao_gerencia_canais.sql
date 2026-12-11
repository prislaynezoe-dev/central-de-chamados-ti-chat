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
