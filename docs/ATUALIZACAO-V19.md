# Atualização v19 · Chat: responder, apagar em 5 min, avisos com o ELO fechado e notas com alarme

Aplique antes a v18, se ainda não aplicou.

## O que muda

**Responder a uma mensagem específica (Comunicação)**
- Passe o mouse na mensagem e clique na setinha **Responder** (no celular a setinha já aparece ao lado).
- A resposta mostra um trecho da mensagem original em cima. Clicar no trecho leva até a original.
- **Esc** cancela a resposta antes de enviar.

**Apagar mensagem: só a própria e só por 5 minutos**
- Cada pessoa apaga só as mensagens que ela mesma escreveu, e só nos primeiros 5 minutos. Depois disso a lixeira some e a mensagem fica permanente.
- Ninguém apaga mensagem de outra pessoa, nem a T.I. A coluna "Moderador do chat" saiu da tela Pessoas.
- A regra vale no banco de dados, não só na tela.

**Avisos com o ELO fechado (notificação push do servidor)**
- O servidor do ELO manda o aviso para o Windows/macOS/Android, como o Outlook. Aparece a cada mensagem nova (antes só aparecia a primeira de cada conversa), a cada etapa dos chamados e nos alarmes das notas.
- Funciona com a aba do ELO fechada, desde que o navegador (Chrome ou Edge) esteja rodando no computador. Se o navegador estiver totalmente fechado, os avisos chegam assim que ele abrir de novo (o servidor guarda por até 12 horas).
- Com o ELO aberto e na frente, aparece só o aviso dentro do ELO (sem repetir o banner).
- Quem já tinha clicado em **Avisos → Ativar** na v18 passa a receber sozinho na próxima vez que abrir o ELO. Quem não ativou: **Avisos → Ativar** e aceitar o pedido do navegador.
- iPhone/iPad: só funciona com o ELO adicionado à Tela de Início (Compartilhar → Adicionar à Tela de Início), iOS 16.4 ou mais novo.
- Ao clicar em **Sair**, aquele navegador para de receber os avisos da conta (bom para computador compartilhado).

**Notas com alarme (Comunicação → conversa individual)**
- No topo da conversa com uma pessoa, botão **Notas**. Ali você anota o que ficou combinado e põe o **prazo** (data e hora). Tem atalhos: "Em 1 hora", "Hoje 17h" e "Amanhã 9h".
- **Só você vê as suas notas.** A outra pessoa não vê.
- Na hora do prazo: janela grande na tela, **som de alarme alto e repetido** (até você clicar), título da aba piscando e banner do Windows/macOS. Com o ELO fechado, o servidor manda o banner (ele fica na tela até você clicar).
- No alarme: **OK, vi**, **Adiar 10 min**, **Já fiz** (marca a nota como concluída) ou **Abrir a conversa e as notas**.
- O número ao lado de **Notas** mostra quantas ainda estão pendentes. Dá para editar, marcar como concluída e apagar.

## Como aplicar (cerca de 20 minutos, tudo pelo navegador)

Você vai precisar do arquivo **CHAVES-PUSH (NÃO SUBIR NO GITHUB).txt**, que foi entregue separado deste pacote. Ele tem as senhas do push. **Não coloque esse arquivo no GitHub** (o repositório é público).

### 1. Banco de dados
1. Supabase → **Database → Extensions**: confira que **pg_cron** e **pg_net** estão ligadas (ligue se não estiverem).
2. **SQL Editor → New query**: cole `supabase/ATUALIZAR-V19.sql` e clique em **Run**. Pode rodar de novo sem problema.

### 2. Função de envio dos avisos ("push")
1. Supabase → **Edge Functions → Deploy a new function → Via Editor**.
2. Nome da função: `push` (exatamente assim, minúsculo).
3. Apague o exemplo, cole o conteúdo de `supabase/functions/push/index.ts` e clique em **Deploy function**.
4. Abra a função `push` → **Details** (ou **Settings**) → desligue **Verify JWT** (às vezes aparece como "Enforce JWT verification" ou "Verify JWT with legacy secret") → **Save**.
   Ela continua protegida: só aceita chamadas com a senha `PUSH_SEGREDO`.
5. **Edge Functions → Secrets → Add new secret**: crie os dois segredos que estão no arquivo de chaves:
   - `PUSH_SEGREDO`
   - `VAPID_CHAVES` (cole a linha inteira, começa com `{"publicKey"`)

### 3. Ligar o banco à função
1. Pegue o endereço do seu projeto: Supabase → **Project Settings → API** (ou **Data API**) → **Project URL** (algo como `https://abcdxyz.supabase.co`).
2. No arquivo de chaves há um bloco SQL. Troque `COLE-AQUI-O-PROJECT-URL` pelo endereço do passo anterior (sem barra no final).
3. **SQL Editor → New query**: cole esse bloco e clique em **Run**.

### 4. GitHub
Suba os arquivos abaixo (ou a pasta inteira). O Vercel publica sozinho. Faça os passos 1 a 3 antes.
- Novos: `public/sw.js`, `src/lib/push.ts`, `src/components/AlarmeNotas.tsx`, `src/components/chat/Notas.tsx`, `supabase/functions/push/index.ts`, `supabase/ATUALIZAR-V19.sql`, `supabase/migrations/20261218000015_chat_resposta_push_notas.sql`, `docs/ATUALIZACAO-V19.md`
- Alterados: `vercel.json`, `public/_headers`, `src/main.tsx`, `src/components/Sino.tsx`, `src/components/chat/JanelaConversa.tsx`, `src/components/chat/pecas.tsx`, `src/lib/aviso-tela.ts`, `src/lib/notificacoes.tsx`, `src/lib/api-supabase.ts`, `src/lib/chat/tipos.ts`, `src/lib/chat/som.ts`, `src/lib/chat/api-chat-supabase.ts`, `src/lib/chat/api-chat-demo.ts`, `src/pages/admin/Pessoas.tsx`, `supabase/INSTALAR-TUDO.sql`, `docs/CHAT.md`

### 5. Testar
1. Abra o ELO, clique em **Avisos**: deve aparecer "Avisos na tela, mesmo com o ELO fechado · **Ligado**" (ou o botão **Ativar**).
2. Feche a aba do ELO e peça para alguém mandar uma mensagem para você: o banner do Windows deve aparecer em poucos segundos.
3. Crie uma nota com prazo "Em 1 hora", edite para daqui a 2 minutos e feche a aba: o banner do alarme deve aparecer em até 1 minuto depois do prazo.

## Se os avisos não chegarem com o ELO fechado
- Supabase → **Edge Functions → push → Logs**: se aparecer "não autorizado", o `PUSH_SEGREDO` do passo 2 não é igual ao do passo 3.
- Supabase → SQL Editor: `select * from net._http_response order by id desc limit 5;` mostra as últimas chamadas do banco para a função (status 200 = ok; 401 = senha diferente; 404 = nome da função ou endereço errado).
- No Windows: **Configurações → Sistema → Notificações**: o Chrome/Edge precisa estar liberado, e o "Não incomodar" desligado.
- No Chrome: **Configurações → Sistema → "Continuar executando apps em segundo plano quando o Google Chrome estiver fechado"** ligado. No Edge: **Configurações → Sistema e desempenho → "Continuar executando extensões e aplicativos em segundo plano"** ligado.
