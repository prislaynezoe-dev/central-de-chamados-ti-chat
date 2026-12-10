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
