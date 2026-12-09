-- =====================================================================
-- CHAT — mensagens de demonstração (opcional). Rode depois de demo-data.sql.
-- =====================================================================
create or replace function pg_temp.msg(p_canal text, p_email text, p_texto text, p_min_atras int) returns void
language sql as $$
  insert into mensagens (canal_id, autor_id, texto)
  values ((select id from canais where nome = p_canal and tipo <> 'direto'), (select id from profiles where email = p_email), p_texto);
  update mensagens set criada_em = now() - make_interval(mins => p_min_atras) where id = currval('mensagens_id_seq');
$$;

select pg_temp.msg('avisos', 'helena.dir@demo.local', 'Bom dia, pessoal! Lembrete: o prazo da DCTFWeb deste mês vence dia 15. Quem tiver pendência de cliente, avise o seu coordenador até quarta.', 1500);
select pg_temp.msg('avisos', 'helena.dir@demo.local', 'Na sexta-feira o escritório fecha às 16h por causa da confraternização de fim de ano. 🎄', 300);
select pg_temp.msg('geral', 'rafael.ti@demo.local', 'Pessoal, a partir de hoje os pedidos para a T.I. são pela Central de Ajuda (aba ao lado). Fica tudo registrado e ninguém se perde no WhatsApp. 🙂', 1460);
select pg_temp.msg('geral', 'ana.contabil@demo.local', 'Alguém sabe se o certificado do cliente Padaria Boa Vista já foi renovado?', 200);
select pg_temp.msg('geral', 'mariana.fiscal@demo.local', 'Foi sim, Ana! Renovamos semana passada. Está na pasta do cliente.', 190);
select pg_temp.msg('social', 'patricia.atend@demo.local', 'Hoje é aniversário do João do Contábil! 🎂 Bolo na copa às 15h.', 400);
select pg_temp.msg('social', 'joao.contabil@demo.local', 'Obrigado, gente! Podem descer que o bolo é de cenoura com chocolate.', 380);
select pg_temp.msg('social', 'bruno.fin@demo.local', 'Parabéns, João! Já estou descendo 😄', 375);
select pg_temp.msg('fiscal', 'carlos.fiscal@demo.local', 'Mariana, você já transmitiu o SPED Fiscal da Transportadora Silva?', 95);
select pg_temp.msg('fiscal', 'mariana.fiscal@demo.local', 'Ainda não, está faltando o inventário. Pedi para o cliente ontem.', 90);
select pg_temp.msg('fiscal', 'carlos.fiscal@demo.local', 'Beleza. Se chegar até amanhã dá tempo tranquilo.', 88);
select pg_temp.msg('contabil', 'ana.contabil@demo.local', 'João, consegue revisar a conciliação bancária da Clínica Vida antes do fechamento?', 140);
select pg_temp.msg('contabil', 'joao.contabil@demo.local', 'Consigo sim, olho depois do almoço.', 130);
select pg_temp.msg('dp', 'juliana.dp@demo.local', 'Anotação para mim: conferir as férias de janeiro no eSocial até sexta.', 60);
select pg_temp.msg('financeiro', 'bruno.fin@demo.local', 'Boletos de honorários de dezembro já foram enviados aos clientes.', 500);
select pg_temp.msg('atendimento', 'patricia.atend@demo.local', 'Cliente da Mercearia Central ligou pedindo a 2ª via da guia do Simples. Já encaminhei para o Fiscal.', 45);
select pg_temp.msg('diretoria', 'helena.dir@demo.local', 'Lucas, vamos alinhar o orçamento de equipamentos de 2027 na segunda?', 600);
select pg_temp.msg('diretoria', 'lucas.ti@demo.local', 'Combinado. Levo a lista de computadores que estão com mais de 5 anos.', 580);
select pg_temp.msg('ti', 'rafael.ti@demo.local', 'Lucas, o roteador do Fiscal está reiniciando sozinho. Vou pedir orçamento de um novo.', 50);

-- Conversas diretas
do $$
declare v bigint; mariana uuid; carlos uuid; rafael uuid;
begin
  select id into mariana from profiles where email = 'mariana.fiscal@demo.local';
  select id into carlos from profiles where email = 'carlos.fiscal@demo.local';
  select id into rafael from profiles where email = 'rafael.ti@demo.local';
  perform set_config('request.jwt.claim.sub', carlos::text, true);
  v := abrir_conversa_direta(mariana);
  insert into mensagens (canal_id, autor_id, texto) values (v, carlos, 'Mari, vai almoçar que horas hoje?');
  insert into mensagens (canal_id, autor_id, texto) values (v, carlos, 'Queria passar uns pontos do cliente novo com você.');
  update mensagens set criada_em = now() - interval '25 minutes' where canal_id = v;
  perform set_config('request.jwt.claim.sub', rafael::text, true);
  v := abrir_conversa_direta(mariana);
  insert into mensagens (canal_id, autor_id, texto) values (v, rafael, 'Mariana, o wi-fi da sua sala voltou? Se cair de novo, abre um chamado que eu já vejo.');
  update mensagens set criada_em = now() - interval '3 hours' where canal_id = v;
  insert into mensagens (canal_id, autor_id, texto) values (v, mariana, 'Voltou sim, obrigada Rafael!');
  update mensagens set criada_em = now() - interval '2 hours 50 minutes' where canal_id = v and autor_id = mariana;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

-- acerta a ordem das conversas e deixa tudo "lido" até 2 horas atrás
update canais c set ultima_mensagem_em = coalesce((select max(criada_em) from mensagens m where m.canal_id = c.id), c.criado_em);
update canal_membros set ultima_leitura = now() - interval '2 hours';
