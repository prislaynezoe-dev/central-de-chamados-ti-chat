-- =====================================================================
-- ATUALIZAÇÃO v20 · Chat: mensagens de voz (áudio) nas conversas privadas
-- Rode DEPOIS da atualização v19.
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- =====================================================================

-- 0016 · Mensagens de voz (áudio) nas conversas privadas (v20)
-- Pode rodar quantas vezes quiser. Rode depois da v19.
-- Emojis não precisam de nada no banco (são texto comum).

-- =====================================================================
-- 1. Pasta de anexos do chat aceita áudio
-- =====================================================================
-- WebM/Ogg (Chrome, Edge, Firefox) e MP4/M4A (Safari, iPhone). Limite continua 10 MB.
-- Só a pasta "chat" muda: os anexos dos chamados (pasta "anexos") continuam sem áudio.
update storage.buckets
   set allowed_mime_types = array[
     'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
     'application/vnd.ms-excel',
     'text/csv',
     'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac']
 where id = 'chat';

-- =====================================================================
-- 2. Áudio só em conversa privada (direta)
-- =====================================================================
create or replace function eh_conversa_direta(p_canal bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from canais where id = p_canal and tipo = 'direto');
$$;

-- Mensagem com áudio: só em conversa direta
drop policy if exists "envia mensagem onde pode postar" on mensagens;
create policy "envia mensagem onde pode postar" on mensagens for insert to authenticated
  with check (autor_id = auth.uid() and pode_postar(canal_id)
              and (coalesce(anexo_tipo, '') not like 'audio/%' or eh_conversa_direta(canal_id)));

-- Arquivo de áudio: só na pasta de uma conversa direta
drop policy if exists "chat: envia anexo em conversa que participa" on storage.objects;
create policy "chat: envia anexo em conversa que participa" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and (storage.foldername(name))[2] = auth.uid()::text
              and pode_postar(((storage.foldername(name))[1])::bigint)
              and (lower(name) !~ '\.(webm|ogg|m4a|mp4|mp3|aac)$'
                   or eh_conversa_direta(((storage.foldername(name))[1])::bigint)));

notify pgrst, 'reload schema';
