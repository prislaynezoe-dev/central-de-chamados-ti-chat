import type { Artigo, Categoria, RespostaPronta, Setor, Status, Urgencia, Usuario } from './types';

/** Dados de exemplo do MODO DEMONSTRAÇÃO (iguais aos de supabase/demo-data.sql) */
export const SETORES: Setor[] = ['Fiscal', 'Contábil', 'Pessoal/DP', 'Financeiro', 'Atendimento', 'Diretoria', 'T.I.'].map((nome, i) => ({ id: i + 1, nome }));
const setor = (nome: string) => SETORES.find((s) => s.nome === nome)!.id;

export const CATEGORIAS: Categoria[] = [
  ['Computador', 'monitor', 'Lento, travando, não liga, tela azul', 8],
  ['Internet / Wi-Fi', 'wifi', 'Sem internet, Wi-Fi caindo, site não abre', 4],
  ['Impressora', 'printer', 'Não imprime, papel preso, scanner', 8],
  ['E-mail', 'mail', 'Outlook, caixa cheia, não envia ou não recebe', 8],
  ['Sistemas', 'layout-grid', 'Sistema contábil/fiscal, certificado digital', 8],
  ['Acesso / Senha', 'key-round', 'Esqueci a senha, acesso a pastas e sistemas', 4],
  ['Telefone / Ramal', 'phone', 'Ramal mudo, transferência, headset', 8],
  ['Outros', 'circle-help', 'Qualquer outra coisa', 24],
].map(([nome, icone, descricao, sla], i) => ({ id: i + 1, nome: nome as string, icone: icone as string, descricao: descricao as string, sla_horas: sla as number, ordem: i + 1 }));
const cat = (nome: string) => CATEGORIAS.find((c) => c.nome === nome)!.id;

export const USUARIOS: Usuario[] = (
  [
    ['u-rafael', 'Rafael Moreira', 'rafael.ti@demo.local', 'T.I.', 'admin', '200', 'Notebook Dell Latitude · PAT-0001'],
    ['u-lucas', 'Lucas Andrade', 'lucas.ti@demo.local', 'Diretoria', 'atendente', '201', 'Notebook Lenovo ThinkPad · PAT-0002'],
    ['u-hw', 'Suporte Redes (Deivid)', 'redes@demo.local', 'T.I.', 'admin', null, null],
    ['u-mariana', 'Mariana Souza', 'mariana.fiscal@demo.local', 'Fiscal', 'colaborador', '214', 'Desktop HP ProDesk · PAT-0114'],
    ['u-carlos', 'Carlos Mendes', 'carlos.fiscal@demo.local', 'Fiscal', 'colaborador', '215', 'Desktop HP ProDesk · PAT-0115'],
    ['u-ana', 'Ana Carvalho', 'ana.contabil@demo.local', 'Contábil', 'colaborador', '221', 'Desktop Dell OptiPlex · PAT-0121'],
    ['u-joao', 'João Pereira', 'joao.contabil@demo.local', 'Contábil', 'colaborador', '222', 'Desktop Dell OptiPlex · PAT-0122'],
    ['u-juliana', 'Juliana Prado', 'juliana.dp@demo.local', 'Pessoal/DP', 'colaborador', '231', 'Desktop Dell OptiPlex · PAT-0131'],
    ['u-bruno', 'Bruno Almeida', 'bruno.fin@demo.local', 'Financeiro', 'colaborador', '241', 'Notebook Dell Vostro · PAT-0141'],
    ['u-patricia', 'Patrícia Lima', 'patricia.atend@demo.local', 'Atendimento', 'colaborador', '250', 'Desktop HP ProDesk · PAT-0150'],
    ['u-helena', 'Helena Castro', 'helena.dir@demo.local', 'Diretoria', 'colaborador', '260', 'Notebook Apple MacBook Air · PAT-0160'],
  ] as const
).map(([id, nome, email, s, perfil, ramal, equipamento]) => ({
  id, nome, email, setor_id: setor(s), perfil, ramal, equipamento, ativo: true,
}));

export interface ChamadoExemplo {
  solicitante: string; categoria: number; descricao: string; urgencia: Urgencia; horasAtras: number;
  status: Status; responsavel?: string; nota?: number; comentarioTI?: string; respostaColaborador?: string;
}

