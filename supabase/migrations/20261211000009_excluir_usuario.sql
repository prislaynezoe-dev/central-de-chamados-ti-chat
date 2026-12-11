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
