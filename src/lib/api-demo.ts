import type { Api } from './api';
import { ARTIGOS, CATEGORIAS, CHAMADOS_EXEMPLO, RESPOSTAS_PRONTAS, SETORES, USUARIOS } from './demo-dados';
import { PESSOA_EXCLUIDA } from './types';
import { apagarArquivoDemo, guardarArquivoDemo, lerArquivoDemo, limparArquivosDemo } from './demo-arquivos';
import { tipoMaterial, validarMaterial } from './materiais';
import { EXPEDIENTE_PADRAO, minutosUteisEntre, somarMinutosUteis } from './expediente';
import type { Artigo, Categoria, Chamado, Comentario, Evento, Expediente, Feriado, Material, Prioridade, RespostaPronta, Status, Urgencia, Usuario } from './types';

/* MODO DEMONSTRAÇÃO: imita o banco (inclusive as regras de negócio e de acesso)
   guardando tudo no navegador. Ótimo para conhecer o sistema sem configurar nada. */

interface ChamadoBruto {
  id: number; protocolo: string; solicitante_id: string | null; categoria_id: number; descricao: string;
  urgencia: Urgencia; prioridade: Prioridade; status: Status; responsavel_id: string | null;
  prazo_em: string; anexo_url: string | null; criado_em: string; atualizado_em: string;
  primeira_resposta_em: string | null; aguardando_desde: string | null; resolvido_em: string | null;
  avaliacao: number | null; avaliacao_comentario: string | null;
}
interface ComentarioBruto { id: number; chamado_id: number; autor_id: string | null; autor_excluido?: 'solicitante' | 'equipe' | null; texto: string; interno: boolean; anexo_url: string | null; criado_em: string }
interface EventoBruto { id: number; chamado_id: number; tipo: Evento['tipo']; de: string | null; para: string | null; autor_id: string | null; criado_em: string }
interface Banco {
  usuarios: Usuario[]; chamados: ChamadoBruto[]; comentarios: ComentarioBruto[]; eventos: EventoBruto[]; seq: Record<string, number>; ids: number;
  /** v17: base de conhecimento editável (bancos antigos do navegador não têm; ver carregar()) */
  artigos?: Artigo[]; respostas?: RespostaPronta[];
  /** v21 */
  materiais?: Material[];
}

const CHAVE = 'central-chamados-demo-v1';
const CHAVE_SESSAO = 'central-chamados-demo-sessao';
const CHAVE_PRAZOS = 'central-chamados-demo-prazos';

/* Prazos (SLA) do modo demonstração: horário comercial, feriados e horas por categoria */
interface Prazos { expediente: Expediente; feriados: Feriado[]; sla: Record<number, number> }
function prazos(): Prazos {
  const s = localStorage.getItem(CHAVE_PRAZOS);
  const p = s ? (JSON.parse(s) as Partial<Prazos>) : {};
  return {
    expediente: p.expediente ?? EXPEDIENTE_PADRAO,
    feriados: p.feriados ?? [
      { data: '2026-12-25', descricao: 'Natal' }, { data: '2027-01-01', descricao: 'Confraternização Universal' },
    ],
    sla: p.sla ?? {},
  };
}
function salvarPrazos(p: Prazos) {
  localStorage.setItem(CHAVE_PRAZOS, JSON.stringify(p));
}
function categoriasDemo(): Categoria[] {
  const { sla } = prazos();
  return CATEGORIAS.map((c) => ({ ...c, sla_horas: sla[c.id] ?? c.sla_horas }));
}
const ouvintes = new Set<() => void>();
const espera = (ms = 250) => new Promise((r) => setTimeout(r, ms));

function prioridadeDe(u: Urgencia): Prioridade {
  return u === 'parado' ? 'alta' : u === 'atrapalha' ? 'media' : 'baixa';
}

function baseInicial() {
  const agora = new Date().toISOString();
  return {
    artigos: ARTIGOS.map((a) => ({ ...a, publicado: true, resolveu: 0, atualizado_em: agora })),
    respostas: RESPOSTAS_PRONTAS.map((r) => ({ ...r, atualizado_em: agora })),
  };
}

