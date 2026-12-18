# Atualização v20 · Áudio nas conversas privadas e emojis

Feita em cima da **v19** (que já está no GitHub).

## O que muda para as pessoas

### 🎤 Mensagem de voz (só nas conversas privadas)
- Numa conversa direta, com o campo de texto vazio, o botão azul vira um **microfone**.
- Clique no microfone: o navegador pede permissão para usar o microfone na **primeira vez** (clique em **Permitir**).
- Enquanto grava aparece uma barra vermelha com o tempo. **Enviar** manda o áudio; a **lixeira** (ou a tecla Esc) descarta.
- Máximo de **5 minutos** por áudio. Áudios com menos de 1 segundo são descartados.
- Quem recebe ouve no próprio balão: play/pausa, barra para avançar e velocidade **1x, 1,5x e 2x**. Só um áudio toca por vez.
- Dá para **responder** um áudio e **apagar** o próprio áudio nos primeiros 5 minutos, como qualquer mensagem.
- Nos canais e grupos **não** aparece o microfone (o banco também bloqueia áudio fora das conversas diretas).
- O aviso no celular (push) mostra "📎 Mensagem de voz (0:12)".

### 😀 Emojis (conversas privadas, grupos e canais)
- Novo botão de **carinha** ao lado do campo de mensagem.
- Abas: Usados recentemente, Carinhas, Gestos e pessoas, Corações e símbolos, Trabalho, Comida e diversos.
- O emoji entra onde está o cursor. Dá para escolher vários seguidos; clique fora ou aperte Esc para fechar.

## Como aplicar (cerca de 5 minutos)

### 1. Banco (Supabase)
Supabase → **SQL Editor** → **New query** → cole o arquivo inteiro `supabase/ATUALIZAR-V20.sql` → **Run**.
- Libera arquivos de áudio na pasta `chat` do Storage (os anexos dos chamados não mudam).
- Garante que áudio só seja aceito em conversa direta.

### 2. Site (GitHub → Vercel)
Suba no GitHub (Add file → Upload files), mantendo as pastas, estes arquivos:

| Arquivo | O que é |
|---|---|
| `src/components/chat/Audio.tsx` | **novo**: gravador e player de áudio |
| `src/components/chat/Emojis.tsx` | **novo**: seletor de emojis |
| `src/components/chat/JanelaConversa.tsx` | botões de microfone e emoji |
| `src/components/chat/pecas.tsx` | balão mostra o player de áudio |
| `src/lib/chat/tipos.ts` | regras do áudio |
| `src/lib/chat/api-chat-supabase.ts` | envio do áudio |
| `src/lib/chat/api-chat-demo.ts` | envio do áudio (modo demonstração) |
| `vercel.json` e `public/_headers` | **importante**: liberam o microfone no site (antes estava bloqueado por segurança) |
| `supabase/ATUALIZAR-V20.sql`, `supabase/migrations/20261218000016_chat_audio.sql`, `supabase/INSTALAR-TUDO.sql` | banco (registro) |
| `docs/ATUALIZACAO-V20.md`, `docs/CHAT.md` | documentação |

A Vercel publica sozinha em cerca de 1 minuto. Nenhuma variável de ambiente nova. A Edge Function `push` **não** precisa ser publicada de novo.

### 3. Conferir
1. Abra uma conversa direta com alguém e grave um áudio curto.
2. Do outro lado, ouça. Teste também o botão de emoji num canal.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| "O microfone está bloqueado" | No navegador, clique no cadeado ao lado do endereço → Microfone → Permitir. Se continuar, confira se o `vercel.json` novo subiu (ele libera o microfone). |
| Áudio não envia ("tipo de arquivo não aceito" ou erro de permissão) | Faltou rodar o `ATUALIZAR-V20.sql`. |
| "O microfone está sendo usado por outro programa" | Feche Teams/Zoom/WhatsApp Desktop e tente de novo. |
| No iPhone o áudio de quem usa Chrome não toca | Atualize o iOS (o Safari antigo não toca o formato WebM). Aparece um link "Baixar" como alternativa. |
