# Central de Comunicação (chat): como ativar e publicar

## Resumo

- **Nenhuma variável de ambiente nova.** O chat usa o mesmo Supabase (`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`) que a Central de T.I. já usa.
- **Nenhuma conta nova.** O tempo real é o **Supabase Realtime**, que já vem no seu projeto Supabase. A conexão fica entre o navegador e o Supabase, então a Vercel não precisa manter nada aberto.
- **Custo:** o plano gratuito do Supabase aguenta 200 conexões ao mesmo tempo e 2 milhões de mensagens de tempo real por ciclo. Para 60 pessoas sobra bastante.

## Passo a passo (cerca de 15 minutos)

### 1. Atualizar o banco
1. Supabase → **SQL Editor** → **New query**.
2. Cole o conteúdo inteiro de `supabase/migrations/20261209000002_chat.sql` e clique em **Run**.
   - Cria os canais #avisos, #geral, #social e um canal para cada setor.
   - Todo mundo entra automaticamente nos canais gerais e no canal do próprio setor.
   - Liga o tempo real na tabela de mensagens e cria a pasta segura de anexos `chat` (só imagens e PDF, até 10 MB).
3. *(Opcional, só em ambiente de teste)* rode `supabase/chat-demo-data.sql` para ter conversas de exemplo. Ele usa as pessoas fictícias de `demo-data.sql`.

### 2. Conferir o tempo real
Supabase → **Database → Publications** → `supabase_realtime`: a tabela **mensagens** deve estar ligada. (O passo 1 já faz isso; é só conferir.)

### 3. Publicar a nova versão do site
- **Com GitHub + Vercel:** substitua os arquivos do repositório pelos desta versão e envie (`git push`). A Vercel publica sozinha em cerca de 1 minuto.
- **Sem GitHub:** na pasta do projeto rode `npm install` e depois `npm run build`. Na Vercel, abra o projeto → **Deployments** e envie de novo, ou use a Vercel CLI: `npx vercel --prod`.

As variáveis de ambiente na Vercel continuam as mesmas. Não precisa mexer em nada lá.

### 4. Apagar o histórico antigo automaticamente (opcional, recomendado)
O padrão é guardar as mensagens por **2 anos** (730 dias). Para mudar:
```sql
update chat_config set retencao_dias = 365;  -- 1 ano, por exemplo
```
Para a limpeza rodar sozinha toda madrugada (o `pg_cron` já foi ativado no passo 6 do PUBLICAR.md):
```sql
select cron.schedule('retencao-chat', '0 6 * * *', $$select aplicar_retencao_chat()$$);
```

### 5. Editar mensagens (a partir da v21, no lugar de apagar)
- Cada pessoa só edita **as próprias mensagens**, e só nos **primeiros 5 minutos** (função `editar_mensagem`). A mensagem fica marcada como "editada".
- Ninguém apaga mensagens. As apagadas antes da v21 continuam como "Mensagem removida".
- O registro antigo de remoções feitas por moderadores continua guardado na tabela `moderacao_log`.
- Conversas diretas continuam privadas: nem o administrador lê as conversas diretas dos outros.

### 6. Áudio e emojis (a partir da v20)
- **Mensagem de voz** só nas conversas diretas (privadas). Até 5 minutos por áudio. Fica guardada na mesma pasta `chat` do Storage, com o mesmo link temporário de 1 hora e as mesmas regras de quem pode ver.
- O banco recusa áudio em canais e grupos (regra na tabela `mensagens` e no Storage).
- O site precisa do cabeçalho `Permissions-Policy: microphone=(self)` (está no `vercel.json`).
- **Emojis** funcionam em todas as conversas. São texto comum: não precisam de nada no banco.

### 7. Chamar a atenção (a partir da v21)
- Só em conversas diretas, uma vez a cada 30 segundos (regra no banco, coluna `mensagens.chamada`).
- É uma mensagem comum: conta como não lida e gera o aviso push.

## Gerenciar canais (administrador)

Pelo Supabase → **Table Editor**:

| Quero… | Como |
|---|---|
| Criar um canal para todos | Tabela `canais` → **Insert row**: `nome` (ex.: `projetos`), `descricao`, `tipo` = `geral`, `privado` = false. Todo mundo entra sozinho. |
| Criar um grupo só para algumas pessoas (ou de avisos, em que só gestores escrevem) | No app, em **Comunicação → Grupos** (só administradores). Veja docs/ATUALIZACAO-V4.md. |
| Arquivar um canal | Tabela `canais` → `arquivado` = true. Ele some da lista, mas o histórico fica guardado. |
| Deixar um canal só de leitura | `somente_leitura` = true (só a Diretoria e os administradores postam). |
| Criar um setor novo | Tabela `setores`. O canal do setor é criado automaticamente. |

## Como funciona (para a T.I.)

- **Tabelas:** `canais`, `canal_membros` (com `ultima_leitura` para contar as não lidas), `mensagens` (com índice por canal para a rolagem infinita), `reacoes` (já criada para a Fase 2), `moderacao_log` e `chat_config`.
- **Segurança:** as regras ficam no banco (RLS), não só na tela. Cada pessoa só lê e recebe em tempo real as mensagens das conversas de que participa. Só posta em #avisos quem é da Diretoria ou administrador. Os anexos só abrem por links temporários (1 hora), e só para membros da conversa.
- **Texto seguro:** o texto nunca é tratado como HTML, por isso não há risco de XSS. Só viram link endereços `http(s)://`. O banco remove caracteres invisíveis que poderiam disfarçar o texto.
- **Online:** usa o Presence do Supabase Realtime. Some cerca de 30 segundos depois que a pessoa fecha o app.
- **Mudou alguém de setor?** Basta alterar na tela Pessoas: a pessoa sai do canal do setor antigo e entra no novo. Quem é desativado sai dos canais.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| "Esta parte ainda não foi ativada no banco" | Faltou o passo 1. |
| Mensagens só aparecem depois de atualizar a página | Confira o passo 2 (publicação `supabase_realtime`). |
| Anexo não envia | Confira se o bucket `chat` existe em **Storage**. O limite é 10 MB: imagens, PDF, Excel e (nas conversas diretas) áudio. |
| Alguém não vê o canal do setor | Confira o setor da pessoa na tela Pessoas. |
