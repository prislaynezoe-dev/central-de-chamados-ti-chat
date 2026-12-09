# Melhorias futuras sugeridas

## Fase 2 (próximos 1–2 meses)
1. **Tela de base de conhecimento** para a T.I. criar e editar artigos sem abrir o Supabase, e página "Ajuda" para o colaborador navegar.
2. **SLA configurável pela tela** (por categoria e urgência) e horário comercial (o prazo não correr à noite nem no fim de semana).
3. **Relatórios** com gráficos: chamados por setor, categorias recorrentes, tempo de resolução por mês, e exportação em PDF.
4. **Respostas prontas** (templates) na conversa: "Reinicie o computador e me diga se resolveu", etc.
5. **Aviso no navegador** (notificação push) para a T.I. quando entra chamado "Estou parado".

## Fase 3
6. **Microsoft Teams**: mensagem no canal da T.I. a cada chamado novo e app do Teams com a central embutida (muita gente já fica no Teams o dia todo).
7. **Inventário de equipamentos** completo (patrimônio, garantia, histórico de chamados por máquina), ligado ao chamado.
8. **Log de auditoria** visível para o administrador (quem mudou o quê e quando).
9. **Abrir chamado por e-mail** (escrever para ti@empresa cria o chamado).

## Ideias que aumentam a adoção
10. **Atalho na área de trabalho** e página inicial do navegador apontando para a central (instalar como app: o site já funciona bem no celular e pode virar PWA).
11. **Botão "Isso afeta mais gente?"** para agrupar incidentes (ex.: internet caiu para todos) e avisar todo mundo de uma vez.
12. **Banner de aviso geral** ("Sistema fiscal fora do ar, já estamos resolvendo") para evitar 20 chamados iguais.
13. **Pesquisa mensal rápida** de satisfação e um relatório para a diretoria.
14. Período de transição: quando alguém ligar ou mandar WhatsApp, a T.I. abre o chamado por essa pessoa e manda o link. Em poucas semanas o hábito muda.

---

# Chat (Comunicação): próximos passos

## Fase 2
1. **Grupos privados** criados pelos próprios usuários (o tipo `grupo` já existe no banco).
2. **Responder a uma mensagem** e **reações com emoji** (as colunas `resposta_a` e a tabela `reacoes` já foram criadas).
3. **Menções (@nome)** com destaque e aviso.
4. **Mensagens fixadas** no topo do canal.
5. **E-mail** quando alguém menciona você ou manda mensagem direta e você está offline (reaproveita a função `notificar` e o Resend).
6. **Editar** a própria mensagem.
7. **"Digitando…"** e confirmação de leitura (o Broadcast do Supabase Realtime faz isso sem gravar no banco).
8. Tela de **gerenciar canais e membros** para o administrador (hoje é pelo Table Editor do Supabase).

## Fase 3
9. **"Pedir ajuda da T.I. sobre isso"**: transformar uma mensagem em chamado com um clique, e compartilhar um chamado no chat.
10. **Arquivos por canal** (aba "Arquivos" com tudo o que foi enviado).
11. **Busca dentro das mensagens** (busca de texto completo do PostgreSQL).
12. **Mural de avisos oficiais** na tela inicial, alimentado pelo #avisos.
13. Notificações no celular (PWA com push) para quem não fica com o app aberto.

## Riscos a observar
- **Adoção:** o WhatsApp é hábito. Combine com a diretoria uma regra simples ("assunto de trabalho é no chat") e peça que a própria diretoria use o #avisos. Sem isso, o chat fica vazio.
- **Notificações:** sem push no celular (Fase 3), quem não estiver com o app aberto só vê as mensagens quando abrir. Peça para deixarem o app fixado como aba no navegador do computador.
- **Documentos de clientes:** o aviso de LGPD ajuda, mas não impede ninguém de anexar. Reforce no treinamento rápido e use a retenção (CHAT.md, passo 4).
- **Limites do plano gratuito do Supabase:** 200 conexões ao mesmo tempo e 1 GB de arquivos no total (chamados e chat somados). Com muitas fotos, o armazenamento pode encher em alguns meses. Acompanhe em **Settings → Usage** e, se precisar, vá para o plano Pro (US$ 25/mês, com backup diário).
- **Projeto pausado:** no plano gratuito, o Supabase pausa projetos sem uso por 7 dias (por exemplo, em férias coletivas). Basta entrar no painel e reativar.
- **Conversas diretas são privadas:** nem o administrador lê. Se a empresa precisar de auditoria (por exemplo, por questão trabalhista), isso deve ser decidido e comunicado antes, por escrito.
