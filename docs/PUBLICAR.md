# Como publicar (passo a passo)

Tempo estimado: 1 a 2 horas, uma única vez. Tudo cabe nos planos gratuitos para ~60 pessoas.

Você vai criar 4 contas: **Supabase** (banco e login), **Microsoft Entra** (já existe no seu Microsoft 365), **Resend** (e-mails) e **Vercel** (site no ar).

---

## 1. Banco de dados no Supabase

1. Crie uma conta em https://supabase.com e clique em **New project**. Região: **South America (São Paulo)**. Guarde a senha do banco num lugar seguro.
2. Abra **SQL Editor** → **New query**. Copie e cole o conteúdo inteiro de **`supabase/INSTALAR-TUDO.sql`** e clique em **Run**. Isso já cria tudo: chamados, chat, setores, categorias, artigos de ajuda e a planilha de colaboradores.
3. *(Só para referência: esse arquivo é a junção destes, na ordem. Não precisa rodá-los de novo.)* `supabase/migrations/20261209000001_schema.sql` e depois:
   - `supabase/seed.sql`: setores, categorias e artigos de ajuda.
   - `supabase/migrations/20261209000002_chat.sql`: o chat (detalhes em CHAT.md).
   - `supabase/migrations/20261209000003_cadastro_previo.sql`: a planilha de colaboradores.
4. **Em produção, NÃO rode** `demo-data.sql` nem `chat-demo-data.sql`. Eles criam pessoas e conversas fictícias e só servem para teste.
5. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.

## 2. Login com a conta Microsoft 365 (Entra ID)

No portal https://entra.microsoft.com (com uma conta administradora do Microsoft 365):

1. **Identidade → Aplicativos → Registros de aplicativo → Novo registro**.
   - Nome: `ELO`
   - Tipos de conta: **Somente contas deste diretório organizacional** (só gente da empresa).
   - URI de redirecionamento: tipo **Web**, valor `https://SEU-PROJETO.supabase.co/auth/v1/callback` (troque SEU-PROJETO pelo endereço do passo 1.5).
2. Na página do aplicativo, copie a **ID do aplicativo (cliente)** e a **ID do diretório (locatário)**.
3. **Certificados e segredos → Novo segredo do cliente** (validade de 24 meses). Copie o **Valor** (não o ID). Anote na agenda a data de vencimento!
4. **Manifesto**: em `optionalClaims`, dentro de `idToken`, adicione as declarações `email` e `xms_edov` (e `xms_edov` também em `accessToken`). Isso garante que o e-mail chegue corretamente.
5. No Supabase: **Authentication → Sign In / Providers → Azure**: ative, cole a ID do cliente e o segredo, e em **Azure Tenant URL** coloque `https://login.microsoftonline.com/ID-DO-LOCATARIO`.

Referência oficial: https://supabase.com/docs/guides/auth/social-login/auth-azure

> Quem não tem conta Microsoft pode entrar com e-mail e senha: em **Authentication → Users → Add user** você cria a pessoa e ela troca a senha em "Esqueci minha senha".

## 3. Publicar o site na Vercel

1. Coloque esta pasta num repositório do GitHub (privado).
2. Em https://vercel.com, **Add New → Project**, escolha o repositório.
3. Em **Environment Variables**, adicione:
   - `VITE_SUPABASE_URL` = Project URL do Supabase
   - `VITE_SUPABASE_ANON_KEY` = chave anon public
4. Clique em **Deploy**. Em 1 minuto você recebe um endereço como `https://central-chamados.vercel.app` (dá para usar um domínio próprio, ex.: `ajuda.suaempresa.com.br`, em Settings → Domains).
5. De volta ao Supabase, **Authentication → URL Configuration**:
   - **Site URL**: o endereço do site.
   - **Redirect URLs**: adicione `https://SEU-SITE/**`.

Sem GitHub? Rode `npm run build` e arraste a pasta `dist` em https://app.netlify.com/drop (já vai o arquivo `_redirects` necessário). Nesse caso, crie um arquivo `.env` com as duas variáveis **antes** do build.

## 4. Cadastrar os colaboradores reais (planilha)

1. Preencha a planilha `colaboradores-cadastro.xlsx`, com uma linha por pessoa: e-mail do Microsoft 365, nome, setor, perfil, ramal e equipamento. **Coloque você mesmo com perfil `admin`.**
2. Salve como **CSV UTF-8**.
3. No Supabase: **Table Editor → cadastro_previo → Insert → Import data from CSV**.
4. Entre no site com a sua conta Microsoft. Você já entra como administrador, e aparecem **Painel** e **Pessoas**.
5. Cada colega, no primeiro login, já entra com o setor, o ramal e o perfil certos, e nos canais certos do chat. Para corrigir alguém depois, use a tela **Pessoas**.

## 5. E-mails de notificação (Resend)

1. Crie conta em https://resend.com, adicione e verifique o domínio da empresa (**Domains**: ele mostra registros DNS para cadastrar). Gere uma **API Key**.
2. No seu computador, com o Node instalado, dentro desta pasta:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU-PROJETO
   npx supabase secrets set RESEND_API_KEY=re_xxx EMAIL_REMETENTE="ELO <ti@suaempresa.com.br>" EMAIL_TI=ti@suaempresa.com.br APP_URL=https://SEU-SITE WEBHOOK_SECRET=invente-uma-senha-longa
   npx supabase functions deploy notificar --no-verify-jwt
   ```
   `EMAIL_TI` recebe o aviso de cada chamado novo (pode ser uma lista/grupo do Microsoft 365).
3. No Supabase, **Database → Webhooks** (ou Integrations → Database Webhooks) → **Create a new hook**, duas vezes:
   - Nome `notificar-eventos`, tabela `chamado_eventos`, evento **Insert**, tipo **Supabase Edge Functions**, função `notificar`, e em **HTTP Headers** adicione `x-webhook-secret` com a mesma senha do passo anterior.
   - Nome `notificar-comentarios`, tabela `comentarios`, mesmas opções.

## 6. Encerramento automático (5 dias úteis)

1. **Database → Extensions**: ative `pg_cron`.
2. **SQL Editor**:
   ```sql
   select cron.schedule('encerrar-chamados', '0 9 * * 1-5', $$select encerrar_chamados_sem_resposta()$$);
   ```
   Roda de segunda a sexta às 6h (horário de Brasília).
3. Limpeza dos avisos do sino com mais de 90 dias:
   ```sql
   select cron.schedule('limpar-notificacoes', '0 6 * * *', $$select limpar_notificacoes()$$);
   ```

## 7. Checklist antes de liberar para todos

- [ ] Entrei com a conta Microsoft e virei admin.
- [ ] Abri um chamado de teste pelo celular e recebi o e-mail.
- [ ] Respondi como T.I. e o colaborador recebeu o e-mail.
- [ ] Apaguei os dados de demonstração (se usei).
- [ ] Coloquei o link no Teams/intranet e como página inicial do navegador da empresa.
