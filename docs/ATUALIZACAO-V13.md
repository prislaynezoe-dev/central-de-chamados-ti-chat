# Atualização v13 · Botão "Excluir" em Pessoas

1. **Supabase → SQL Editor → New query**: cole o conteúdo de `supabase/EXCLUIR-USUARIO.sql` e clique em **Run** (uma vez só; se já rodou antes, rode de novo — ele atualiza).
2. **GitHub**: suba os arquivos alterados (ou a pasta inteira) — o Vercel publica sozinho.
   - `src/pages/admin/Pessoas.tsx`
   - `src/lib/api.ts`, `src/lib/api-supabase.ts`, `src/lib/api-demo.ts`
   - `supabase/EXCLUIR-USUARIO.sql`, `supabase/migrations/20261211000009_excluir_usuario.sql`, `supabase/INSTALAR-TUDO.sql`
3. No ELO, perfil T.I. → **Pessoas** → botão **Excluir** na linha da pessoa.

O que a exclusão faz: apaga o login e o perfil, apaga os chamados que a pessoa abriu, tira o nome dela de mensagens/comentários (ficam sem autor) e remove a linha do cadastro_previo.
Só a T.I. vê o botão; ninguém consegue excluir a própria conta.
Para quem saiu da empresa, prefira desmarcar **Ativo** (guarda o histórico).