function novoBanco(): Banco {
  const b: Banco = { usuarios: structuredClone(USUARIOS), chamados: [], comentarios: [], eventos: [], seq: {}, ids: 1, ...baseInicial() };
  const agora = Date.now();
  for (const ex of CHAMADOS_EXEMPLO) {
    const criado = new Date(agora - ex.horasAtras * 3600_000);
    const em = (min: number) => new Date(criado.getTime() + min * 60_000).toISOString();
    const ch = inserirChamado(b, ex.solicitante, ex.categoria, ex.descricao, ex.urgencia, null, criado);
    if (ex.responsavel) atualizar(b, ch, { responsavel_id: ex.responsavel }, null, em(10));
    if (ex.status !== 'aberto') atualizar(b, ch, { status: 'em_atendimento' }, ex.responsavel ?? null, em(15));
    if (ex.comentarioTI) inserirComentario(b, ch, ex.responsavel ?? 'u-rafael', ex.comentarioTI, false, null, em(20));
    if (ex.respostaColaborador) inserirComentario(b, ch, ex.solicitante, ex.respostaColaborador, false, null, em(40));
    if (ex.status === 'aguardando') atualizar(b, ch, { status: 'aguardando' }, ex.responsavel ?? null, em(60));
    if (ex.status === 'resolvido') atualizar(b, ch, { status: 'resolvido' }, ex.responsavel ?? null, em(Math.min(ex.horasAtras, 6) * 60));
    if (ex.nota) { ch.avaliacao = ex.nota; evento(b, ch.id, 'avaliado', null, String(ex.nota), ex.solicitante, ch.atualizado_em); }
  }
  return b;
}

function carregar(): Banco {
  const s = localStorage.getItem(CHAVE);
  if (s) {
    const b = JSON.parse(s) as Banco;
    b.artigos ??= baseInicial().artigos;
    b.respostas ??= baseInicial().respostas;
    return b;
  }
  const b = novoBanco();
  salvar(b);
  return b;
}
function salvar(b: Banco) {
  localStorage.setItem(CHAVE, JSON.stringify(b));
}

function evento(b: Banco, chamado_id: number, tipo: Evento['tipo'], de: string | null, para: string | null, autor_id: string | null, quando = new Date().toISOString()) {
  b.eventos.push({ id: b.ids++, chamado_id, tipo, de, para, autor_id, criado_em: quando });
}

function inserirChamado(b: Banco, solicitante: string, categoria_id: number, descricao: string, urgencia: Urgencia, anexo_url: string | null, criado = new Date()): ChamadoBruto {
  const ano = criado.getFullYear();
  const num = (b.seq[ano] = (b.seq[ano] ?? 0) + 1);
  const prioridade = prioridadeDe(urgencia);
  const sla = categoriasDemo().find((c) => c.id === categoria_id)?.sla_horas ?? 24;
  const horas = prioridade === 'alta' ? Math.max(1, Math.floor(sla / 4)) : prioridade === 'media' ? sla : sla * 2;
  const p = prazos();
  const ch: ChamadoBruto = {
    id: b.ids++, protocolo: `${ano}-${String(num).padStart(4, '0')}`, solicitante_id: solicitante, categoria_id, descricao, urgencia, prioridade,
    status: 'aberto', responsavel_id: null, prazo_em: somarMinutosUteis(criado, horas * 60, p.expediente, p.feriados).toISOString(), anexo_url,
    criado_em: criado.toISOString(), atualizado_em: criado.toISOString(), primeira_resposta_em: null, aguardando_desde: null,
    resolvido_em: null, avaliacao: null, avaliacao_comentario: null,
  };
  b.chamados.push(ch);
  evento(b, ch.id, 'criado', null, 'aberto', solicitante, ch.criado_em);
  return ch;
}

function atualizar(b: Banco, ch: ChamadoBruto, d: { status?: Status; responsavel_id?: string | null; prioridade?: Prioridade }, autor: string | null, quando = new Date().toISOString()) {
  if (d.status && d.status !== ch.status) {
    evento(b, ch.id, 'status', ch.status, d.status, autor, quando);
    // saiu de "Aguardando": o prazo anda para frente o tempo útil que ficou pausado
    if (ch.status === 'aguardando' && d.status !== 'resolvido' && ch.aguardando_desde && ch.prazo_em) {
      const p = prazos();
      const pausa = minutosUteisEntre(new Date(ch.aguardando_desde), new Date(quando), p.expediente, p.feriados);
      ch.prazo_em = somarMinutosUteis(new Date(ch.prazo_em), pausa, p.expediente, p.feriados).toISOString();
    }
    if (ch.status === 'resolvido') { ch.resolvido_em = null; ch.avaliacao = null; ch.avaliacao_comentario = null; }
    ch.aguardando_desde = d.status === 'aguardando' ? quando : null;
    if (d.status === 'resolvido') ch.resolvido_em = quando;
    if (!ch.primeira_resposta_em && d.status !== 'aberto') ch.primeira_resposta_em = quando;
    ch.status = d.status;
  }
  if (d.responsavel_id !== undefined && d.responsavel_id !== ch.responsavel_id) {
    evento(b, ch.id, 'responsavel', ch.responsavel_id, d.responsavel_id, autor, quando);
    ch.responsavel_id = d.responsavel_id;
  }
  if (d.prioridade && d.prioridade !== ch.prioridade) {
    evento(b, ch.id, 'prioridade', ch.prioridade, d.prioridade, autor, quando);
    ch.prioridade = d.prioridade;
  }
  ch.atualizado_em = quando;
}

