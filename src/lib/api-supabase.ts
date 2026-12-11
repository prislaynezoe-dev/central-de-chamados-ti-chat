import type { SupabaseClient } from '@supabase/supabase-js';
import type { Api } from './api';
import type { Chamado, Comentario, Evento, Usuario } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SELECT_CHAMADO = `*,
  solicitante:profiles!chamados_solicitante_id_fkey(nome, ramal, equipamento, setor:setores(nome)),
  categoria:categorias(nome, icone),
  responsavel:profiles!chamados_responsavel_id_fkey(nome)`;

function paraChamado(r: any): Chamado {
  return {
    id: r.id,
    protocolo: r.protocolo,
    solicitante_id: r.solicitante_id,
    solicitante_nome: r.solicitante?.nome ?? '',
    solicitante_setor: r.solicitante?.setor?.nome ?? null,
    solicitante_ramal: r.solicitante?.ramal ?? null,
    solicitante_equipamento: r.solicitante?.equipamento ?? null,
    categoria_id: r.categoria_id,
    categoria_nome: r.categoria?.nome ?? '',
    categoria_icone: r.categoria?.icone ?? 'circle-help',
    descricao: r.descricao,
    urgencia: r.urgencia,
    prioridade: r.prioridade,
    status: r.status,
    responsavel_id: r.responsavel_id,
    responsavel_nome: r.responsavel?.nome ?? null,
    prazo_em: r.prazo_em,
    anexo_url: r.anexo_path ?? null,
    criado_em: r.criado_em,
    atualizado_em: r.atualizado_em,
    primeira_resposta_em: r.primeira_resposta_em,
    resolvido_em: r.resolvido_em,
    avaliacao: r.avaliacao,
    avaliacao_comentario: r.avaliacao_comentario,
  };
}

function paraUsuario(r: any): Usuario {
  return { ...r, setor_nome: r.setor?.nome ?? null };
}

/** Converte erros técnicos em mensagens gentis */
export function erroAmigavel(e: { message?: string } | null): never {
  const m = e?.message ?? '';
  if (/Invalid login credentials/i.test(m)) throw new Error('E-mail ou senha não conferem. Confira e tente de novo.');
  if (/Email not confirmed/i.test(m)) throw new Error('Falta confirmar seu e-mail. Veja a mensagem que enviamos para sua caixa de entrada.');
  if (/Failed to fetch|NetworkError/i.test(m)) throw new Error('Parece que você está sem internet. Confira a conexão e tente de novo.');
  if (/payload too large|exceeded the maximum/i.test(m)) throw new Error('O arquivo é grande demais. Envie uma imagem ou PDF de até 10 MB.');
  if (/Could not find the function|does not exist|schema cache/i.test(m)) throw new Error('Esta parte ainda não foi ativada no banco. Peça à T.I. para rodar o arquivo supabase/ATUALIZAR-V4-ATE-V12.sql no Supabase.');
  if (/mime type/i.test(m)) throw new Error('Esse tipo de arquivo não é aceito. Envie uma imagem (print/foto) ou PDF.');
  throw new Error(m || 'Algo deu errado. Tente de novo em instantes.');
}

