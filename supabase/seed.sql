-- =====================================================================
-- Dados iniciais (úteis em produção): setores, categorias e artigos de ajuda
-- =====================================================================
insert into setores (nome) values
  ('Fiscal'), ('Contábil'), ('Pessoal/DP'), ('Financeiro'), ('Atendimento'), ('Diretoria'), ('T.I.')
on conflict (nome) do nothing;

insert into categorias (nome, icone, descricao, sla_horas, ordem) values
  ('Computador',       'monitor',       'Lento, travando, não liga, tela azul',          8, 1),
  ('Internet / Wi-Fi', 'wifi',          'Sem internet, Wi-Fi caindo, site não abre',     4, 2),
  ('Impressora',       'printer',       'Não imprime, papel preso, scanner',             8, 3),
  ('E-mail',           'mail',          'Outlook, caixa cheia, não envia ou não recebe', 8, 4),
  ('Sistemas',         'layout-grid',   'Sistema contábil/fiscal, certificado digital',  8, 5),
  ('Acesso / Senha',   'key-round',     'Esqueci a senha, acesso a pastas e sistemas',   4, 6),
  ('Telefone / Ramal', 'phone',         'Ramal mudo, transferência, headset',            8, 7),
  ('Outros',           'circle-help',   'Qualquer outra coisa',                         24, 8)
on conflict (nome) do nothing;

insert into artigos (titulo, resumo, conteudo, categoria_id, palavras_chave) values
  ('Wi-Fi caiu? Tente isto antes',
   'Desligue e ligue o Wi-Fi do computador. Leva 1 minuto.',
   E'Clique no ícone de Wi-Fi no canto inferior direito da tela.\nClique em "Wi-Fi" para desligar e espere 10 segundos.\nClique de novo para ligar e escolha a rede do escritório.\nSe ainda não funcionar, reinicie o computador.\nContinua sem internet? Abra um chamado e diga se outras pessoas da sala também estão sem.',
   (select id from categorias where nome = 'Internet / Wi-Fi'), 'wifi wi-fi internet rede caiu sem conexão site'),
  ('Computador lento? 3 passos rápidos',
   'Feche programas que não está usando e reinicie o computador.',
   E'Salve seus arquivos abertos.\nFeche programas e abas do navegador que não está usando.\nReinicie o computador (Iniciar > Ligar/Desligar > Reiniciar). Desligar não é a mesma coisa!\nSe continuar lento depois de reiniciar, abra um chamado.',
   (select id from categorias where nome = 'Computador'), 'lento travando travou devagar demora computador pc notebook'),
  ('Impressora não imprime',
   'Confira se ela está ligada, com papel e se escolheu a impressora certa.',
   E'Veja se a impressora está ligada e sem luz vermelha piscando.\nConfira se tem papel na bandeja.\nNa hora de imprimir, confira o nome da impressora escolhida.\nAbra Configurações > Impressoras e cancele documentos presos na fila.\nSe aparecer "papel preso", não puxe com força: abra um chamado.',
   (select id from categorias where nome = 'Impressora'), 'impressora imprimir imprime papel preso scanner digitalizar'),
  ('Esqueci minha senha do Microsoft 365',
   'Use "Esqueci minha senha" na tela de login da Microsoft.',
   E'Acesse https://passwordreset.microsoftonline.com\nDigite seu e-mail da empresa e siga as instruções.\nSe não tiver um celular cadastrado, abra um chamado em Acesso / Senha.',
   (select id from categorias where nome = 'Acesso / Senha'), 'senha esqueci bloqueado bloqueada login acesso microsoft 365 office'),
  ('Outlook não envia ou não recebe',
   'Confira a internet e veja se o Outlook está "Trabalhando offline".',
   E'Confira se a internet está funcionando abrindo um site qualquer.\nNo Outlook, vá na aba "Enviar/Receber" e veja se "Trabalhar Offline" está ativado. Se estiver, clique para desativar.\nVeja se a caixa de saída tem algum e-mail com anexo muito grande (acima de 20 MB).\nFeche e abra o Outlook de novo.',
   (select id from categorias where nome = 'E-mail'), 'outlook email e-mail enviar receber caixa cheia offline anexo'),
  ('Ramal mudo ou sem sinal',
   'Confira o cabo do telefone e tire da tomada por 10 segundos.',
   E'Veja se o cabo de rede do telefone está bem encaixado.\nTire o telefone da tomada, espere 10 segundos e ligue de novo.\nSe usar headset, teste sem ele.\nAinda mudo? Abra um chamado informando o número do ramal.',
   (select id from categorias where nome = 'Telefone / Ramal'), 'ramal telefone mudo sem sinal headset ligação'),
  ('Certificado digital não aparece',
   'Confira se o token está conectado e reinicie o navegador.',
   E'Confira se o token ou cartão está bem encaixado na USB.\nFeche todas as janelas do navegador e abra de novo.\nSe o certificado venceu, avise a T.I. com antecedência para renovar.',
   (select id from categorias where nome = 'Sistemas'), 'certificado digital token e-cnpj ecnpj ecac sefaz assinatura');