function inserirComentario(b: Banco, ch: ChamadoBruto, autor: string | null, texto: string, interno: boolean, anexo_url: string | null, quando = new Date().toISOString()) {
  b.comentarios.push({ id: b.ids++, chamado_id: ch.id, autor_id: autor, texto, interno, anexo_url, criado_em: quando });
  if (autor && autor !== ch.solicitante_id && !interno && !ch.primeira_resposta_em) ch.primeira_resposta_em = quando;
  if (autor === ch.solicitante_id && ch.status === 'aguardando') atualizar(b, ch, { status: 'em_atendimento' }, autor, quando);
  else ch.atualizado_em = quando;
}

function expandir(b: Banco, c: ChamadoBruto): Chamado {
  const sol = b.usuarios.find((u) => u.id === c.solicitante_id);
  const cat = CATEGORIAS.find((x) => x.id === c.categoria_id);
  return {
    ...c,
    solicitante_nome: sol?.nome ?? (c.solicitante_id ? '' : PESSOA_EXCLUIDA),
    solicitante_setor: SETORES.find((s) => s.id === sol?.setor_id)?.nome ?? null,
    solicitante_ramal: sol?.ramal ?? null,
    solicitante_equipamento: sol?.equipamento ?? null,
    categoria_nome: cat?.nome ?? '',
    categoria_icone: cat?.icone ?? 'circle-help',
    responsavel_nome: b.usuarios.find((u) => u.id === c.responsavel_id)?.nome ?? null,
  };
}

function lerArquivo(f: File | null | undefined): Promise<string | null> {
  if (!f) return Promise.resolve(null);
  if (f.size > 2 * 1024 * 1024) return Promise.reject(new Error('No modo demonstração, envie arquivos de até 2 MB.'));
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => erro(new Error('Não conseguimos ler o arquivo. Tente outro.'));
    r.readAsDataURL(f);
  });
}

export function idSessaoDemo() {
  return localStorage.getItem(CHAVE_SESSAO);
}

export function resetarDemo() {
  localStorage.removeItem(CHAVE);
  localStorage.removeItem(CHAVE_PRAZOS);
  localStorage.removeItem('central-chamados-chat-v1');
  localStorage.removeItem('central-chamados-chat-v2');
  limparArquivosDemo().catch(() => {});
}

