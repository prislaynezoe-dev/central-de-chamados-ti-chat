# Atualização v6: textos, perfis e visual

- Tela de login nova: faixa da marca com o título **CENTRAL DE AJUDA T.I.** em maiúsculas e os ramais da T.I. (**7704** ou **7710**).
- Marca própria (monograma "TI"), fonte Instrument Sans, cantos mais discretos, cartões com contorno fino e textos explicativos justificados.
- Perfis com nomes simples, na planilha e na tela Pessoas: **admin** (acesso total), **diretoria e gestores** (publicam no #avisos), **ti** (atende os chamados) e **colaborador**.
- "Suporte Hardware (terceirizado)" passa a se chamar **Suporte Redes (Deivid)**.

## Como aplicar
1. Supabase → **SQL Editor** → rode, nesta ordem, os que ainda não rodou:
   `20261210000004_grupos_e_senha.sql`, `20261210000005_gestores.sql` e `20261210000006_perfis_planilha.sql`.
2. GitHub → Add file → Upload files → arraste **todo o conteúdo** da pasta `central-chamados` → **Commit changes**.
