# Atualização v14 · Anexos da T.I. visíveis ao colaborador + inativos não abrem chamado

1. **Supabase → SQL Editor → New query**: cole o conteúdo de `supabase/ATUALIZAR-V14.sql` e clique em **Run** (pode rodar mais de uma vez sem problema).
2. **GitHub**: suba os arquivos (só banco e documentação; o site não muda):
   - `supabase/ATUALIZAR-V14.sql`, `supabase/migrations/20261214000010_anexos_ti_e_inativos.sql`, `supabase/INSTALAR-TUDO.sql`
   - `docs/ATUALIZACAO-V14.md`, `README.md`

O que muda:
- **Anexos**: quando a T.I. responde um chamado com print ou PDF, o colaborador que abriu o chamado agora consegue abrir o arquivo. Antes o link vinha quebrado, porque o arquivo fica na pasta de quem enviou (a T.I.). Anexos de **notas internas** continuam visíveis só para a T.I.
- **Pessoas inativas**: quem está com **Ativo** desmarcado em Pessoas não consegue mais abrir chamado. Na tela aparece: "Seu cadastro está inativo e não pode abrir chamados. Fale com a T.I." Pelo SQL Editor continua liberado.

Como testar:
1. Entre como T.I., responda um chamado de teste anexando uma imagem.
2. Entre como o colaborador que abriu o chamado e abra a imagem na conversa: deve aparecer.
3. Em Pessoas, desmarque **Ativo** de uma conta de teste, entre com ela e tente abrir um chamado: deve aparecer a mensagem acima.
