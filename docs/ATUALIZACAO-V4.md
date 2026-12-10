# Atualização v4: grupos no chat e senha provisória

## O que mudou
- **Login só com e-mail e senha.** O botão da Microsoft fica escondido até você criar a variável `VITE_LOGIN_MICROSOFT=sim` no Vercel (depois de configurar o Azure).
- **Senha provisória.** Quem entra pela primeira vez com e-mail e senha é obrigado a criar uma senha própria.
- **Trocar minha senha.** Ícone de chave na barra lateral (no computador) ou no topo (no celular).
- **"Esqueci minha senha"** orienta a pessoa a pedir uma senha provisória à T.I. Quando o envio de e-mail estiver configurado, crie `VITE_RECUPERAR_SENHA_EMAIL=sim` para mandar o link por e-mail.
- **Pessoas → "Pedir senha nova".** Depois de definir uma senha provisória no Supabase para alguém, marque essa opção para a pessoa criar uma senha nova ao entrar.
- **Grupos no chat.** Administradores veem o botão **Grupos** em Comunicação. Lá dá para:
  - criar um grupo e escolher os participantes (um a um, por setor ou todos);
  - marcar **"Só gestores enviam mensagens"** e escolher os gestores, que são os únicos que escrevem (bom para grupos de avisos);
  - editar ou arquivar um grupo (pela lista ou pela engrenagem dentro do grupo).
  O #avisos continua como antes: só a Diretoria e os administradores publicam.

## Como aplicar (quem já instalou a v3)
1. **Banco.** No Supabase, abra **SQL Editor** → New query, cole o arquivo `supabase/migrations/20261210000004_grupos_e_senha.sql` inteiro e clique em **Run**. Pode rodar mais de uma vez sem problema.
2. **Código.** No GitHub, envie os arquivos desta versão por cima dos antigos (Add file → Upload files) e faça o commit. O Vercel publica sozinho em 1 a 2 minutos.

Num banco novo, use só o `supabase/INSTALAR-TUDO.sql`, que já inclui esta atualização.

## Observação
Contas criadas **antes** desta atualização não são obrigadas a trocar a senha. Se quiser, marque "Pedir senha nova" para elas em Pessoas.
