-- =====================================================================
-- Cadastro prévio dos colaboradores (planilha)
-- A T.I. importa a lista de pessoas com setor, ramal, equipamento e perfil.
-- No primeiro login (Microsoft ou e-mail) a pessoa já entra com tudo certo.
-- Se a pessoa já tiver entrado antes, os dados são aplicados na hora da importação.
-- =====================================================================
create table if not exists cadastro_previo (
  email        text primary key,
  nome         text,
  setor        text,             -- nome exato do setor: Fiscal, Contábil, Pessoal/DP, Financeiro, Atendimento, Diretoria, T.I.
  perfil       text not null default 'colaborador' check (perfil in ('colaborador', 'atendente', 'admin')),
  ramal        text,
  equipamento  text,
  moderador_chat boolean not null default false,
  aplicado_em  timestamptz
);
alter table cadastro_previo enable row level security;
create policy "admin gerencia cadastro prévio" on cadastro_previo for all to authenticated
  using (is_admin()) with check (is_admin());

-- Normaliza e-mail e confere o setor antes de gravar (erro claro se o setor não existir)
create or replace function cadastro_previo_normalizar() returns trigger
language plpgsql as $$
begin
  new.email := lower(trim(new.email));
  new.setor := nullif(trim(new.setor), '');
  new.perfil := lower(coalesce(nullif(trim(new.perfil), ''), 'colaborador'));
  if new.setor is not null and not exists (select 1 from setores where lower(nome) = lower(new.setor)) then
    raise exception 'Setor "%" não existe (linha de %). Use: %', new.setor, new.email,
      (select string_agg(nome, ', ' order by nome) from setores);
  end if;
  return new;
end $$;

drop trigger if exists cadastro_previo_normalizar on cadastro_previo;
create trigger cadastro_previo_normalizar
  before insert or update on cadastro_previo
  for each row execute function cadastro_previo_normalizar();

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
    pode_moderar = c.moderador_chat
  where lower(p.email) = c.email;
  if found then
    update cadastro_previo set aplicado_em = now() where email = c.email;
  end if;
end $$;

-- Ao importar/alterar a planilha: aplica em quem já entrou
create or replace function cadastro_previo_aplicar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform aplicar_cadastro_previo(new.email);
  return null;
end $$;

drop trigger if exists cadastro_previo_aplicar on cadastro_previo;
create trigger cadastro_previo_aplicar
  after insert or update of nome, setor, perfil, ramal, equipamento, moderador_chat on cadastro_previo
  for each row execute function cadastro_previo_aplicar();

-- No primeiro login: cria o perfil (como antes) e aplica o cadastro prévio
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, nome, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    lower(new.email)
  )
  on conflict (id) do nothing;
  perform aplicar_cadastro_previo(new.email);
  return new;
end $$;
