import type { SupabaseClient } from '@supabase/supabase-js';
import { desligarPushNesteNavegador } from './push';
import type { Api } from './api';
import { PESSOA_EXCLUIDA } from './types';
import { hhmm } from './expediente';
import { tipoDoArquivo, validarArquivo } from './anexos';
import { tipoMaterial, validarMaterial } from './materiais';
import type { Chamado, Comentario, Evento, Expediente, Usuario } from './types';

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
    solicitante_nome: r.solicitante?.nome ?? (r.solicitante_id ? '' : PESSOA_EXCLUIDA),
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
  if (/banned/i.test(m)) throw new Error('Seu acesso ao ELO está desativado ou aguardando liberação. Fale com a T.I.');
  if (/Invalid login credentials/i.test(m)) throw new Error('E-mail ou senha não conferem. Confira e tente de novo.');
  if (/Email not confirmed/i.test(m)) throw new Error('Falta confirmar seu e-mail. Veja a mensagem que enviamos para sua caixa de entrada.');
  if (/Failed to fetch|NetworkError/i.test(m)) throw new Error('Parece que você está sem internet. Confira a conexão e tente de novo.');
  if (/payload too large|exceeded the maximum/i.test(m)) throw new Error('O arquivo é grande demais. Envie uma imagem ou PDF de até 10 MB.');
  if (/Could not find the function|does not exist|schema cache/i.test(m)) throw new Error('Esta parte ainda não foi ativada no banco. Peça à T.I. para rodar no Supabase o arquivo de atualização mais recente (supabase/ATUALIZAR-V21.sql).');
  if (/mime type/i.test(m)) throw new Error('Esse tipo de arquivo não é aceito. Envie uma imagem (print/foto), PDF ou planilha Excel.');
  throw new Error(m || 'Algo deu errado. Tente de novo em instantes.');
}