export const CHAMADOS_EXEMPLO: ChamadoExemplo[] = [
  { solicitante: 'u-carlos', categoria: cat('Sistemas'), descricao: 'Sistema fiscal não abre, aparece uma mensagem de erro e fecha', urgencia: 'parado', horasAtras: 1.5, status: 'aberto' },
  { solicitante: 'u-juliana', categoria: cat('Computador'), descricao: 'Monitor piscando o tempo todo', urgencia: 'atrapalha', horasAtras: 3, status: 'aberto', responsavel: 'u-hw' },
  { solicitante: 'u-mariana', categoria: cat('Internet / Wi-Fi'), descricao: 'O wi-fi caiu na sala do Fiscal', urgencia: 'atrapalha', horasAtras: 1, status: 'em_atendimento', responsavel: 'u-rafael', comentarioTI: 'Oi, Mariana! Já estou vendo o roteador da sua sala.' },
  { solicitante: 'u-patricia', categoria: cat('Telefone / Ramal'), descricao: 'Ramal 250 sem sinal desde cedo', urgencia: 'atrapalha', horasAtras: 9, status: 'aberto' },
  { solicitante: 'u-bruno', categoria: cat('Acesso / Senha'), descricao: 'Esqueci a senha do e-mail', urgencia: 'consigo', horasAtras: 20, status: 'aguardando', responsavel: 'u-rafael', comentarioTI: 'Bruno, mandei um link de redefinição no seu celular. Consegue confirmar se chegou?' },
  { solicitante: 'u-ana', categoria: cat('Sistemas'), descricao: 'Instalar certificado digital do cliente novo no meu computador', urgencia: 'atrapalha', horasAtras: 5, status: 'em_atendimento', responsavel: 'u-lucas', comentarioTI: 'Ana, passo aí às 14h para instalar.', respostaColaborador: 'Combinado, obrigada!' },
  { solicitante: 'u-mariana', categoria: cat('Acesso / Senha'), descricao: 'Preciso de acesso à pasta do cliente novo na rede', urgencia: 'consigo', horasAtras: 26, status: 'aguardando', responsavel: 'u-rafael', comentarioTI: 'Mariana, qual o nome exato do cliente? Assim crio a pasta certa.' },
  { solicitante: 'u-joao', categoria: cat('Impressora'), descricao: 'Impressora do Contábil com papel preso', urgencia: 'atrapalha', horasAtras: 30, status: 'resolvido', responsavel: 'u-hw', nota: 3, comentarioTI: 'Papel removido e rolete limpo. Pode testar?', respostaColaborador: 'Funcionou, valeu!' },
  { solicitante: 'u-mariana', categoria: cat('Impressora'), descricao: 'Impressora não puxa o papel', urgencia: 'atrapalha', horasAtras: 170, status: 'resolvido', responsavel: 'u-hw', nota: 3, comentarioTI: 'Troquei o rolete de tração. Já está imprimindo.' },
  { solicitante: 'u-helena', categoria: cat('E-mail'), descricao: 'Outlook não sincroniza no celular', urgencia: 'atrapalha', horasAtras: 50, status: 'resolvido', responsavel: 'u-lucas', nota: 2, comentarioTI: 'Reconfigurei a conta no aplicativo do Outlook.' },
  { solicitante: 'u-carlos', categoria: cat('Computador'), descricao: 'Computador muito lento de manhã', urgencia: 'consigo', horasAtras: 75, status: 'resolvido', responsavel: 'u-rafael', nota: 3, comentarioTI: 'Removi programas que iniciavam junto com o Windows. Deve melhorar bastante.' },
  { solicitante: 'u-juliana', categoria: cat('Sistemas'), descricao: 'Folha de pagamento travando ao gerar o eSocial', urgencia: 'parado', horasAtras: 4, status: 'em_atendimento', responsavel: 'u-rafael', comentarioTI: 'Juliana, já acionei o suporte do sistema. Te aviso assim que tiver retorno.' },
  { solicitante: 'u-joao', categoria: cat('Outros'), descricao: 'Preciso de um segundo monitor para conciliar balancetes', urgencia: 'consigo', horasAtras: 48, status: 'aberto' },
  { solicitante: 'u-patricia', categoria: cat('E-mail'), descricao: 'Caixa de e-mail cheia, não recebo mais nada', urgencia: 'parado', horasAtras: 2, status: 'resolvido', responsavel: 'u-rafael', nota: 3, comentarioTI: 'Arquivei e-mails antigos e aumentei a caixa. Já deve estar recebendo.' },
  { solicitante: 'u-bruno', categoria: cat('Internet / Wi-Fi'), descricao: 'Internet lenta para acessar o banco', urgencia: 'atrapalha', horasAtras: 100, status: 'resolvido', responsavel: 'u-rafael', nota: 1, comentarioTI: 'Reiniciei o roteador do Financeiro.' },
];

