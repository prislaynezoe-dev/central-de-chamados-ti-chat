import type { SupabaseClient } from '@supabase/supabase-js';
import { erroAmigavel } from '../api-supabase';
import { resolverFotos } from '../fotos';
import type { ChatApi, MensagemChat, NotaChat } from './tipos';
import { TEXTO_CHAMADA, nomeAnexoChat, tipoAnexoChat, validarAnexoChat } from './tipos';

const CAMPOS = 'id, canal_id, autor_id, texto, anexo_path, anexo_nome, anexo_tipo, anexo_tamanho, removida, criada_em, resposta_a, editada, chamada';
const CAMPOS_NOTA = 'id, canal_id, texto, alarme_em, concluida, alarme_visto_em, criada_em';

export function criarChatSupabase(sb: SupabaseClient): ChatApi {
  async function uid() {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error('Sua sessão expirou. Entre de novo, por favor.');
    return id;
  }
  const cacheUrls = new Map<string, { url: string; expira: number }>();

  return {
    async conversas() {
      const { data, error } = await sb.rpc('minhas_conversas');
      if (error) erroAmigavel(error);
      return data ?? [];
    },
    async mensagens(canalId, antesDe, limite = 40) {
      let q = sb.from('mensagens').select(CAMPOS).eq('canal_id', canalId).order('id', { ascending: false }).limit(limite);
      if (antesDe) q = q.lt('id', antesDe);
      const { data, error } = await q;
      if (error) erroAmigavel(error);
      return (data as MensagemChat[]).reverse();
    },
    async enviar(canalId, texto, anexo, respostaA) {
      const autor_id = await uid();
      let anexoCampos = {};
      if (anexo) {
        const problema = validarAnexoChat(anexo);
        if (problema) throw new Error(problema);
        const nome = anexo.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-80);
        const path = `${canalId}/${autor_id}/${Date.now()}-${nome}`;
        const tipo = tipoAnexoChat(anexo)!;
        const { error } = await sb.storage.from('chat').upload(path, anexo, { contentType: tipo });
        if (error) erroAmigavel(error);
        anexoCampos = { anexo_path: path, anexo_nome: nomeAnexoChat(anexo), anexo_tipo: tipo, anexo_tamanho: anexo.size };
      }
      const { data, error } = await sb.from('mensagens').insert({ canal_id: canalId, autor_id, texto: texto.trim(), resposta_a: respostaA ?? null, ...anexoCampos }).select(CAMPOS).single();
      if (error) {
        if (/row-level security/i.test(error.message)) throw new Error('Você não pode enviar mensagens nesta conversa.');
        erroAmigavel(error);
      }
      return data as MensagemChat;
    },
    async mensagem(id) {
      const { data } = await sb.from('mensagens').select(CAMPOS).eq('id', id).maybeSingle();
      return (data as MensagemChat | null) ?? null;
    },
    async marcarLido(canalId) {
      await sb.rpc('marcar_lido', { p_canal: canalId });
    },
    async silenciar(canalId, silenciar) {
      const { error } = await sb.rpc('silenciar_conversa', { p_canal: canalId, p_silenciar: silenciar });
      if (error) erroAmigavel(error);
    },
    async abrirDireta(usuarioId) {
      const { data, error } = await sb.rpc('abrir_conversa_direta', { p_outro: usuarioId });
      if (error) erroAmigavel(error);
      return data as number;
    },
    async editar(mensagemId, texto) {
      const { error } = await sb.rpc('editar_mensagem', { p_mensagem: mensagemId, p_texto: texto });
      if (error) erroAmigavel(error);
    },
    async chamarAtencao(canalId) {
      const { data, error } = await sb.from('mensagens').insert({ canal_id: canalId, autor_id: await uid(), texto: TEXTO_CHAMADA, chamada: true }).select(CAMPOS).single();
      if (error) {
        if (/row-level security/i.test(error.message)) throw new Error('Você não pode enviar mensagens nesta conversa.');
        erroAmigavel(error);
      }
      return data as MensagemChat;
    },
    async notas(canalId) {
      let q = sb.from('notas_chat').select(CAMPOS_NOTA);
      q = canalId ? q.eq('canal_id', canalId) : q.eq('concluida', false).not('alarme_em', 'is', null).is('alarme_visto_em', null);
      const { data, error } = await q.order('concluida').order('alarme_em', { ascending: true, nullsFirst: false }).order('id', { ascending: false });
      if (error) erroAmigavel(error);
      return (data ?? []) as NotaChat[];
    },
    async salvarNota(n) {
      const dados = { texto: n.texto.trim(), alarme_em: n.alarme_em };
      const r = n.id
        ? await sb.from('notas_chat').update(dados).eq('id', n.id).select(CAMPOS_NOTA).single()
        : await sb.from('notas_chat').insert({ ...dados, canal_id: n.canal_id }).select(CAMPOS_NOTA).single();
      if (r.error) erroAmigavel(r.error);
      return r.data as NotaChat;
    },
    async atualizarNota(id, dados) {
      const { error } = await sb.from('notas_chat').update(dados).eq('id', id);
      if (error) erroAmigavel(error);
    },
    async apagarNota(id) {
      const { error } = await sb.from('notas_chat').delete().eq('id', id);
      if (error) erroAmigavel(error);
    },
    async pessoas() {
      const { data, error } = await sb.from('profiles').select('id, nome, ramal, foto, setor:setores(nome)').eq('ativo', true).order('nome');
      if (error) erroAmigavel(error);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const lista = (data ?? []) as any[];
      const fotos = await resolverFotos(sb, lista.map((p) => p.foto));
      return lista.map((p, i) => ({ id: p.id, nome: p.nome, ramal: p.ramal, setor_nome: p.setor?.nome ?? null, foto: fotos[i] }));
    },
    async grupos() {
      const { data, error } = await sb.rpc('canais_gerenciaveis');
      if (error) erroAmigavel(error);
      return data ?? [];
    },
    async membrosGrupo(id) {
      const { data, error } = await sb.rpc('membros_grupo', { p_id: id });
      if (error) erroAmigavel(error);
      return data ?? [];
    },
    async salvarGrupo(d) {
      const { data, error } = await sb.rpc('salvar_grupo', {
        p_id: d.id, p_nome: d.nome, p_descricao: d.descricao, p_so_gestores: d.soGestores, p_membros: d.membros, p_gestores: d.gestores, p_toda_empresa: !!d.todaEmpresa,
      });
      if (error) erroAmigavel(error);
      return data as number;
    },
    async arquivarGrupo(id) {
      const { error } = await sb.rpc('arquivar_grupo', { p_id: id });
      if (error) erroAmigavel(error);
    },
    async urlAnexo(path) {
      const c = cacheUrls.get(path);
      if (c && c.expira > Date.now()) return c.url;
      const { data } = await sb.storage.from('chat').createSignedUrl(path, 3600);
      if (data?.signedUrl) cacheUrls.set(path, { url: data.signedUrl, expira: Date.now() + 3500_000 });
      return data?.signedUrl ?? null;
    },
    aoReceber(cb) {
      // Supabase Realtime: só chegam mensagens das conversas que a pessoa pode ler (regras do banco)
      const canal = sb
        .channel('chat-mensagens')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, (p) => cb(p.new as MensagemChat, 'INSERT'))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mensagens' }, (p) => cb(p.new as MensagemChat, 'UPDATE'))
        .subscribe();
      return () => { sb.removeChannel(canal); };
    },
    presenca(meuId, cb) {
      const canal = sb.channel('chat-online', { config: { presence: { key: meuId } } });
      canal
        .on('presence', { event: 'sync' }, () => cb(new Set(Object.keys(canal.presenceState()))))
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') await canal.track({ online_em: new Date().toISOString() });
        });
      return () => { sb.removeChannel(canal); };
    },
  };
}
