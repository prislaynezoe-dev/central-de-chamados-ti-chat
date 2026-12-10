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