function erroPrazos(e: { message?: string; code?: string } | null): never {
  if (/expediente_config|feriados/.test(e?.message ?? '') && /(does not exist|schema cache|find)/i.test(e?.message ?? ''))
    throw new Error('Falta instalar o horário comercial: rode o arquivo supabase/ATUALIZAR-V16.sql no SQL Editor do Supabase.');
  if (/expediente_/.test(e?.message ?? '')) throw new Error('Confira os horários: o fim precisa ser depois do início e o almoço precisa ficar dentro do expediente.');
  erroAmigavel(e);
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
    const problema = validarArquivo(arquivo);
    if (problema) throw new Error(problema);
    const nome = arquivo.name.normalize('NFD').replace(/[^\w.-]+/g, '_');
    const caminho = `${await uid()}/${Date.now()}-${nome}`;
    const { error } = await sb.storage.from('anexos').upload(caminho, arquivo, { contentType: tipoDoArquivo(arquivo)! });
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
      await desligarPushNesteNavegador(); // este navegador para de receber os avisos desta conta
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
      const { data: alvo } = await sb.from('profiles').select('foto').eq('email', email).maybeSingle();
      const { error } = await sb.rpc('excluir_usuario', { p_email: email });
      if (error) {
        if (/excluir_usuario/.test(error.message) && /(find|encontr|schema cache)/i.test(error.message)) throw new Error('Falta instalar o comando de exclusão: rode o arquivo supabase/EXCLUIR-USUARIO.sql no SQL Editor do Supabase.');
        erroAmigavel(error);
      }
      // a foto de quem foi excluído também sai
      if (alvo?.foto?.startsWith('foto:')) await sb.storage.from('perfis').remove([alvo.foto.slice(5)]);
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
          autor_nome: r.autor?.nome ?? (r.autor_excluido ? PESSOA_EXCLUIDA : 'ELO'),
          autor_eh_ti: r.autor_excluido ? r.autor_excluido === 'equipe' : r.autor_id !== chamado.solicitante_id,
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
    async artigoResolveu(id) {
      // Só estatística: se o banco ainda não tiver a v17, não atrapalha a pessoa
      await sb.rpc('artigo_resolveu', { p_artigo: id });
    },

    // ---- Base de conhecimento (só T.I.; o banco garante pelas regras de acesso) ----
    async todosArtigos() {
      const { data, error } = await sb.from('artigos').select('*').order('titulo');
      if (error) erroAmigavel(error);
      return data;
    },
    async salvarArtigo({ id, ...dados }) {
      const campos = {
        titulo: dados.titulo.trim(), resumo: dados.resumo.trim(), conteudo: dados.conteudo.trim(),
        categoria_id: dados.categoria_id, palavras_chave: dados.palavras_chave.trim(), publicado: dados.publicado ?? true,
      };
      const q = id ? sb.from('artigos').update(campos).eq('id', id) : sb.from('artigos').insert(campos);
      const { data, error } = await q.select('*').single();
      if (error) erroAmigavel(error);
      return data;
    },
    async excluirArtigo(id) {
      const { error } = await sb.from('artigos').delete().eq('id', id);
      if (error) erroAmigavel(error);
    },
    async respostasProntas() {
      const { data, error } = await sb.from('respostas_prontas').select('*').order('titulo');
      if (error) erroAmigavel(error);
      return data;
    },
    async salvarRespostaPronta({ id, ...dados }) {
      const campos = { titulo: dados.titulo.trim(), texto: dados.texto.trim(), categoria_id: dados.categoria_id, ativo: dados.ativo, atualizado_em: new Date().toISOString() };
      const q = id ? sb.from('respostas_prontas').update(campos).eq('id', id) : sb.from('respostas_prontas').insert(campos);
      const { data, error } = await q.select('*').single();
      if (error) erroAmigavel(error);
      return data;
    },
    async excluirRespostaPronta(id) {
      const { error } = await sb.from('respostas_prontas').delete().eq('id', id);
      if (error) erroAmigavel(error);
    },
    async respostaProntaUsada(id) {
      await sb.rpc('resposta_pronta_usada', { p_resposta: id });
    },

    // ---- Materiais (o banco e o Storage garantem quem vê e quem envia) ----
    async materiais() {
      const { data, error } = await sb.from('materiais').select('*').order('atualizado_em', { ascending: false });
      if (error) erroAmigavel(error);
      return data;
    },
    async salvarMaterial({ id, ...d }, arquivo) {
      const campos: Record<string, unknown> = { titulo: d.titulo.trim(), descricao: d.descricao.trim(), publico: d.publico, publicado: d.publicado };
      let novoPath: string | null = null;
      let antigo: string | null = null;
      if (arquivo) {
        const problema = validarMaterial(arquivo);
        if (problema) throw new Error(problema);
        const tipo = tipoMaterial(arquivo)!;
        novoPath = `${Date.now()}-${arquivo.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-80)}`;
        const { error } = await sb.storage.from('materiais').upload(novoPath, arquivo, { contentType: tipo });
        if (error) {
          if (/exceeded the maximum|too large/i.test(error.message)) throw new Error('O arquivo é maior do que o Supabase aceita (50 MB no plano gratuito).');
          erroAmigavel(error);
        }
        Object.assign(campos, { arquivo_path: novoPath, arquivo_nome: arquivo.name.slice(-200), arquivo_tipo: tipo, arquivo_tamanho: arquivo.size });
        if (id) antigo = (await sb.from('materiais').select('arquivo_path').eq('id', id).maybeSingle()).data?.arquivo_path ?? null;
      } else if (!id) {
        throw new Error('Escolha o arquivo do material.');
      }
      const { error } = await (id ? sb.from('materiais').update(campos).eq('id', id) : sb.from('materiais').insert(campos)).select('id').single();
      if (error) {
        if (novoPath) await sb.storage.from('materiais').remove([novoPath]); // não deixa arquivo solto
        erroAmigavel(error);
      }
      if (antigo) await sb.storage.from('materiais').remove([antigo]);
    },
    async excluirMaterial(m) {
      const { error } = await sb.from('materiais').delete().eq('id', m.id);
      if (error) erroAmigavel(error);
      await sb.storage.from('materiais').remove([m.arquivo_path]);
    },
    async arquivoMaterial(m) {
      const { data, error } = await sb.storage.from('materiais').download(m.arquivo_path);
      if (error || !data) throw new Error('Não conseguimos abrir este material. Atualize a página e tente de novo.');
      return data;
    },
    async urlVideo(m) {
      const { data } = await sb.storage.from('materiais').createSignedUrl(m.arquivo_path, 3 * 60 * 60);
      if (!data?.signedUrl) throw new Error('Não conseguimos abrir este vídeo. Atualize a página e tente de novo.');
      return data.signedUrl;
    },

    async definirFoto(foto) {
      const id = await uid();
      const { data: antes } = await sb.from('profiles').select('foto').eq('id', id).single();
      let valor = foto as string | null;
      if (foto instanceof Blob) {
        const path = `${id}/${Date.now()}.jpg`;
        const { error } = await sb.storage.from('perfis').upload(path, foto, { contentType: 'image/jpeg' });
        if (error) erroAmigavel(error);
        valor = `foto:${path}`;
      }
      const { error } = await sb.rpc('definir_foto', { p_foto: valor });
      if (error) erroAmigavel(error);
      if (antes?.foto?.startsWith('foto:')) await sb.storage.from('perfis').remove([antes.foto.slice(5)]);
    },

    async expediente() {
      const { data, error } = await sb.from('expediente_config').select('*').eq('id', 1).single();
      if (error) erroPrazos(error);
      return {
        ativo: data.ativo, fuso: data.fuso, dias: data.dias ?? [],
        inicio: hhmm(data.inicio)!, fim: hhmm(data.fim)!,
        almoco_inicio: hhmm(data.almoco_inicio), almoco_fim: hhmm(data.almoco_fim),
      } satisfies Expediente;
    },
    async salvarExpediente(d) {
      const { error } = await sb.from('expediente_config')
        .update({ ...d, atualizado_em: new Date().toISOString() })
        .eq('id', 1);
      if (error) erroPrazos(error);
    },
    async feriados() {
      const { data, error } = await sb.from('feriados').select('*').order('data');
      if (error) erroPrazos(error);
      return data;
    },
    async adicionarFeriado(f) {
      const { error } = await sb.from('feriados').insert({ data: f.data, descricao: f.descricao.trim() });
      if (error) {
        if (error.code === '23505') throw new Error('Essa data já está na lista de feriados.');
        erroPrazos(error);
      }
    },
    async removerFeriado(data) {
      const { error } = await sb.from('feriados').delete().eq('data', data);
      if (error) erroPrazos(error);
    },
    async alterarSlaCategoria(categoriaId, horas) {
      const { error } = await sb.from('categorias').update({ sla_horas: horas }).eq('id', categoriaId);
      if (error) erroAmigavel(error);
    },

    // ---- Notificações (sino) ----
    async notificacoes() {
      const { data, error } = await sb.from('notificacoes').select('*').order('id', { ascending: false }).limit(50);
      if (error) {
        if (/notificacoes/.test(error.message) && /(does not exist|schema cache|find)/i.test(error.message)) return [];
        erroAmigavel(error);
      }
      return data ?? [];
    },
    async marcarNotificacoesLidas(ids) {
      await sb.rpc('marcar_notificacoes_lidas', { p_ids: ids && ids.length ? ids : null });
    },
    aoNotificar(usuarioId, cb) {
      const canal = sb
        .channel('notificacoes-' + usuarioId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificacoes', filter: `usuario_id=eq.${usuarioId}` }, (p) => cb(p.new as any))
        .subscribe();
      return () => { sb.removeChannel(canal); };
    },
  };
}
