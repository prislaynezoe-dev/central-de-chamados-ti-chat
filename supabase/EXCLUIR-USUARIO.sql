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
