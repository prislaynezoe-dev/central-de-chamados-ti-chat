-- =====================================================================
-- DADOS DE DEMONSTRAÇÃO (opcional) — pessoas e chamados fictícios
-- Use só em ambiente de teste. Senha de todos: Demo@1234
-- Para apagar depois: veja docs/MANUTENCAO.md ("Apagar dados de demonstração")
-- =====================================================================
do $$
declare
  pessoas text[][] := array[
    -- e-mail, nome, setor, perfil, ramal, equipamento
    ['rafael.ti@demo.local',     'Rafael Moreira',    'T.I.',        'admin',       '200', 'Notebook Dell Latitude · PAT-0001'],
    ['lucas.ti@demo.local',      'Lucas Andrade',     'Diretoria',   'atendente',   '201', 'Notebook Lenovo ThinkPad · PAT-0002'],
    ['hardware@demo.local',      'Suporte Hardware (terceirizado)', 'T.I.', 'atendente', null, null],
    ['mariana.fiscal@demo.local','Mariana Souza',     'Fiscal',      'colaborador', '214', 'Desktop HP ProDesk · PAT-0114'],
    ['carlos.fiscal@demo.local', 'Carlos Mendes',     'Fiscal',      'colaborador', '215', 'Desktop HP ProDesk · PAT-0115'],
    ['ana.contabil@demo.local',  'Ana Carvalho',      'Contábil',    'colaborador', '221', 'Desktop Dell OptiPlex · PAT-0121'],
    ['joao.contabil@demo.local', 'João Pereira',      'Contábil',    'colaborador', '222', 'Desktop Dell OptiPlex · PAT-0122'],
    ['juliana.dp@demo.local',    'Juliana Prado',     'Pessoal/DP',  'colaborador', '231', 'Desktop Dell OptiPlex · PAT-0131'],
    ['bruno.fin@demo.local',     'Bruno Almeida',     'Financeiro',  'colaborador', '241', 'Notebook Dell Vostro · PAT-0141'],
    ['patricia.atend@demo.local','Patrícia Lima',     'Atendimento', 'colaborador', '250', 'Desktop HP ProDesk · PAT-0150'],
    ['helena.dir@demo.local',    'Helena Castro',     'Diretoria',   'colaborador', '260', 'Notebook Apple MacBook Air · PAT-0160']
  ];
  p text[];
  v_id uuid;
begin
  foreach p slice 1 in array pessoas loop
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', p[1],
            extensions.crypt('Demo@1234', extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p[2]),
            now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', p[1]), 'email', now(), now(), now());
    -- o perfil é criado pelo gatilho; completamos os dados
    update profiles set setor_id = (select id from setores where nome = p[3]),
                        perfil = p[4]::perfil_usuario, ramal = p[5], equipamento = p[6]
     where id = v_id;
  end loop;
end $$;

-- Função auxiliar só para montar a demonstração
create or replace function pg_temp.demo_chamado(
  p_email text, p_categoria text, p_desc text, p_urg urgencia_chamado,
  p_horas_atras numeric, p_status status_chamado, p_resp text default null,
  p_nota int default null, p_coment_ti text default null, p_resposta_colab text default null
) returns void language plpgsql as $$
declare
  v_sol uuid := (select id from profiles where email = p_email);
  v_resp uuid := (select id from profiles where email = p_resp);
  v_quando timestamptz := now() - make_interval(secs => p_horas_atras * 3600);
  v_id bigint;
begin
  insert into chamados (solicitante_id, categoria_id, descricao, urgencia, criado_em)
  values (v_sol, (select id from categorias where nome = p_categoria), p_desc, p_urg, v_quando)
  returning id into v_id;
  update chamado_eventos set criado_em = v_quando where chamado_id = v_id;

  if v_resp is not null then
    update chamados set responsavel_id = v_resp where id = v_id;
  end if;
  if p_status <> 'aberto' then
    update chamados set status = 'em_atendimento' where id = v_id;
  end if;
  if p_coment_ti is not null then
    insert into comentarios (chamado_id, autor_id, texto, criado_em)
    values (v_id, coalesce(v_resp, (select id from profiles where email = 'rafael.ti@demo.local')), p_coment_ti, v_quando + interval '20 minutes');
  end if;
  if p_resposta_colab is not null then
    insert into comentarios (chamado_id, autor_id, texto, criado_em)
    values (v_id, v_sol, p_resposta_colab, v_quando + interval '40 minutes');
  end if;
  if p_status in ('aguardando', 'resolvido') then
    update chamados set status = p_status where id = v_id;
  end if;
  if p_nota is not null then
    update chamados set avaliacao = p_nota where id = v_id;
  end if;

  -- espalha as datas dos eventos ao longo do período
  update chamado_eventos set criado_em = v_quando + interval '15 minutes'
   where chamado_id = v_id and tipo in ('responsavel', 'status') and para = 'em_atendimento';
  update chamados set primeira_resposta_em = case when primeira_resposta_em is null then null else v_quando + interval '15 minutes' end
   where id = v_id;
  if p_status = 'resolvido' then
    update chamados set resolvido_em = v_quando + make_interval(secs => least(p_horas_atras, 6) * 3600) where id = v_id;
    update chamado_eventos set criado_em = v_quando + make_interval(secs => least(p_horas_atras, 6) * 3600)
     where chamado_id = v_id and tipo = 'status' and para = 'resolvido';
  end if;
  if p_status = 'aguardando' then
    update chamados set aguardando_desde = v_quando + interval '1 hour' where id = v_id;
    update chamado_eventos set criado_em = v_quando + interval '1 hour'
     where chamado_id = v_id and tipo = 'status' and para = 'aguardando';
  end if;
