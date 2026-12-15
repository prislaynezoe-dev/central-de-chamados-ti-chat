-- =====================================================================
-- ATUALIZAÇÃO v17 · Base de conhecimento e respostas prontas
-- Rode DEPOIS das atualizações v14, v15 e v16.
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- 0013 · Base de conhecimento pela tela (v17)
--  1. Artigos de ajuda: contador "resolveu sem chamado" e quem editou por último
--  2. Respostas prontas para a T.I. usar na conversa do chamado
-- Pode rodar quantas vezes quiser.

-- ---------- 1. Artigos ----------
alter table artigos add column if not exists resolveu      integer not null default 0;   -- "Resolveu! Não preciso mais"
alter table artigos add column if not exists atualizado_por uuid references profiles (id) on delete set null;

-- Mantém atualizado_em / atualizado_por em dia a cada edição
create or replace function artigos_carimbar() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(auth.uid(), new.atualizado_por);
  return new;
end $$;
drop trigger if exists artigos_carimbar on artigos;
create trigger artigos_carimbar before insert or update of titulo, resumo, conteudo, categoria_id, palavras_chave, publicado
  on artigos for each row execute function artigos_carimbar();

-- O colaborador não pode editar artigos; esta função só soma 1 no contador
create or replace function artigo_resolveu(p_artigo int) returns void
language sql security definer set search_path = public as $$
  update artigos set resolveu = resolveu + 1 where id = p_artigo and publicado;
$$;
revoke all on function artigo_resolveu(int) from public;
grant execute on function artigo_resolveu(int) to authenticated;

-- ---------- 2. Respostas prontas ----------
create table if not exists respostas_prontas (
  id            serial primary key,
  titulo        text not null,                       -- nome curto para achar na lista
  texto         text not null,                       -- aceita {nome} = primeiro nome do solicitante
  categoria_id  smallint references categorias (id) on delete set null,  -- vazio = serve para todas
  ativo         boolean not null default true,
  usos          integer not null default 0,
  atualizado_em timestamptz not null default now()
);
alter table respostas_prontas enable row level security;

drop policy if exists "T.I. gerencia respostas prontas" on respostas_prontas;
create policy "T.I. gerencia respostas prontas" on respostas_prontas for all to authenticated
  using (is_staff()) with check (is_staff());

create or replace function resposta_pronta_usada(p_resposta int) returns void
language sql security definer set search_path = public as $$
  update respostas_prontas set usos = usos + 1 where id = p_resposta and is_staff();
$$;
revoke all on function resposta_pronta_usada(int) from public;
grant execute on function resposta_pronta_usada(int) to authenticated;

-- Algumas respostas para começar (só se a tabela estiver vazia)
insert into respostas_prontas (titulo, texto, categoria_id)
select * from (values
  ('Reiniciar e testar', 'Oi, {nome}! Pode reiniciar o computador (Iniciar > Ligar/Desligar > Reiniciar) e me dizer se resolveu? Desligar não é a mesma coisa.', null::smallint),
  ('Pedir um print', 'Oi, {nome}! Pode mandar um print da tela com a mensagem de erro? É só apertar a tecla Print Screen e colar aqui com Ctrl+V.', null),
  ('Já estou vendo', 'Oi, {nome}! Já peguei seu chamado e estou olhando. Te aviso aqui assim que tiver novidade.', null),
  ('Resolvido, confirmar', 'Pronto, {nome}! Fiz o ajuste. Pode testar e me dizer se ficou tudo certo?', null),
  ('Outras pessoas sem internet?', 'Oi, {nome}! Outras pessoas da sua sala também estão sem internet, ou só você?', (select id from categorias where nome = 'Internet / Wi-Fi')),
  ('Papel preso', 'Oi, {nome}! Não puxe o papel com força, por favor. Já estou indo até a impressora.', (select id from categorias where nome = 'Impressora'))
) as v(titulo, texto, categoria_id)
where not exists (select 1 from respostas_prontas);

notify pgrst, 'reload schema';
