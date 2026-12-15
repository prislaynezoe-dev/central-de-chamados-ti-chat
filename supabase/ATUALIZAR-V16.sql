-- =====================================================================
-- ATUALIZAÇÃO V16 (prazo em horário comercial): cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- =====================================================================
-- 0012 · Prazo (SLA) contado só em horário comercial
--  - expediente_config: dias da semana, horário, almoço e fuso (1 linha só)
--  - feriados: dias sem expediente (nacionais já vêm cadastrados)
--  - O prazo de cada chamado novo passa a somar horas ÚTEIS
--  - Ao sair de "Aguardando solicitante", o prazo é empurrado pelo
--    tempo útil que ficou pausado
-- Configuração pela tela: perfil T.I. → Prazos.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- ---------- Tabelas ----------
create table if not exists expediente_config (
  id             smallint primary key default 1 check (id = 1),
  ativo          boolean  not null default true,                -- false = prazo corrido 24h (como antes)
  fuso           text     not null default 'America/Sao_Paulo',
  dias           smallint[] not null default '{1,2,3,4,5}',     -- 1 = segunda … 7 = domingo
  inicio         time     not null default '08:00',
  fim            time     not null default '18:00',
  almoco_inicio  time              default '12:00',             -- vazio = sem pausa de almoço
  almoco_fim     time              default '13:00',
  atualizado_em  timestamptz not null default now(),
  constraint expediente_horario_ok check (fim > inicio),
  constraint expediente_almoco_par check ((almoco_inicio is null) = (almoco_fim is null)),
  constraint expediente_almoco_ok check (almoco_inicio is null
    or (almoco_inicio > inicio and almoco_fim > almoco_inicio and almoco_fim < fim)),
  constraint expediente_dias_ok check (dias <@ '{1,2,3,4,5,6,7}'::smallint[])
);
insert into expediente_config default values on conflict (id) do nothing;

create table if not exists feriados (
  data      date primary key,
  descricao text not null default ''
);

-- Feriados nacionais (2026–2027). Carnaval entra como folga (ponto facultativo).
-- Feriados estaduais e municipais: cadastre pela tela Prazos.
insert into feriados (data, descricao) values
  ('2026-12-25', 'Natal'),
  ('2027-01-01', 'Confraternização Universal'),
  ('2027-02-08', 'Carnaval'),
  ('2027-02-09', 'Carnaval'),
  ('2027-03-26', 'Sexta-feira Santa'),
  ('2027-04-21', 'Tiradentes'),
  ('2027-05-01', 'Dia do Trabalho'),
  ('2027-05-27', 'Corpus Christi'),
  ('2027-09-07', 'Independência do Brasil'),
  ('2027-10-12', 'Nossa Senhora Aparecida'),
  ('2027-11-02', 'Finados'),
  ('2027-11-15', 'Proclamação da República'),
  ('2027-11-20', 'Dia Nacional de Zumbi e da Consciência Negra'),
  ('2027-12-25', 'Natal')
on conflict (data) do nothing;

-- ---------- Funções de cálculo ----------

-- Faixas de trabalho de um dia (vazio se for folga ou feriado)
create or replace function expediente_janelas(c expediente_config, d date)
returns table (ini timestamptz, fim timestamptz)
language plpgsql stable set search_path = public as $$
begin
  if not (extract(isodow from d)::smallint = any (c.dias)) then return; end if;
  if exists (select 1 from feriados f where f.data = d) then return; end if;
  if c.almoco_inicio is null then
    return query select (d + c.inicio) at time zone c.fuso, (d + c.fim) at time zone c.fuso;
  else
    return query select (d + c.inicio) at time zone c.fuso, (d + c.almoco_inicio) at time zone c.fuso
      union all  select (d + c.almoco_fim) at time zone c.fuso, (d + c.fim) at time zone c.fuso;
  end if;
end $$;

-- Soma N minutos úteis a partir de um instante
create or replace function somar_minutos_uteis(p_inicio timestamptz, p_minutos int)
returns timestamptz language plpgsql stable set search_path = public as $$
declare
  c expediente_config;
  v_resto double precision := greatest(p_minutos, 0) * 60.0;   -- em segundos
  d date;
  j record;
  a timestamptz;
  v_dur double precision;
begin
  select * into c from expediente_config where id = 1;
  if not found or not c.ativo or cardinality(c.dias) = 0 or p_minutos <= 0 then
    return p_inicio + make_interval(mins => greatest(p_minutos, 0));
  end if;

  d := (p_inicio at time zone c.fuso)::date;
  for i in 1 .. 3660 loop            -- proteção: no máximo ~10 anos de calendário
    for j in select * from expediente_janelas(c, d) order by 1 loop
      a := greatest(p_inicio, j.ini);
      if j.fim > a then
        v_dur := extract(epoch from j.fim - a);
        if v_dur >= v_resto then
          return a + make_interval(secs => v_resto);
        end if;
        v_resto := v_resto - v_dur;
      end if;
    end loop;
    d := d + 1;
  end loop;
  return p_inicio + make_interval(mins => p_minutos);   -- não deve chegar aqui
end $$;

-- Minutos úteis entre dois instantes
create or replace function minutos_uteis_entre(p_de timestamptz, p_ate timestamptz)
returns int language plpgsql stable set search_path = public as $$
declare
  c expediente_config;
  d date;
  j record;
  v_seg double precision := 0;