end $$;

select pg_temp.demo_chamado('carlos.fiscal@demo.local', 'Sistemas', 'Sistema fiscal não abre, aparece uma mensagem de erro e fecha', 'parado', 1.5, 'aberto');
select pg_temp.demo_chamado('juliana.dp@demo.local', 'Computador', 'Monitor piscando o tempo todo', 'atrapalha', 3, 'aberto', 'hardware@demo.local');
select pg_temp.demo_chamado('mariana.fiscal@demo.local', 'Internet / Wi-Fi', 'O wi-fi caiu na sala do Fiscal', 'atrapalha', 1, 'em_atendimento', 'rafael.ti@demo.local', null, 'Oi, Mariana! Já estou vendo o roteador da sua sala.');
select pg_temp.demo_chamado('patricia.atend@demo.local', 'Telefone / Ramal', 'Ramal 250 sem sinal desde cedo', 'atrapalha', 9, 'aberto');
select pg_temp.demo_chamado('bruno.fin@demo.local', 'Acesso / Senha', 'Esqueci a senha do e-mail', 'consigo', 20, 'aguardando', 'rafael.ti@demo.local', null, 'Bruno, mandei um link de redefinição no seu celular. Consegue confirmar se chegou?');
select pg_temp.demo_chamado('ana.contabil@demo.local', 'Sistemas', 'Instalar certificado digital do cliente novo no meu computador', 'atrapalha', 5, 'em_atendimento', 'lucas.ti@demo.local', null, 'Ana, passo aí às 14h para instalar.', 'Combinado, obrigada!');
select pg_temp.demo_chamado('mariana.fiscal@demo.local', 'Acesso / Senha', 'Preciso de acesso à pasta do cliente novo na rede', 'consigo', 26, 'aguardando', 'rafael.ti@demo.local', null, 'Mariana, qual o nome exato do cliente? Assim crio a pasta certa.');
select pg_temp.demo_chamado('joao.contabil@demo.local', 'Impressora', 'Impressora do Contábil com papel preso', 'atrapalha', 30, 'resolvido', 'hardware@demo.local', 3, 'Papel removido e rolete limpo. Pode testar?', 'Funcionou, valeu!');
select pg_temp.demo_chamado('mariana.fiscal@demo.local', 'Impressora', 'Impressora não puxa o papel', 'atrapalha', 170, 'resolvido', 'hardware@demo.local', 3, 'Troquei o rolete de tração. Já está imprimindo.');
select pg_temp.demo_chamado('helena.dir@demo.local', 'E-mail', 'Outlook não sincroniza no celular', 'atrapalha', 50, 'resolvido', 'lucas.ti@demo.local', 2, 'Reconfigurei a conta no aplicativo do Outlook.');
select pg_temp.demo_chamado('carlos.fiscal@demo.local', 'Computador', 'Computador muito lento de manhã', 'consigo', 75, 'resolvido', 'rafael.ti@demo.local', 3, 'Removi programas que iniciavam junto com o Windows. Deve melhorar bastante.');
select pg_temp.demo_chamado('juliana.dp@demo.local', 'Sistemas', 'Folha de pagamento travando ao gerar o eSocial', 'parado', 4, 'em_atendimento', 'rafael.ti@demo.local', null, 'Juliana, já acionei o suporte do sistema. Te aviso assim que tiver retorno.');
select pg_temp.demo_chamado('joao.contabil@demo.local', 'Outros', 'Preciso de um segundo monitor para conciliar balancetes', 'consigo', 48, 'aberto');
select pg_temp.demo_chamado('patricia.atend@demo.local', 'E-mail', 'Caixa de e-mail cheia, não recebo mais nada', 'parado', 2, 'resolvido', 'rafael.ti@demo.local', 3, 'Arquivei e-mails antigos e aumentei a caixa. Já deve estar recebendo.');
select pg_temp.demo_chamado('bruno.fin@demo.local', 'Internet / Wi-Fi', 'Internet lenta para acessar o banco', 'atrapalha', 100, 'resolvido', 'rafael.ti@demo.local', 1, 'Reiniciei o roteador do Financeiro.');
