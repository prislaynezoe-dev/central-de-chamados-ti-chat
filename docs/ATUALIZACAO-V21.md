# Atualização v21 · Chamar atenção, editar mensagem, materiais e foto de perfil

Feita em cima da **v20** (conferida em 22/12: o GitHub está igual a ela).

## O que muda para as pessoas

### Chamar a atenção (como no MSN)
- Nas conversas diretas, o botão **Chamar atenção** fica no topo, ao lado de Notas.
- A tela da outra pessoa **treme por cerca de 1 segundo** e toca um zumbido, em qualquer página do ELO. A sua também treme, para você ver que foi.
- Com o ELO em outra aba ou minimizado, chega o aviso do Windows (se a pessoa ativou os avisos no sino) e a tela treme quando ela voltar.
- Fica registrado na conversa: "Carlos chamou a sua atenção".
- Só dá para chamar **uma vez a cada 30 segundos**. Quem silenciou a conversa não sente o tremor.
- Quem desligou as animações no Windows vê uma borda piscando no lugar do tremor.

### Editar no lugar de apagar
- A lixeira virou um **lápis**. Cada pessoa edita só as próprias mensagens, nos **primeiros 5 minutos**.
- A mensagem mostra **"editada"** ao lado da hora. O texto antigo não fica guardado.
- **Ninguém apaga mais mensagens.** As que já tinham sido apagadas continuam como "Mensagem removida".
- Áudio não tem edição. Em foto ou arquivo, dá para editar a legenda.

### Materiais no Conhecimento
- **T.I.:** Conhecimento → aba **Materiais** → **Enviar material**. Aceita PDF, imagem (PNG, JPG, WebP) e vídeo (MP4, WebM), até **50 MB** cada.
- **PowerPoint e Word:** salve como PDF antes (Arquivo → Salvar como → PDF). O navegador não abre esses formatos.
- Em cada material a T.I. escolhe **quem vê** (todo mundo, ou só Diretoria e gestores) e pode deixar como rascunho.
- **Colaboradores, Diretoria e gestores:** novo item **Conhecimento** no menu da Ajuda T.I. O PDF abre em tela cheia, uma página por vez, com setas; o vídeo toca ali mesmo.
- **Baixar** só aparece para a T.I. Para os outros, clique direito, Ctrl+S e Ctrl+P ficam desligados na apresentação.

> **Importante:** isso impede a cópia no dia a dia, mas nenhum site consegue bloquear 100%. Uma pessoa ainda pode tirar print, filmar a tela ou, com conhecimento técnico, capturar o arquivo que o navegador recebe. Não publique ali o que não pode sair da empresa.

### Foto de perfil ou avatar
- Clique no seu círculo na barra azul (no celular, no topo da Ajuda T.I.) para abrir **Meu perfil**.
- Envie uma foto (dá para posicionar e aproximar) ou escolha um dos **28 avatares**.
- Aparece nas conversas, na busca de pessoas e nos grupos. Os colegas veem a troca ao reabrir o ELO, ou ao voltar para ele depois de alguns minutos.

## Como aplicar (cerca de 5 minutos)

### 1. Banco (Supabase) — faça primeiro
Supabase → **SQL Editor** → **New query** → cole o arquivo inteiro `supabase/ATUALIZAR-V21.sql` → **Run**.

Se o site novo subir antes disso, as conversas não abrem até o SQL ser rodado.

### 2. Site (GitHub → Vercel)
No GitHub, **Add file → Upload files**, e envie os arquivos do zip "só arquivos alterados", mantendo as pastas. **Não esqueça** o `package.json` e o `package-lock.json`, que ficam na raiz: eles trazem o leitor de PDF, e sem eles a publicação na Vercel falha.

A Vercel publica sozinha em 1 a 2 minutos. Não há variável nova, e a Edge Function `push` **não** precisa ser publicada de novo.

### 3. Conferir
1. Numa conversa direta, clique em **Chamar atenção** com um colega online.
2. Envie uma mensagem, clique no lápis e corrija.
3. Em Conhecimento → Materiais, envie um PDF. Depois entre como colaborador e abra.
4. Clique no seu círculo na barra azul e escolha um avatar.

## Espaço e tráfego no Supabase

No plano gratuito do Supabase são 50 MB por arquivo, 1 GB guardado no total e 5 GB de tráfego por mês (consultado em 22/12/2026 em supabase.com/pricing). Um vídeo de 50 MB visto por 60 pessoas gasta cerca de 3 GB. Prefira vídeos curtos em 720p. No plano Pro os limites são bem maiores; para aceitar arquivos acima de 50 MB, mude o limite geral em Storage → Settings, o da pasta `materiais` e o `LIMITE_MATERIAL` em `src/lib/materiais.ts`.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| "Esta parte ainda não foi ativada no banco" ou as conversas não abrem | Faltou rodar o `ATUALIZAR-V21.sql`. |
| A Vercel mostra erro com `pdfjs-dist` | Faltou subir `package.json` e `package-lock.json`. |
| O vídeo não toca | Converta para MP4 (H.264) e envie de novo. |
| "O arquivo é maior do que o Supabase aceita" | Passou de 50 MB. Exporte em 720p ou divida em partes. |