begin
  if p_ate <= p_de then return 0; end if;
  select * into c from expediente_config where id = 1;
  if not found or not c.ativo or cardinality(c.dias) = 0 then
    return round(extract(epoch from p_ate - p_de) / 60)::int;
  end if;

  d := (p_de at time zone c.fuso)::date;
  while d <= (p_ate at time zone c.fuso)::date loop
    for j in select * from expediente_janelas(c, d) loop
      if least(j.fim, p_ate) > greatest(j.ini, p_de) then
        v_seg := v_seg + extract(epoch from least(j.fim, p_ate) - greatest(j.ini, p_de));
      end if;
    end loop;
    d := d + 1;
  end loop;
  return round(v_seg / 60)::int;
end $$;

-- ---------- Chamado novo: prazo em horas úteis ----------
create or replace function chamado_antes_inserir() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ano int := extract(year from now() at time zone 'America/Sao_Paulo');
  v_num int;
  v_sla int;
  v_horas int;
begin
  insert into protocolo_seq (ano, ultimo) values (v_ano, 1)
  on conflict (ano) do update set ultimo = protocolo_seq.ultimo + 1
  returning ultimo into v_num;

  new.protocolo := v_ano || '-' || lpad(v_num::text, 4, '0');

  -- Regra: "Estou parado" sobe automaticamente para prioridade alta
  new.prioridade := case new.urgencia
    when 'parado' then 'alta'
    when 'atrapalha' then 'media'
    else 'baixa' end;

  select sla_horas into v_sla from categorias where id = new.categoria_id;
  v_sla := coalesce(v_sla, 24);
  v_horas := case new.prioridade
    when 'alta' then greatest(1, v_sla / 4)
    when 'media' then v_sla
    else v_sla * 2 end;
  -- Conta só horário comercial (configurável em Prazos)
  new.prazo_em := somar_minutos_uteis(new.criado_em, v_horas * 60);

  new.status := 'aberto';
  new.atualizado_em := now();
  -- Só a T.I. escolhe o responsável
  if auth.uid() is not null and not is_staff() then
    new.responsavel_id := null;
  end if;
  return new;
end $$;

-- ---------- Ao atualizar: + pausa do prazo enquanto aguarda o solicitante ----------
create or replace function chamado_ao_atualizar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now();

  if new.status is distinct from old.status then
    -- Saiu de "Aguardando solicitante" (sem ser para resolvido): o prazo anda
    -- para frente o mesmo tempo útil que ficou parado
    if old.status = 'aguardando' and new.status <> 'resolvido'
       and old.aguardando_desde is not null and new.prazo_em is not null then
      new.prazo_em := somar_minutos_uteis(new.prazo_em, minutos_uteis_entre(old.aguardando_desde, now()));
    end if;

    if new.status = 'aguardando' then
      new.aguardando_desde := now();
      new.aviso_encerramento := false;
    else
      new.aguardando_desde := null;
    end if;
    if new.status = 'resolvido' then
      new.resolvido_em := now();
    elsif old.status = 'resolvido' then
      new.resolvido_em := null;
      new.avaliacao := null;
      new.avaliacao_comentario := null;
    end if;
    if new.primeira_resposta_em is null and new.status <> 'aberto' then
      new.primeira_resposta_em := now();
    end if;
    insert into chamado_eventos (chamado_id, tipo, de, para, autor_id)
    values (new.id, 'status', old.status, new.status, auth.uid());
  end if;

  if new.responsavel_id is distinct from old.responsavel_id then
    insert into chamado_eventos (chamado_id, tipo, de, para, autor_id)
    values (new.id, 'responsavel', old.responsavel_id::text, new.responsavel_id::text, auth.uid());
  end if;

  if new.prioridade is distinct from old.prioridade then
    insert into chamado_eventos (chamado_id, tipo, de, para, autor_id)
    values (new.id, 'prioridade', old.prioridade, new.prioridade, auth.uid());
  end if;

  if new.avaliacao is distinct from old.avaliacao and new.avaliacao is not null then
    insert into chamado_eventos (chamado_id, tipo, para, autor_id)
    values (new.id, 'avaliado', new.avaliacao::text, auth.uid());
  end if;

  return new;
end $$;

-- ---------- Regras de acesso ----------
alter table expediente_config enable row level security;
alter table feriados enable row level security;

drop policy if exists "todos leem expediente" on expediente_config;
drop policy if exists "admin altera expediente" on expediente_config;
drop policy if exists "todos leem feriados" on feriados;
drop policy if exists "admin gerencia feriados" on feriados;

create policy "todos leem expediente" on expediente_config for select to authenticated using (true);
create policy "admin altera expediente" on expediente_config for update to authenticated using (is_admin()) with check (is_admin());
create policy "todos leem feriados" on feriados for select to authenticated using (true);
create policy "admin gerencia feriados" on feriados for all to authenticated using (is_admin()) with check (is_admin());

grant select on expediente_config, feriados to authenticated;
grant update on expediente_config to authenticated;
grant insert, delete, update on feriados to authenticated;
grant execute on function somar_minutos_uteis(timestamptz, int), minutos_uteis_entre(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
