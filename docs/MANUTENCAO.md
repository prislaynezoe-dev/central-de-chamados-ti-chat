# Manutenção do dia a dia

## Tarefas comuns

| Quero… | Como |
|---|---|
| Dar acesso de T.I. a alguém | Tela **Pessoas** → Perfil = Atendente |
| Tirar acesso de quem saiu | Tela **Pessoas** → desmarcar **Ativo** (e bloquear a conta no Microsoft 365) |
| Mudar prazos (SLA) | Supabase → **Table Editor → categorias** → coluna `sla_horas` (prazo da prioridade média; alta = ¼, baixa = 2×) |
| Criar ou editar categoria | **Table Editor → categorias**. Ícones disponíveis: `monitor`, `wifi`, `printer`, `mail`, `layout-grid`, `key-round`, `phone`, `circle-help` |
| Criar artigo de ajuda | **Table Editor → artigos**. No `conteudo`, um passo por linha. Em `palavras_chave`, palavras que as pessoas digitariam ("lento travando pc") |
| Ver por que um e-mail não chegou | Supabase → **Edge Functions → notificar → Logs**, e o painel do Resend |
| Dar poder de moderar o chat | Tela **Pessoas** → marcar **Moderador do chat** |
| Criar ou arquivar canal do chat | Veja docs/CHAT.md, "Gerenciar canais" |
| Ver quem removeu mensagem no chat | Supabase → **Table Editor → moderacao_log** |
| Exportar relatório | Painel da T.I. → filtre → **Exportar CSV** (abre no Excel) |

## Apagar dados de demonstração

No **SQL Editor**:
```sql
delete from chamados where solicitante_id in (select id from profiles where email like '%@demo.local');
delete from mensagens where autor_id in (select id from profiles where email like '%@demo.local');
delete from canais where tipo = 'direto' and criado_por in (select id from profiles where email like '%@demo.local');
delete from auth.users where email like '%@demo.local';
```
Depois, zere a numeração dos protocolos: `delete from protocolo_seq;`

## Backup

O plano gratuito do Supabase não guarda backups automáticos acessíveis. Uma vez por mês (ou no plano Pro, que faz diário):
**Database → Backups**, ou exporte as tabelas `chamados` e `comentarios` em CSV pelo Table Editor.

## Segredo do Entra ID vence!

O segredo criado no passo 2.3 do PUBLICAR.md vence (normalmente em 24 meses). **Coloque um lembrete na agenda um mês antes.** Para renovar: crie um segredo novo no Entra e cole no Supabase (Authentication → Providers → Azure). Se vencer, ninguém consegue entrar com a conta Microsoft.

## Atualizar o sistema

- Mudanças no visual ou nas telas: edite em `src/`, envie para o GitHub e a Vercel publica sozinha.
- Mudanças no banco: crie um arquivo novo em `supabase/migrations/` (ex.: `20270115000001_nova_coluna.sql`) e rode no SQL Editor. Nunca edite o arquivo antigo que já foi rodado.
- Antes de publicar, rode `npm run build` para conferir se não há erros.

## LGPD (boas práticas)

- O sistema guarda só nome, e-mail, setor, ramal e equipamento.
- Anexos ficam em área privada; só o próprio solicitante e a T.I. abrem, por links que expiram em 1 hora.
- Oriente a equipe: **não anexar documentos de clientes** (guias, balancetes, folha). Para mostrar um erro, use print só da mensagem.
- Para apagar os dados de alguém que saiu: no ELO, perfil T.I. → **Pessoas** → **Excluir** (ou, no SQL Editor, `select excluir_usuario('email@da.pessoa');`). O login e o perfil são apagados; os chamados ficam no histórico como "Pessoa excluída". Não exclua direto em Authentication → Users: o banco recusa enquanto a pessoa tiver chamados.

## Custos

| Serviço | Plano gratuito cobre |
|---|---|
| Supabase | 500 MB de banco, 1 GB de anexos, 50 mil usuários. Pausa após 7 dias sem uso (com 60 pessoas usando, não acontece). Pro: US$ 25/mês com backup diário |
| Vercel | Sobra para um site interno |
| Resend | 3.000 e-mails/mês (100/dia) |
