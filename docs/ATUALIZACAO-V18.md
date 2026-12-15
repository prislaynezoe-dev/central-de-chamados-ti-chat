# Atualização v18 · Notificações, anexos Excel e mais segurança

Aplique antes, em ordem, a v14, v15, v16 e v17, se ainda não aplicou.

## O que muda

**Sino de notificações (barra lateral; no celular, aba "Avisos")**
- Mostra as conversas do chat com mensagens não lidas e cada nova etapa dos seus chamados.
- Etapas que geram aviso: chamado aberto, mudança de status, responsável definido, nova mensagem na conversa do chamado e avaliação. A T.I. recebe aviso de cada chamado novo e das respostas dos colaboradores.
- "Marcar todas como lidas". Os avisos ficam guardados por 90 dias.
- No rodapé do sino, cada pessoa escolhe: avisos na tela e som.

**Aviso na tela e som**
- Com o ELO minimizado, em outra aba ou atrás de outro programa, aparece a notificação do Windows/macOS. Clicar nela abre a conversa ou o chamado.
  Cada pessoa precisa clicar uma vez em **Avisos → Ativar** e aceitar o pedido do navegador.
- Som a cada nova mensagem do chat (agora também com a conversa aberta) e a cada novo aviso de chamado. Conversas silenciadas continuam sem som.

**Anexos em Excel**: .xlsx, .xls e .csv, até 10 MB, na Ajuda T.I. (abrir chamado e conversa) e na Comunicação. Planilhas com macro (.xlsm) continuam bloqueadas.

**Segurança**
- Pessoa com **Ativo** desmarcado não entra mais no ELO (o login é bloqueado na hora; quem estava com a tela aberta perde o acesso em até 1 hora). Também deixa de ler e enviar no chat, comentar e enviar arquivos. Marcar **Ativo** de novo libera.
- Ninguém sem login consegue chamar funções do banco. Rotinas de manutenção só rodam pelo próprio banco.
- Campos que só o sistema preenche (datas, avaliação, resolvido em) não podem ser forçados por quem abre chamado. Um anexo só pode apontar para um arquivo da própria pessoa.
- A função de e-mail recusa qualquer chamada sem a senha `WEBHOOK_SECRET` (antes aceitava, se a senha não estivesse configurada).
- O site passa a enviar cabeçalhos de proteção (bloqueio de scripts de fora, de abrir o ELO dentro de outro site etc.).

## Como aplicar

1. **Supabase → SQL Editor → New query**: cole `supabase/ATUALIZAR-V18.sql` e clique em **Run** (pode rodar de novo sem problema).
2. **Função de e-mail dos chamados** (ficou mais protegida): Supabase → **Edge Functions → notificar → Code**, troque o conteúdo pelo de `supabase/functions/notificar/index.ts` e clique em **Deploy**.
   (Ou, pelo terminal: `npx supabase functions deploy notificar --no-verify-jwt`.)
   Confira em **Edge Functions → Secrets** que `WEBHOOK_SECRET` existe e é a mesma senha dos webhooks. Sem ela, nenhum e-mail sai.
3. **Limpeza dos avisos (opcional)**, no SQL Editor:
   ```sql
   select cron.schedule('limpar-notificacoes', '0 6 * * *', $$select limpar_notificacoes()$$);
   ```
4. **GitHub**: suba os arquivos abaixo (ou a pasta inteira). O Vercel publica sozinho. Faça o passo 1 antes.
   - Novos: `src/components/Sino.tsx`, `src/lib/notificacoes.tsx`, `src/lib/aviso-tela.ts`, `src/lib/anexos.ts`, `public/_headers`, `supabase/ATUALIZAR-V18.sql`, `supabase/migrations/20261214000014_notificacoes_excel_seguranca.sql`, `docs/ATUALIZACAO-V18.md`
   - Alterados: `vercel.json`, `src/main.tsx`, `src/App.tsx`, `src/components/Modulos.tsx`, `src/components/Conversa.tsx`, `src/components/chat/JanelaConversa.tsx`, `src/components/chat/pecas.tsx`, `src/pages/Chamado.tsx`, `src/pages/NovoChamado.tsx`, `src/pages/Entrar.tsx`, `src/lib/api.ts`, `src/lib/api-supabase.ts`, `src/lib/api-demo.ts`, `src/lib/types.ts`, `src/lib/chat/contexto.tsx`, `src/lib/chat/tipos.ts`, `src/lib/chat/api-chat-supabase.ts`, `src/lib/chat/api-chat-demo.ts`, `supabase/functions/notificar/index.ts`, `supabase/INSTALAR-TUDO.sql`, `docs/PUBLICAR.md`, `README.md`

## Ajustes recomendados no painel do Supabase (Authentication)

- **Sign In / Providers → Email**: deixe **Confirm email** ligado.
- **Attack Protection**: ligue **Prevent use of leaked passwords** (se o seu plano tiver) e mantenha o CAPTCHA se já usa.
- **Password**: tamanho mínimo de 10 caracteres.
- Nunca coloque a chave **service_role** no site ou no GitHub; o site usa só a chave **anon**.

## Se algo não carregar depois de publicar

Os cabeçalhos de proteção liberam só o próprio site, o Supabase (`*.supabase.co`) e as fontes do Google.
Se você usa um domínio próprio para o Supabase, ou outro serviço no site, troque no `vercel.json` (`Content-Security-Policy`) ou me peça o ajuste.