export const ARTIGOS: Artigo[] = [
  { id: 1, titulo: 'Wi-Fi caiu? Tente isto antes', resumo: 'Desligue e ligue o Wi-Fi do computador. Leva 1 minuto.', categoria_id: cat('Internet / Wi-Fi'), palavras_chave: 'wifi wi-fi internet rede caiu sem conexão site',
    conteudo: 'Clique no ícone de Wi-Fi no canto inferior direito da tela.\nClique em "Wi-Fi" para desligar e espere 10 segundos.\nClique de novo para ligar e escolha a rede do escritório.\nSe ainda não funcionar, reinicie o computador.\nContinua sem internet? Abra um chamado e diga se outras pessoas da sala também estão sem.' },
  { id: 2, titulo: 'Computador lento? 3 passos rápidos', resumo: 'Feche programas que não está usando e reinicie o computador.', categoria_id: cat('Computador'), palavras_chave: 'lento travando travou devagar demora computador pc notebook',
    conteudo: 'Salve seus arquivos abertos.\nFeche programas e abas do navegador que não está usando.\nReinicie o computador (Iniciar > Ligar/Desligar > Reiniciar). Desligar não é a mesma coisa!\nSe continuar lento depois de reiniciar, abra um chamado.' },
  { id: 3, titulo: 'Impressora não imprime', resumo: 'Confira se ela está ligada, com papel e se escolheu a impressora certa.', categoria_id: cat('Impressora'), palavras_chave: 'impressora imprimir imprime papel preso scanner digitalizar',
    conteudo: 'Veja se a impressora está ligada e sem luz vermelha piscando.\nConfira se tem papel na bandeja.\nNa hora de imprimir, confira o nome da impressora escolhida.\nAbra Configurações > Impressoras e cancele documentos presos na fila.\nSe aparecer "papel preso", não puxe com força: abra um chamado.' },
  { id: 4, titulo: 'Esqueci minha senha do Microsoft 365', resumo: 'Use "Esqueci minha senha" na tela de login da Microsoft.', categoria_id: cat('Acesso / Senha'), palavras_chave: 'senha esqueci bloqueado bloqueada login acesso microsoft 365 office',
    conteudo: 'Acesse https://passwordreset.microsoftonline.com\nDigite seu e-mail da empresa e siga as instruções.\nSe não tiver um celular cadastrado, abra um chamado em Acesso / Senha.' },
  { id: 5, titulo: 'Outlook não envia ou não recebe', resumo: 'Confira a internet e veja se o Outlook está "Trabalhando offline".', categoria_id: cat('E-mail'), palavras_chave: 'outlook email e-mail enviar receber caixa cheia offline anexo',
    conteudo: 'Confira se a internet está funcionando abrindo um site qualquer.\nNo Outlook, vá na aba "Enviar/Receber" e veja se "Trabalhar Offline" está ativado. Se estiver, clique para desativar.\nVeja se a caixa de saída tem algum e-mail com anexo muito grande (acima de 20 MB).\nFeche e abra o Outlook de novo.' },
  { id: 6, titulo: 'Ramal mudo ou sem sinal', resumo: 'Confira o cabo do telefone e tire da tomada por 10 segundos.', categoria_id: cat('Telefone / Ramal'), palavras_chave: 'ramal telefone mudo sem sinal headset ligação',
    conteudo: 'Veja se o cabo de rede do telefone está bem encaixado.\nTire o telefone da tomada, espere 10 segundos e ligue de novo.\nSe usar headset, teste sem ele.\nAinda mudo? Abra um chamado informando o número do ramal.' },
  { id: 7, titulo: 'Certificado digital não aparece', resumo: 'Confira se o token está conectado e reinicie o navegador.', categoria_id: cat('Sistemas'), palavras_chave: 'certificado digital token e-cnpj ecnpj ecac sefaz assinatura',
    conteudo: 'Confira se o token ou cartão está bem encaixado na USB.\nFeche todas as janelas do navegador e abra de novo.\nSe o certificado venceu, avise a T.I. com antecedência para renovar.' },
];

/** Respostas prontas de exemplo (iguais às da migração 0010). {nome} = primeiro nome do solicitante */
export const RESPOSTAS_PRONTAS: RespostaPronta[] = [
  { id: 1, titulo: 'Reiniciar e testar', categoria_id: null, ativo: true, usos: 0,
    texto: 'Oi, {nome}! Pode reiniciar o computador (Iniciar > Ligar/Desligar > Reiniciar) e me dizer se resolveu? Desligar não é a mesma coisa.' },
  { id: 2, titulo: 'Pedir um print', categoria_id: null, ativo: true, usos: 0,
    texto: 'Oi, {nome}! Pode mandar um print da tela com a mensagem de erro? É só apertar a tecla Print Screen e colar aqui com Ctrl+V.' },
  { id: 3, titulo: 'Já estou vendo', categoria_id: null, ativo: true, usos: 0,
    texto: 'Oi, {nome}! Já peguei seu chamado e estou olhando. Te aviso aqui assim que tiver novidade.' },
  { id: 4, titulo: 'Resolvido, confirmar', categoria_id: null, ativo: true, usos: 0,
    texto: 'Pronto, {nome}! Fiz o ajuste. Pode testar e me dizer se ficou tudo certo?' },
  { id: 5, titulo: 'Outras pessoas sem internet?', categoria_id: cat('Internet / Wi-Fi'), ativo: true, usos: 0,
    texto: 'Oi, {nome}! Outras pessoas da sua sala também estão sem internet, ou só você?' },
  { id: 6, titulo: 'Papel preso', categoria_id: cat('Impressora'), ativo: true, usos: 0,
    texto: 'Oi, {nome}! Não puxe o papel com força, por favor. Já estou indo até a impressora.' },
];
