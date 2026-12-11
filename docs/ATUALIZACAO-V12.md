# Atualização v12: Gerenciar canais e grupos para T.I., Diretoria e gestores

## O que mudou
- O botão **Gerenciar** (Comunicação) e a engrenagem dentro de canais/grupos aparecem para:
  **T.I.** (acesso total), **Diretoria** (setor) e **gestores** (perfil "diretoria e gestores").
- A lista mostra todos os canais e grupos, inclusive os que a pessoa não participa.
- Quem cria um grupo entra nele automaticamente.

## Como aplicar (UM arquivo só)
1. Supabase → **SQL Editor** → New query → cole o arquivo inteiro `supabase/ATUALIZAR-V4-ATE-V12.sql` → **Run**.
   - Pode rodar mesmo que já tenha rodado alguma atualização antes.
   - No fim aparece uma conferência: `salvar_grupo_versoes = 1` e `lista_canais_ok = 1` significam que deu certo.
2. GitHub → envie o conteúdo da pasta `elo` → **Commit changes** → espere o Vercel publicar (1 a 2 min).
3. No site, saia e entre de novo (para o seu perfil ser recarregado).

## Conferir o seu próprio acesso
No SQL Editor:
```sql
select email, perfil, gestor from profiles order by perfil, email;
```
Você precisa estar com `perfil = admin`. Se não estiver:
```sql
update profiles set perfil = 'admin' where email = 'SEU-EMAIL-AQUI';
```
