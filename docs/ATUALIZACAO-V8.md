# Atualização v8: textos do login, perfis finais e canais

- Login: "Bem-vindo ao ELO", "CENTRAL DE AJUDA • COMUNICAÇÃO" e frase principal em minúsculas.
- Perfis (planilha e tela Pessoas):
  - **ti**: acesso total (chamados, painel, pessoas, criar/editar/arquivar canais e grupos, moderar o chat). Quem era "atendente" vira T.I. com acesso total.
  - **diretoria e gestores**: acesso normal e podem publicar no #avisos.
  - **colaborador**: Ajuda T.I., conversas e canais; não publica no #avisos.
- Comunicação → **Gerenciar** (só T.I.): criar **canal** (toda a empresa participa, inclusive quem entrar depois) ou **grupo** (pessoas escolhidas), com a opção "Só gestores enviam mensagens".

## Como aplicar
1. Supabase → SQL Editor → rode `supabase/migrations/20261210000007_perfis_ti_canais.sql` (e antes os 0004, 0005 e 0006, se ainda não rodou).
2. GitHub → envie o conteúdo da pasta `elo` → Commit.
