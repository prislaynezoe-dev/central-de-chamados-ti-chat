# Atualização v17 · Base de conhecimento e respostas prontas

Nova tela **Conhecimento** (só T.I.) para criar e editar, sem abrir o Supabase:

- **Artigos de ajuda**: título, resumo, categoria, passo a passo e palavras-chave. São os artigos que aparecem sozinhos para o colaborador enquanto ele descreve o problema ao abrir um chamado.
  - Desmarque **Publicado** para guardar como rascunho (some das sugestões).
  - **Testar sugestão**: escreva uma frase como o colaborador escreveria e veja qual artigo apareceria para ele.
  - Cada artigo mostra **"Evitou N chamados"**: quantas vezes alguém clicou em "Resolveu! Não preciso mais".
- **Respostas prontas**: textos que a T.I. insere na conversa do chamado pelo botão **Respostas prontas** (ao lado de Anexar). `{nome}` vira o primeiro nome de quem abriu o chamado. As da categoria do chamado aparecem primeiro; dá para ajustar o texto antes de enviar.

## Como aplicar

Aplique antes, em ordem, a v14 (anexos e inativos), a v15 (excluir pessoa) e a v16 (prazos em horário comercial), se ainda não aplicou.

1. **Supabase → SQL Editor → New query**: cole o conteúdo de `supabase/ATUALIZAR-V17.sql` e clique em **Run** (pode rodar de novo sem problema).
2. **GitHub**: suba os arquivos abaixo (ou a pasta inteira). O Vercel publica sozinho.
   - Novos: `src/pages/ti/Conhecimento.tsx`, `supabase/ATUALIZAR-V17.sql`, `supabase/migrations/20261214000013_base_conhecimento.sql`, `docs/ATUALIZACAO-V17.md`
   - Alterados: `src/App.tsx`, `src/components/Layout.tsx`, `src/components/Conversa.tsx`, `src/pages/Chamado.tsx`, `src/pages/NovoChamado.tsx`, `src/lib/types.ts`, `src/lib/api.ts`, `src/lib/api-supabase.ts`, `src/lib/api-demo.ts`, `src/lib/demo-dados.ts`, `src/lib/sugestoes.ts`, `supabase/INSTALAR-TUDO.sql`, `docs/MELHORIAS.md`
   - Faça o passo 1 antes do 2 (a tela nova precisa da tabela `respostas_prontas`).
3. No ELO, perfil T.I. → menu **Conhecimento**.

## O que muda no banco

- `artigos`: novas colunas `resolveu` (contador) e `atualizado_por`; `atualizado_em` passa a ser atualizado sozinho a cada edição.
- Nova tabela `respostas_prontas` (só a T.I. lê e edita), já com 6 respostas de exemplo.
- Funções `artigo_resolveu` e `resposta_pronta_usada` (só somam contadores).
- Os artigos que já existem continuam iguais. Quem edita: perfis atendente e admin (mesma regra que já existia no banco).

## Pequeno ajuste na sugestão

A sugestão automática agora também olha o **resumo** do artigo (com peso menor que título e palavras-chave). O resto da regra é igual: no máximo 1 artigo, priorizando a categoria escolhida.
