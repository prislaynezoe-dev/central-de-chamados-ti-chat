-- =====================================================================
-- ATUALIZAÇÃO V14: cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mesmo que já tenha rodado antes.
-- =====================================================================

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
