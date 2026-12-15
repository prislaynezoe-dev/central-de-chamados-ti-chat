# Atualização v16 · Prazo (SLA) só em horário comercial + tela "Prazos"

Aplique antes a v14 (anexos da T.I. e inativos) e a v15 (excluir pessoa), se ainda não aplicou. A v16 não mexe no que elas fizeram.

1. **Supabase → SQL Editor → New query**: cole o conteúdo de `supabase/ATUALIZAR-V16.sql` e clique em **Run** (pode rodar de novo sem problema).
2. **GitHub**: suba os arquivos abaixo (ou a pasta inteira) — o Vercel publica sozinho.
   - Novos: `src/pages/admin/Prazos.tsx`, `src/lib/expediente.ts`, `supabase/ATUALIZAR-V16.sql`, `supabase/migrations/20261214000012_horario_comercial.sql`, `docs/ATUALIZACAO-V16.md`
   - Alterados: `src/App.tsx`, `src/components/Layout.tsx`, `src/lib/api.ts`, `src/lib/api-supabase.ts`, `src/lib/api-demo.ts`, `src/lib/types.ts`, `supabase/INSTALAR-TUDO.sql`
   - Faça o passo 1 antes do 2 (a tela Prazos precisa das tabelas novas).
3. No ELO, perfil T.I. → menu **Prazos**: confira o horário, inclua os feriados da cidade/estado e ajuste as horas por categoria.

## O que muda
- O prazo de cada chamado novo conta só as horas de trabalho. Padrão: segunda a sexta, 08:00–18:00, almoço 12:00–13:00 (9 h por dia), horário de Brasília.
  Ex.: chamado de 8 h aberto sexta às 17:00 vence segunda às 16:00 (antes vencia sábado à 01:00).
- Feriados nacionais de 2026–2027 já vêm cadastrados (Carnaval incluído como folga). Feriados municipais/estaduais: incluir na tela.
- Quando o chamado sai de "Aguardando solicitante", o prazo é empurrado pelo tempo útil que ficou pausado (antes a tela dizia "Pausado", mas o prazo não mudava).
- A T.I. pode mudar as horas de cada categoria pela tela (antes só pelo Table Editor do Supabase). Alta = 1/4 do tempo (mín. 1 h), baixa = o dobro, como já era.
- Desmarcando "Contar o prazo só em horário comercial", volta a ser prazo corrido 24 h.

## O que NÃO muda
- Chamados já abertos mantêm o prazo que tinham. Mudanças na tela valem para chamados novos.
- Mudar a prioridade de um chamado continua não recalculando o prazo.
- O encerramento automático após 5 dias úteis sem resposta continua contando seg–sex (não olha a lista de feriados).
