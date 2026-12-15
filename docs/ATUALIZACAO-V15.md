# Atualização v15 · Excluir pessoa sem perder o histórico

Antes, o botão **Excluir** (Pessoas) apagava os chamados que a pessoa tinha aberto.
Agora os chamados **ficam**, anonimizados.

## Como aplicar

Aplique antes a v14 (anexos da T.I. e inativos), se ainda não aplicou. As duas não se atrapalham.

1. **Supabase → SQL Editor → New query**: cole o conteúdo de `supabase/EXCLUIR-USUARIO.sql` e clique em **Run**.
   Pode rodar mais de uma vez sem problema. Não apaga nem altera nenhum dado existente.
2. **GitHub**: suba os arquivos alterados — o Vercel publica sozinho.
   - `src/lib/types.ts`, `src/lib/api-supabase.ts`, `src/lib/api-demo.ts`
   - `src/pages/admin/Pessoas.tsx`
   - `supabase/EXCLUIR-USUARIO.sql`, `supabase/INSTALAR-TUDO.sql`
   - `supabase/migrations/20261214000011_excluir_sem_perder_historico.sql` (novo)
   - `docs/ATUALIZACAO-V15.md` (novo), `docs/MANUTENCAO.md`

Faça o passo 1 antes do 2 (o site novo espera a coluna `comentarios.autor_excluido`).

## O que a exclusão faz agora

- Apaga o login e o perfil da pessoa e a linha dela no cadastro_previo.
- Os chamados que ela abriu continuam no painel da T.I., com solicitante **"Pessoa excluída"**:
  sem nome, setor, ramal ou equipamento. Descrição, conversa, anexos, datas, prazos e avaliação ficam.
- Chamados dela que ainda estavam abertos são **encerrados** (resolvidos) com a nota automática
  "A pessoa que abriu este chamado foi excluída do ELO. Chamado encerrado automaticamente."
- Comentários dela aparecem como "Pessoa excluída". Se quem foi excluído era da T.I., os comentários
  continuam marcados como da T.I., também como "Pessoa excluída".
- O texto escrito (descrição e conversa) não é alterado, mesmo que cite o nome da pessoa.
- A data de "atualizado em" dos chamados já resolvidos não muda.
- Chamados apagados pela versão anterior (v13) não podem ser recuperados.

Para quem só saiu da empresa, continua valendo: prefira desmarcar **Ativo**.
