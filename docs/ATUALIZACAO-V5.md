# Atualização v5: gestores no #avisos

- Nova marcação **Gestor** em **Pessoas** (e coluna `gestor` na planilha).
- No **#avisos** podem publicar a Diretoria, os administradores e quem estiver marcado como Gestor.
- Nos **grupos** (botão Grupos, só para administradores), os gestores de cada grupo continuam sendo escolhidos no próprio grupo.

## Como aplicar
1. Supabase → **SQL Editor** → cole `supabase/migrations/20261210000005_gestores.sql` → **Run**.
   (Se ainda não rodou a v4, rode antes o `20261210000004_grupos_e_senha.sql`.)
2. GitHub → envie o conteúdo da pasta por cima (Add file → Upload files) → **Commit changes**.
3. No app: **Pessoas** → marque **Gestor** em quem deve publicar no #avisos.