export function criarApiDemo(): Api {
  const sessao = () => localStorage.getItem(CHAVE_SESSAO);
  const eu = () => {
    const id = sessao();
    const u = carregar().usuarios.find((x) => x.id === id);
    if (!u) throw new Error('Sua sessão expirou. Entre de novo, por favor.');
    return u;
  };
  const ehTI = (u: Usuario) => u.perfil !== 'colaborador';
  const notificar = () => ouvintes.forEach((f) => f());

  function chamadoVisivel(b: Banco, id: number) {
    const u = eu();
    const ch = b.chamados.find((c) => c.id === id);
    if (!ch || (!ehTI(u) && ch.solicitante_id !== u.id)) {
      throw new Error('Não encontramos este chamado. Ele pode ser de outra pessoa ou o link está incompleto.');
    }
    return { u, ch };
  }

  return {
    modo: 'demo',
    async usuarioAtual() {
      const id = sessao();
      const b = carregar();
      const u = b.usuarios.find((x) => x.id === id);
      return u ? { ...u, setor_nome: SETORES.find((s) => s.id === u.setor_id)?.nome ?? null } : null;
    },
    aoMudarSessao(cb) {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    async entrarMicrosoft() {
      await espera();
      throw new Error('No modo demonstração, escolha uma pessoa de exemplo logo abaixo.');
    },
    async entrarEmail(email) {
      await espera();
      const u = carregar().usuarios.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!u) throw new Error('Não encontramos esse e-mail nos dados de exemplo. Escolha uma pessoa da lista abaixo.');
      localStorage.setItem(CHAVE_SESSAO, u.id);
      notificar();
    },
    async recuperarSenha() { await espera(); },
    async definirNovaSenha() { await espera(); },
    async sair() {
      localStorage.removeItem(CHAVE_SESSAO);
      notificar();
    },

    async categorias() { return categoriasDemo(); },
    async setores() { return SETORES; },
    async equipeTI() { return carregar().usuarios.filter((u) => u.perfil !== 'colaborador' && u.ativo); },
    async usuarios() {
      return carregar().usuarios.map((u) => ({ ...u, setor_nome: SETORES.find((s) => s.id === u.setor_id)?.nome ?? null }));
    },
    async atualizarUsuario(id, dados) {
      await espera(150);
      if (eu().perfil !== 'admin') throw new Error('Só administradores podem alterar pessoas.');
      const b = carregar();
      Object.assign(b.usuarios.find((u) => u.id === id)!, dados);
      salvar(b);
    },

    async excluirUsuario(email) {
      await espera(150);
      if (eu().perfil !== 'admin') throw new Error('Só a T.I. pode excluir pessoas.');
      const b = carregar();
      const alvo = b.usuarios.find((u) => u.email.toLowerCase() === email.toLowerCase());
      if (!alvo) throw new Error('Pessoa não encontrada.');
      if (alvo.id === eu().id) throw new Error('Você não pode excluir a sua própria conta.');
      // Os chamados da pessoa ficam no histórico, anonimizados (como no banco de verdade)
      const dela = new Set(b.chamados.filter((c) => c.solicitante_id === alvo.id).map((c) => c.id));
      b.comentarios.forEach((c) => {
        if (c.autor_id !== alvo.id) return;
        c.autor_excluido = dela.has(c.chamado_id) ? 'solicitante' : 'equipe';
        c.autor_id = null;
      });
      b.eventos.forEach((e) => { if (e.autor_id === alvo.id) e.autor_id = null; });
      const agora = new Date().toISOString();
      b.chamados.forEach((c) => {
        if (c.solicitante_id === alvo.id) {
          if (c.status !== 'resolvido') {
            inserirComentario(b, c, null, 'A pessoa que abriu este chamado foi excluída do ELO. Chamado encerrado automaticamente.', false, null, agora);
            atualizar(b, c, { status: 'resolvido' }, eu().id, agora);
          }
          c.solicitante_id = null;
        }
        if (c.responsavel_id === alvo.id) c.responsavel_id = null;
      });
      b.usuarios = b.usuarios.filter((u) => u.id !== alvo.id);
      salvar(b);
    },

    async meusChamados() {
      await espera(150);
      const b = carregar();
      const id = eu().id;
      return b.chamados.filter((c) => c.solicitante_id === id).sort((x, y) => y.atualizado_em.localeCompare(x.atualizado_em)).map((c) => expandir(b, c));
    },
    async todosChamados() {
      await espera(150);
      if (!ehTI(eu())) return [];
      const b = carregar();
      return [...b.chamados].sort((x, y) => y.criado_em.localeCompare(x.criado_em)).map((c) => expandir(b, c));
    },
    async chamado(id) {
      await espera(150);
      const b = carregar();
      const { u, ch } = chamadoVisivel(b, id);
      const nome = (uid: string | null) => b.usuarios.find((x) => x.id === uid)?.nome ?? null;
      const comentarios: Comentario[] = b.comentarios
        .filter((c) => c.chamado_id === id && (ehTI(u) || !c.interno))
        .map((c) => ({
          ...c,
          autor_nome: nome(c.autor_id) ?? (c.autor_excluido ? PESSOA_EXCLUIDA : 'ELO'),
          autor_eh_ti: c.autor_excluido ? c.autor_excluido === 'equipe' : c.autor_id !== ch.solicitante_id,
        }));
      const eventos: Evento[] = b.eventos.filter((e) => e.chamado_id === id).map((e) => ({ ...e, autor_nome: nome(e.autor_id) }));
      return { chamado: expandir(b, ch), comentarios, eventos };
    },
    async abrirChamado(d) {
      await espera(400);
      const anexo = await lerArquivo(d.anexo);
      const b = carregar();
      const ch = inserirChamado(b, eu().id, d.categoria_id, d.descricao.trim(), d.urgencia, anexo);
      salvar(b);
      return expandir(b, ch);
    },
    async comentar(chamadoId, texto, interno, anexo) {
      await espera(200);
      const url = await lerArquivo(anexo);
      const b = carregar();
      const { u, ch } = chamadoVisivel(b, chamadoId);
      inserirComentario(b, ch, u.id, texto.trim(), ehTI(u) && interno, url);
      salvar(b);
    },
    async alterarChamado(chamadoId, dados) {
      await espera(200);
      const b = carregar();
      const { u, ch } = chamadoVisivel(b, chamadoId);
      if (!ehTI(u)) throw new Error('Só a equipe de T.I. pode alterar o chamado.');
      atualizar(b, ch, dados, u.id);
      salvar(b);
    },
    async avaliar(chamadoId, nota, comentario) {
      await espera(200);
      const b = carregar();
      const { u, ch } = chamadoVisivel(b, chamadoId);
      if (ch.solicitante_id !== u.id || ch.status !== 'resolvido') throw new Error('Não foi possível registrar a avaliação deste chamado.');
      ch.avaliacao = nota;
      ch.avaliacao_comentario = comentario.trim() || null;
      evento(b, ch.id, 'avaliado', null, String(nota), u.id);
      salvar(b);
    },
    async reabrir(chamadoId, motivo) {
      await espera(200);
      const b = carregar();
      const { u, ch } = chamadoVisivel(b, chamadoId);
      if (ch.solicitante_id !== u.id || ch.status !== 'resolvido') throw new Error('Não foi possível reabrir este chamado.');
      atualizar(b, ch, { status: 'em_atendimento' }, u.id);
      inserirComentario(b, ch, u.id, `Reaberto: ${motivo.trim() || 'o problema continua.'}`, false, null);
      salvar(b);
    },
    async artigos() { return carregar().artigos!.filter((a) => a.publicado !== false); },
    async artigoResolveu(id) {
      const b = carregar();
      const a = b.artigos!.find((x) => x.id === id && x.publicado !== false);
      if (a) { a.resolveu = (a.resolveu ?? 0) + 1; salvar(b); }
    },

    // ---- Base de conhecimento (só T.I.) ----
    async todosArtigos() {
      if (!ehTI(eu())) throw new Error('Só a equipe de T.I. pode ver a base de conhecimento.');
      return carregar().artigos!;
    },
    async salvarArtigo(dados) {
      await espera(200);
      if (!ehTI(eu())) throw new Error('Só a equipe de T.I. pode editar artigos.');
      const b = carregar();
      const agora = new Date().toISOString();
      let a = dados.id ? b.artigos!.find((x) => x.id === dados.id) : undefined;
      if (dados.id && !a) throw new Error('Este artigo não existe mais. Atualize a página.');
      if (a) Object.assign(a, dados, { atualizado_em: agora });
      else {
        a = { ...dados, id: Math.max(0, ...b.artigos!.map((x) => x.id)) + 1, resolveu: 0, atualizado_em: agora };
        b.artigos!.push(a);
      }
      salvar(b);
      return a;
    },
    async excluirArtigo(id) {
      await espera(200);
      if (!ehTI(eu())) throw new Error('Só a equipe de T.I. pode excluir artigos.');
      const b = carregar();
      b.artigos = b.artigos!.filter((x) => x.id !== id);
      salvar(b);
    },
    async respostasProntas() {
      if (!ehTI(eu())) return [];
      return carregar().respostas!;
    },
    async salvarRespostaPronta(dados) {
      await espera(200);
      if (!ehTI(eu())) throw new Error('Só a equipe de T.I. pode editar respostas prontas.');
      const b = carregar();
      const agora = new Date().toISOString();
      let r = dados.id ? b.respostas!.find((x) => x.id === dados.id) : undefined;
      if (dados.id && !r) throw new Error('Esta resposta não existe mais. Atualize a página.');
      if (r) Object.assign(r, dados, { atualizado_em: agora });
      else {
        r = { ...dados, id: Math.max(0, ...b.respostas!.map((x) => x.id)) + 1, usos: 0, atualizado_em: agora };
        b.respostas!.push(r);
      }
      salvar(b);
      return r;
    },
    async excluirRespostaPronta(id) {
      await espera(200);
      if (!ehTI(eu())) throw new Error('Só a equipe de T.I. pode excluir respostas prontas.');
      const b = carregar();
      b.respostas = b.respostas!.filter((x) => x.id !== id);
      salvar(b);
    },
    async respostaProntaUsada(id) {
      const b = carregar();
      const r = b.respostas!.find((x) => x.id === id);
      if (r && ehTI(eu())) { r.usos += 1; salvar(b); }
    },

    // ---- Materiais ----
    async materiais() {
      await espera(150);
      const u = eu();
      const gestor = ehTI(u) || !!u.gestor || SETORES.find((s) => s.id === u.setor_id)?.nome === 'Diretoria';
      return (carregar().materiais ?? []).filter((m) => ehTI(u) || (m.publicado && (m.publico === 'todos' || gestor)))
        .sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
    },
    async salvarMaterial({ id, ...d }, arquivo) {
      await espera(200);
      if (!ehTI(eu())) throw new Error('Só a equipe de T.I. pode enviar materiais.');
      const problema = arquivo ? validarMaterial(arquivo) : id ? null : 'Escolha o arquivo do material.';
      if (problema) throw new Error(problema);
      const novo = arquivo ? { arquivo_path: `${Date.now()}-${arquivo.name}`, arquivo_nome: arquivo.name, arquivo_tipo: tipoMaterial(arquivo)!, arquivo_tamanho: arquivo.size } : null;
      if (arquivo) await guardarArquivoDemo(novo!.arquivo_path, arquivo);
      const b = carregar();
      b.materiais ??= [];
      const agora = new Date().toISOString();
      const m = b.materiais.find((x) => x.id === id);
      if (m) {
        if (novo) await apagarArquivoDemo(m.arquivo_path);
        Object.assign(m, d, novo, { atualizado_em: agora });
      } else b.materiais.push({ ...d, ...novo!, id: b.ids++, atualizado_em: agora });
      salvar(b);
    },
    async excluirMaterial(m) {
      if (!ehTI(eu())) throw new Error('Só a equipe de T.I. pode excluir materiais.');
      const b = carregar();
      b.materiais = (b.materiais ?? []).filter((x) => x.id !== m.id);
      salvar(b);
      await apagarArquivoDemo(m.arquivo_path);
    },
    async arquivoMaterial(m) {
      const f = await lerArquivoDemo(m.arquivo_path);
      if (!f) throw new Error('Não conseguimos abrir este material. Atualize a página e tente de novo.');
      return f;
    },
    async urlVideo(m) {
      return URL.createObjectURL(await this.arquivoMaterial(m));
    },
    async definirFoto(foto) {
      const valor = foto instanceof Blob ? await lerArquivo(new File([foto], 'foto.jpg', { type: foto.type })) : foto;
      const b = carregar();
      b.usuarios.find((x) => x.id === eu().id)!.foto = valor;
      salvar(b);
    },

    async expediente() { return prazos().expediente; },
    async salvarExpediente(dados) {
      await espera(150);
      if (eu().perfil !== 'admin') throw new Error('Só a T.I. pode alterar o horário comercial.');
      salvarPrazos({ ...prazos(), expediente: dados });
    },
    async feriados() { return [...prazos().feriados].sort((a, b) => a.data.localeCompare(b.data)); },
    async adicionarFeriado(f) {
      await espera(150);
      if (eu().perfil !== 'admin') throw new Error('Só a T.I. pode cadastrar feriados.');
      const p = prazos();
      if (p.feriados.some((x) => x.data === f.data)) throw new Error('Essa data já está na lista de feriados.');
      salvarPrazos({ ...p, feriados: [...p.feriados, f] });
    },
    async removerFeriado(data) {
      await espera(150);
      if (eu().perfil !== 'admin') throw new Error('Só a T.I. pode remover feriados.');
      const p = prazos();
      salvarPrazos({ ...p, feriados: p.feriados.filter((x) => x.data !== data) });
    },
    async alterarSlaCategoria(categoriaId, horas) {
      await espera(150);
      if (eu().perfil !== 'admin') throw new Error('Só a T.I. pode alterar prazos.');
      const p = prazos();
      salvarPrazos({ ...p, sla: { ...p.sla, [categoriaId]: horas } });
    },

    // ---- Notificações (sino): no modo demonstração ficam só as do navegador ----
    async notificacoes() {
      return [];
    },
    async marcarNotificacoesLidas() {},
    aoNotificar() {
      return () => {};
    },
  };
}