export function criarApiSupabase(sb: SupabaseClient): Api {

  async function uid() {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error('Sua sessão expirou. Entre de novo, por favor.');
    return id;
  }

  async function enviarAnexo(arquivo: File | null | undefined): Promise<string | null> {
    if (!arquivo) return null;
    if (arquivo.size > 10 * 1024 * 1024) throw new Error('O arquivo é grande demais. Envie uma imagem ou PDF de até 10 MB.');
    const nome = arquivo.name.normalize('NFD').replace(/[^\w.-]+/g, '_');
    const caminho = `${await uid()}/${Date.now()}-${nome}`;
    const { error } = await sb.storage.from('anexos').upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) erroAmigavel(error);
    return caminho;
  }

  async function assinar(caminho: string | null): Promise<string | null> {
    if (!caminho) return null;
    const { data } = await sb.storage.from('anexos').createSignedUrl(caminho, 60 * 60);
    return data?.signedUrl ?? null;
  }

  return {
    modo: 'supabase',

    async usuarioAtual() {
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      const { data: p, error } = await sb.from('profiles').select('*, setor:setores(nome)').eq('id', data.session.user.id).single();
      if (error || !p) return null;
      return paraUsuario(p);
    },
    aoMudarSessao(cb) {
      const { data } = sb.auth.onAuthStateChange((evento) => {
        if (evento === 'PASSWORD_RECOVERY' && location.pathname !== '/nova-senha') location.assign('/nova-senha');
        cb();
      });
      return () => data.subscription.unsubscribe();
    },
    async entrarMicrosoft() {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'azure',
        options: { scopes: 'email openid profile', redirectTo: location.origin },
      });
      if (error) erroAmigavel(error);
    },
    async entrarEmail(email, senha) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha });
      if (error) erroAmigavel(error);
    },
    async recuperarSenha(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/nova-senha` });
      if (error) erroAmigavel(error);
    },
    async definirNovaSenha(senha) {
      const { error } = await sb.auth.updateUser({ password: senha });
      if (error) {
        if (/should be different/i.test(error.message)) throw new Error('A senha nova precisa ser diferente da atual.');
        if (/weak|at least/i.test(error.message)) throw new Error('Essa senha é fraca demais. Use pelo menos 8 caracteres, misturando letras e números.');
        erroAmigavel(error);
      }
      await sb.rpc('senha_trocada'); // tira o aviso de "senha provisória" (se a atualização 4 do banco já foi rodada)
    },
    async sair() {
      await sb.auth.signOut();
    },

    async categorias() {
      const { data, error } = await sb.from('categorias').select('*').eq('ativa', true).order('ordem');
      if (error) erroAmigavel(error);
      return data;
    },
    async setores() {
      const { data, error } = await sb.from('setores').select('*').order('nome');
      if (error) erroAmigavel(error);
      return data;
    },
    async equipeTI() {
      const { data, error } = await sb.from('profiles').select('*, setor:setores(nome)').in('perfil', ['atendente', 'admin']).eq('ativo', true).order('nome');
      if (error) erroAmigavel(error);
      return data.map(paraUsuario);
    },
    async usuarios() {
      const { data, error } = await sb.from('profiles').select('*, setor:setores(nome)').order('nome');
      if (error) erroAmigavel(error);
      return data.map(paraUsuario);
    },
    async atualizarUsuario(id, dados) {
      const { error } = await sb.from('profiles').update(dados).eq('id', id);
      if (error) erroAmigavel(error);
    },

    async excluirUsuario(email) {
      const { error } = await sb.rpc('excluir_usuario', { p_email: email });
      if (error) {
        if (/excluir_usuario/.test(error.message) && /(find|encontr|schema cache)/i.test(error.message)) throw new Error('Falta instalar o comando de exclusão: rode o arquivo supabase/EXCLUIR-USUARIO.sql no SQL Editor do Supabase.');
        erroAmigavel(error);
      }
    },

    async meusChamados() {
      const { data, error } = await sb.from('chamados').select(SELECT_CHAMADO).eq('solicitante_id', await uid()).order('atualizado_em', { ascending: false });
      if (error) erroAmigavel(error);
      return data.map(paraChamado);
    },
    async todosChamados() {
      const { data, error } = await sb.from('chamados').select(SELECT_CHAMADO).order('criado_em', { ascending: false }).limit(1000);
      if (error) erroAmigavel(error);
      return data.map(paraChamado);
    },
    async chamado(id) {
      const [c, com, ev] = await Promise.all([
        sb.from('chamados').select(SELECT_CHAMADO).eq('id', id).single(),
        sb.from('comentarios').select('*, autor:profiles(nome, perfil)').eq('chamado_id', id).order('criado_em'),
        sb.from('chamado_eventos').select('*, autor:profiles(nome)').eq('chamado_id', id).order('criado_em'),
      ]);
      if (c.error) {
        if (c.error.code === 'PGRST116') throw new Error('Não encontramos este chamado. Ele pode ser de outra pessoa ou o link está incompleto.');
        erroAmigavel(c.error);
      }
      const chamado = paraChamado(c.data);
      chamado.anexo_url = await assinar(c.data.anexo_path);
      const comentarios: Comentario[] = await Promise.all(
        (com.data ?? []).map(async (r: any) => ({
          id: r.id, chamado_id: r.chamado_id, autor_id: r.autor_id,
          autor_nome: r.autor?.nome ?? 'ELO',
          autor_eh_ti: r.autor_id !== chamado.solicitante_id,
          texto: r.texto, interno: r.interno, anexo_url: await assinar(r.anexo_path), criado_em: r.criado_em,
        })),
      );
      const eventos: Evento[] = (ev.data ?? []).map((r: any) => ({ ...r, autor_nome: r.autor?.nome ?? null }));
      return { chamado, comentarios, eventos };
    },
    async abrirChamado(dados) {
      const anexo_path = await enviarAnexo(dados.anexo);
      const { data, error } = await sb
        .from('chamados')
        .insert({ solicitante_id: await uid(), categoria_id: dados.categoria_id, descricao: dados.descricao.trim(), urgencia: dados.urgencia, anexo_path })
        .select(SELECT_CHAMADO)
        .single();
      if (error) erroAmigavel(error);
      return paraChamado(data);
    },
    async comentar(chamadoId, texto, interno, anexo) {
      const anexo_path = await enviarAnexo(anexo);
      const { error } = await sb.from('comentarios').insert({ chamado_id: chamadoId, autor_id: await uid(), texto: texto.trim(), interno, anexo_path });
      if (error) erroAmigavel(error);
    },
    async alterarChamado(chamadoId, dados) {
      const { error } = await sb.from('chamados').update(dados).eq('id', chamadoId);
      if (error) erroAmigavel(error);
    },
    async avaliar(chamadoId, nota, comentario) {
      const { error } = await sb.rpc('avaliar_chamado', { p_chamado: chamadoId, p_nota: nota, p_comentario: comentario });
      if (error) erroAmigavel(error);
    },
    async reabrir(chamadoId, motivo) {
      const { error } = await sb.rpc('reabrir_chamado', { p_chamado: chamadoId, p_motivo: motivo });
      if (error) erroAmigavel(error);
    },
    async artigos() {
      const { data, error } = await sb.from('artigos').select('*').eq('publicado', true);
      if (error) erroAmigavel(error);
      return data;
    },
  };
}
