import { idSessaoDemo } from '../api-demo';
import { SETORES, USUARIOS } from '../demo-dados';
import type { ChatApi, ConversaChat, MensagemChat, NotaChat, TipoCanal } from './tipos';
import { ehAudio, INTERVALO_CHAMADA_MS, PRAZO_EDITAR_MS, TEXTO_CHAMADA } from './tipos';
import { nomeAnexoChat, tipoAnexoChat, validarAnexoChat } from './tipos';

/* MODO DEMONSTRAÇÃO do chat: guarda tudo no navegador e usa BroadcastChannel
   para as mensagens chegarem "em tempo real" entre abas abertas. */

interface Canal { arquivado?: boolean; id: number; nome: string; descricao: string; tipo: TipoCanal; setor_id: number | null; somente_leitura: boolean; chave_direto: string | null; ordem: number; criado_por: string | null; ultima_mensagem_em: string }
interface Membro { canal_id: number; usuario_id: string; ultima_leitura: string; silenciado: boolean; papel?: 'membro' | 'admin' }
interface Banco { canais: Canal[]; membros: Membro[]; mensagens: MensagemChat[]; anexos: Record<string, string>; ids: number; notas?: (NotaChat & { autor_id: string })[] }

const CHAVE = 'central-chamados-chat-v2';
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('central-chamados-chat') : null;
const ouvintes = new Set<(m: MensagemChat, t: 'INSERT' | 'UPDATE') => void>();
bc?.addEventListener('message', (e) => {
  if (e.data?.tipo === 'msg') ouvintes.forEach((f) => f(e.data.m, e.data.t));
});
const espera = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const minAtras = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const setorDe = (uid: string) => USUARIOS.find((u) => u.id === uid)?.setor_id ?? null;
const ehDiretoriaOuAdmin = (uid: string) =>
  USUARIOS.find((u) => u.id === uid)?.perfil === 'admin' || SETORES.find((s) => s.id === setorDe(uid))?.nome === 'Diretoria';

function novoBanco(): Banco {
  const b: Banco = { canais: [], membros: [], mensagens: [], anexos: {}, ids: 1 };
  const geral = [
    ['avisos', 'Comunicados oficiais da empresa. Só a Diretoria e os gestores publicam aqui.', true],
    ['geral', 'Assuntos de trabalho que interessam a todos.', false],
    ['social', 'Aniversários, cafés e conversas leves.', false],
  ] as const;
  geral.forEach(([nome, descricao, ro], i) => b.canais.push({ id: b.ids++, nome, descricao, tipo: 'geral', setor_id: null, somente_leitura: ro, chave_direto: null, ordem: i + 1, criado_por: null, ultima_mensagem_em: minAtras(3000) }));
  const slug: Record<string, string> = { 'Pessoal/DP': 'dp', 'Contábil': 'contabil', 'T.I.': 'ti' };
  for (const s of SETORES) {
    b.canais.push({ id: b.ids++, nome: slug[s.nome] ?? s.nome.toLowerCase(), descricao: `Canal do setor ${s.nome}.`, tipo: 'setor', setor_id: s.id, somente_leitura: false, chave_direto: null, ordem: 10 + s.id, criado_por: null, ultima_mensagem_em: minAtras(3000) });
  }
  for (const u of USUARIOS) {
    for (const c of b.canais) {
      if (c.tipo === 'geral' || c.setor_id === u.setor_id) b.membros.push({ canal_id: c.id, usuario_id: u.id, ultima_leitura: minAtras(120), silenciado: false });
    }
  }
  const canal = (nome: string) => b.canais.find((c) => c.nome === nome && c.tipo !== 'direto')!.id;
  const msg = (canal_id: number, autor_id: string, texto: string, min: number) => {
    b.mensagens.push({ id: b.ids++, canal_id, autor_id, texto, anexo_path: null, anexo_nome: null, anexo_tipo: null, anexo_tamanho: null, removida: false, criada_em: minAtras(min) });
  };
  const dm = (a: string, c: string) => {
    const id = b.ids++;
    b.canais.push({ id, nome: 'Conversa direta', descricao: '', tipo: 'direto', setor_id: null, somente_leitura: false, chave_direto: [a, c].sort().join(':'), ordem: 100, criado_por: a, ultima_mensagem_em: minAtras(0) });
    b.membros.push({ canal_id: id, usuario_id: a, ultima_leitura: minAtras(120), silenciado: false }, { canal_id: id, usuario_id: c, ultima_leitura: minAtras(120), silenciado: false });
    return id;
  };
  msg(canal('avisos'), 'u-helena', 'Bom dia, pessoal! Lembrete: o prazo da DCTFWeb deste mês vence dia 15. Quem tiver pendência de cliente, avise o seu coordenador até quarta.', 1500);
  msg(canal('avisos'), 'u-helena', 'Na sexta-feira o escritório fecha às 16h por causa da confraternização de fim de ano. 🎄', 300);
  msg(canal('geral'), 'u-rafael', 'Pessoal, a partir de hoje os pedidos para a T.I. são pelo ELO, na aba Ajuda T.I.. Fica tudo registrado e ninguém se perde no WhatsApp. 🙂', 1460);
  msg(canal('geral'), 'u-ana', 'Alguém sabe se o certificado do cliente Padaria Boa Vista já foi renovado?', 200);
  msg(canal('geral'), 'u-mariana', 'Foi sim, Ana! Renovamos semana passada. Está na pasta do cliente.', 190);
  msg(canal('social'), 'u-patricia', 'Hoje é aniversário do João do Contábil! 🎂 Bolo na copa às 15h.', 400);
  msg(canal('social'), 'u-joao', 'Obrigado, gente! Podem descer que o bolo é de cenoura com chocolate.', 380);
  msg(canal('social'), 'u-bruno', 'Parabéns, João! Já estou descendo 😄', 375);
  msg(canal('fiscal'), 'u-carlos', 'Mariana, você já transmitiu o SPED Fiscal da Transportadora Silva?', 95);
  msg(canal('fiscal'), 'u-mariana', 'Ainda não, está faltando o inventário. Pedi para o cliente ontem.', 90);
  msg(canal('fiscal'), 'u-carlos', 'Beleza. Se chegar até amanhã dá tempo tranquilo.', 88);
  msg(canal('contabil'), 'u-ana', 'João, consegue revisar a conciliação bancária da Clínica Vida antes do fechamento?', 140);
  msg(canal('contabil'), 'u-joao', 'Consigo sim, olho depois do almoço.', 130);
  msg(canal('dp'), 'u-juliana', 'Anotação para mim: conferir as férias de janeiro no eSocial até sexta.', 60);
  msg(canal('financeiro'), 'u-bruno', 'Boletos de honorários de dezembro já foram enviados aos clientes.', 500);
  msg(canal('atendimento'), 'u-patricia', 'Cliente da Mercearia Central ligou pedindo a 2ª via da guia do Simples. Já encaminhei para o Fiscal.', 45);
  msg(canal('diretoria'), 'u-helena', 'Lucas, vamos alinhar o orçamento de equipamentos de 2027 na segunda?', 600);
  msg(canal('diretoria'), 'u-lucas', 'Combinado. Levo a lista de computadores que estão com mais de 5 anos.', 580);
  msg(canal('ti'), 'u-rafael', 'Lucas, o roteador do Fiscal está reiniciando sozinho. Vou pedir orçamento de um novo.', 50);
  const d1 = dm('u-carlos', 'u-mariana');
  msg(d1, 'u-carlos', 'Mari, vai almoçar que horas hoje?', 26);
  msg(d1, 'u-carlos', 'Queria passar uns pontos do cliente novo com você.', 25);
  const d2 = dm('u-rafael', 'u-mariana');
  msg(d2, 'u-rafael', 'Mariana, o wi-fi da sua sala voltou? Se cair de novo, abre um chamado que eu já vejo.', 180);
  msg(d2, 'u-mariana', 'Voltou sim, obrigada Rafael!', 170);
  // Grupo de exemplo: todos leem, só os gestores escrevem
  const g = b.ids++;
  b.canais.push({ id: g, nome: 'Recados da coordenação', descricao: 'Orientações dos coordenadores. Só os gestores escrevem aqui.', tipo: 'grupo', setor_id: null, somente_leitura: true, chave_direto: null, ordem: 50, criado_por: 'u-rafael', ultima_mensagem_em: minAtras(0) });
  for (const u of USUARIOS) {
    b.membros.push({ canal_id: g, usuario_id: u.id, ultima_leitura: minAtras(120), silenciado: false, papel: ['u-helena', 'u-carlos'].includes(u.id) ? 'admin' : 'membro' });
  }
  msg(g, 'u-carlos', 'Pessoal do Fiscal e do Contábil: a partir de segunda, os fechamentos devem ser conferidos por duas pessoas antes do envio ao cliente.', 70);
  for (const c of b.canais) {
    const ult = b.mensagens.filter((m) => m.canal_id === c.id).at(-1);
    if (ult) c.ultima_mensagem_em = ult.criada_em;
  }
  return b;
}

function carregar(): Banco {
  const s = localStorage.getItem(CHAVE);
  if (s) return JSON.parse(s) as Banco;
  const b = novoBanco();
  salvar(b);
  return b;
}
function salvar(b: Banco) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(b));
  } catch {
    throw new Error('O espaço do modo demonstração acabou. Use "Restaurar dados de exemplo" no topo da tela.');
  }
}
function eu() {
  const id = idSessaoDemo();
  if (!id) throw new Error('Sua sessão expirou. Entre de novo, por favor.');
  return id;
}
function emitir(m: MensagemChat, t: 'INSERT' | 'UPDATE') {
  ouvintes.forEach((f) => f(m, t));
  bc?.postMessage({ tipo: 'msg', m, t });
}
function membro(b: Banco, canalId: number, uid: string) {
  return b.membros.find((m) => m.canal_id === canalId && m.usuario_id === uid);
}
function ehAdmin(uid: string) {
  const banco = JSON.parse(localStorage.getItem('central-chamados-demo-v1') ?? '{}') as { usuarios?: { id: string; perfil: string }[] };
  return (banco.usuarios?.find((u) => u.id === uid) ?? USUARIOS.find((u) => u.id === uid))?.perfil === 'admin';
}
/** T.I. (admin), Diretoria e gestores podem gerenciar canais e grupos */
function podeGerir(uid: string) {
  const banco = JSON.parse(localStorage.getItem('central-chamados-demo-v1') ?? '{}') as { usuarios?: { id: string; perfil: string; gestor?: boolean; setor_id: number | null }[] };
  const u = banco.usuarios?.find((x) => x.id === uid) ?? USUARIOS.find((x) => x.id === uid);
  return !!u && (u.perfil === 'admin' || !!(u as { gestor?: boolean }).gestor || SETORES.find((s) => s.id === u.setor_id)?.nome === 'Diretoria');
}
function podePostar(b: Banco, c: Canal, uid: string) {
  const m = membro(b, c.id, uid);
  if (!m || c.arquivado) return false;
  if (!c.somente_leitura) return true;
  if (m.papel === 'admin' || ehAdmin(uid)) return true;
  if (c.tipo !== 'geral') return false;
  const banco = JSON.parse(localStorage.getItem('central-chamados-demo-v1') ?? '{}') as { usuarios?: { id: string; gestor?: boolean }[] };
  return ehDiretoriaOuAdmin(uid) || !!banco.usuarios?.find((u) => u.id === uid)?.gestor;
}
function lerArquivo(f: File): Promise<string> {
  if (f.size > 2 * 1024 * 1024) return Promise.reject(new Error('No modo demonstração, envie arquivos de até 2 MB.'));
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => erro(new Error('Não conseguimos ler o arquivo. Tente outro.'));
    r.readAsDataURL(f);
  });
}

/** Pessoas de exemplo que aparecem "online" para a demonstração parecer viva */
const SEMPRE_ONLINE = ['u-carlos', 'u-ana', 'u-rafael', 'u-patricia'];

export function criarChatDemo(): ChatApi {
  return {
    async conversas() {
      await espera();
      const b = carregar();
      const uid = eu();
      return b.membros
        .filter((m) => m.usuario_id === uid)
        .map((m): ConversaChat | null => {
          const c = b.canais.find((x) => x.id === m.canal_id)!;
          if (c.arquivado) return null;
          const msgs = b.mensagens.filter((x) => x.canal_id === c.id && !x.removida);
          const ult = msgs.at(-1);
          if (c.tipo === 'direto' && !ult && c.criado_por !== uid) return null;
          return {
            id: c.id, nome: c.nome, descricao: c.descricao, tipo: c.tipo, somente_leitura: c.somente_leitura,
            pode_postar: podePostar(b, c, uid),
            outro_usuario_id: c.tipo === 'direto' ? b.membros.find((x) => x.canal_id === c.id && x.usuario_id !== uid)?.usuario_id ?? null : null,
            silenciado: m.silenciado,
            nao_lidas: Math.min(100, msgs.filter((x) => x.criada_em > m.ultima_leitura && x.autor_id !== uid).length),
            ultima_leitura: m.ultima_leitura,
            ultima_texto: ult?.texto ?? null, ultima_autor_id: ult?.autor_id ?? null, ultima_anexo: !!ult?.anexo_path,
            ultima_em: ult?.criada_em ?? null, ordem: c.ordem,
          };
        })
        .filter((x): x is ConversaChat => !!x);
    },
    async mensagens(canalId, antesDe, limite = 40) {
      await espera();
      const b = carregar();
      if (!membro(b, canalId, eu())) throw new Error('Você não participa desta conversa.');
      const todas = b.mensagens.filter((m) => m.canal_id === canalId && (!antesDe || m.id < antesDe));
      return todas.slice(-limite);
    },
    async enviar(canalId, texto, anexo, respostaA) {
      const uid = eu();
      let anexoCampos: Partial<MensagemChat> = {};
      let dados: string | null = null;
      if (anexo) {
        const problema = validarAnexoChat(anexo);
        if (problema) throw new Error(problema);
        dados = await lerArquivo(anexo);
      }
      const b = carregar();
      const c = b.canais.find((x) => x.id === canalId);
      if (!c || !podePostar(b, c, uid)) throw new Error('Você não pode enviar mensagens nesta conversa.');
      if (dados && anexo) {
        const path = `${canalId}/${uid}/${Date.now()}-${anexo.name}`;
        b.anexos[path] = dados;
        anexoCampos = { anexo_path: path, anexo_nome: nomeAnexoChat(anexo), anexo_tipo: tipoAnexoChat(anexo), anexo_tamanho: anexo.size };
      }
      const m: MensagemChat = {
        id: b.ids++, canal_id: canalId, autor_id: uid, texto: texto.trim().slice(0, 4000), anexo_path: null, anexo_nome: null,
        anexo_tipo: null, anexo_tamanho: null, removida: false, criada_em: new Date().toISOString(), ...anexoCampos,
        resposta_a: respostaA && b.mensagens.some((x) => x.id === respostaA && x.canal_id === canalId) ? respostaA : null,
      };
      b.mensagens.push(m);
      c.ultima_mensagem_em = m.criada_em;
      membro(b, canalId, uid)!.ultima_leitura = m.criada_em;
      salvar(b);
      emitir(m, 'INSERT');
      return m;
    },
    async mensagem(id) {
      const b = carregar();
      const m = b.mensagens.find((x) => x.id === id);
      return m && membro(b, m.canal_id, eu()) ? m : null;
    },
    async marcarLido(canalId) {
      const b = carregar();
      const m = membro(b, canalId, eu());
      if (m) { m.ultima_leitura = new Date().toISOString(); salvar(b); }
    },
    async silenciar(canalId, silenciar) {
      const b = carregar();
      const m = membro(b, canalId, eu());
      if (m) { m.silenciado = silenciar; salvar(b); }
    },
    async abrirDireta(usuarioId) {
      await espera();
      const uid = eu();
      if (usuarioId === uid) throw new Error('Escolha outra pessoa para conversar.');
      const b = carregar();
      const chave = [uid, usuarioId].sort().join(':');
      let c = b.canais.find((x) => x.chave_direto === chave);
      if (!c) {
        c = { id: b.ids++, nome: 'Conversa direta', descricao: '', tipo: 'direto', setor_id: null, somente_leitura: false, chave_direto: chave, ordem: 100, criado_por: uid, ultima_mensagem_em: new Date().toISOString() };
        b.canais.push(c);
        const agora = new Date().toISOString();
        b.membros.push({ canal_id: c.id, usuario_id: uid, ultima_leitura: agora, silenciado: false }, { canal_id: c.id, usuario_id: usuarioId, ultima_leitura: agora, silenciado: false });
        salvar(b);
      }
      return c.id;
    },
    async editar(mensagemId, texto) {
      await espera();
      const uid = eu();
      const b = carregar();
      const m = b.mensagens.find((x) => x.id === mensagemId);
      if (!m) throw new Error('Mensagem não encontrada.');
      if (m.autor_id !== uid) throw new Error('Você só pode editar as suas próprias mensagens.');
      if (m.removida || m.chamada || ehAudio(m.anexo_tipo)) throw new Error('Esta mensagem não pode ser editada.');
      if (Date.now() - new Date(m.criada_em).getTime() > PRAZO_EDITAR_MS) throw new Error('Passaram mais de 5 minutos: esta mensagem não pode mais ser editada.');
      const novo = texto.trim().slice(0, 4000);
      if (!novo && !m.anexo_path) throw new Error('A mensagem não pode ficar vazia.');
      if (novo === m.texto) return;
      Object.assign(m, { texto: novo, editada: true });
      salvar(b);
      emitir(m, 'UPDATE');
    },
    async chamarAtencao(canalId) {
      await espera();
      const uid = eu();
      const b = carregar();
      const c = b.canais.find((x) => x.id === canalId);
      if (!c || !podePostar(b, c, uid)) throw new Error('Você não pode enviar mensagens nesta conversa.');
      if (c.tipo !== 'direto') throw new Error('Só dá para chamar a atenção em conversas diretas.');
      if (b.mensagens.some((x) => x.canal_id === canalId && x.autor_id === uid && x.chamada && Date.now() - new Date(x.criada_em).getTime() < INTERVALO_CHAMADA_MS)) {
        throw new Error('Você acabou de chamar a atenção. Espere 30 segundos para chamar de novo.');
      }
      const m: MensagemChat = {
        id: b.ids++, canal_id: canalId, autor_id: uid, texto: TEXTO_CHAMADA, anexo_path: null, anexo_nome: null, anexo_tipo: null,
        anexo_tamanho: null, removida: false, criada_em: new Date().toISOString(), resposta_a: null, chamada: true,
      };
      b.mensagens.push(m);
      c.ultima_mensagem_em = m.criada_em;
      membro(b, canalId, uid)!.ultima_leitura = m.criada_em;
      salvar(b);
      emitir(m, 'INSERT');
      return m;
    },
    async notas(canalId) {
      const uid = eu();
      const todas = (carregar().notas ?? []).filter((n) => n.autor_id === uid);
      const lista = canalId ? todas.filter((n) => n.canal_id === canalId) : todas.filter((n) => !n.concluida && n.alarme_em && !n.alarme_visto_em);
      return lista.sort((a, b) => Number(a.concluida) - Number(b.concluida) || (a.alarme_em ?? '9').localeCompare(b.alarme_em ?? '9') || b.id - a.id);
    },
    async salvarNota(n) {
      const uid = eu();
      const b = carregar();
      b.notas ??= [];
      if (!n.texto.trim()) throw new Error('Escreva o que ficou combinado.');
      let nota = n.id ? b.notas.find((x) => x.id === n.id && x.autor_id === uid) : undefined;
      if (nota) {
        if (nota.alarme_em !== n.alarme_em) nota.alarme_visto_em = null;
        Object.assign(nota, { texto: n.texto.trim(), alarme_em: n.alarme_em });
      } else {
        if (!membro(b, n.canal_id, uid)) throw new Error('Você não participa desta conversa.');
        nota = { id: b.ids++, canal_id: n.canal_id, autor_id: uid, texto: n.texto.trim(), alarme_em: n.alarme_em, concluida: false, alarme_visto_em: null, criada_em: new Date().toISOString() };
        b.notas.push(nota);
      }
      salvar(b);
      return nota;
    },
    async atualizarNota(id, dados) {
      const b = carregar();
      const nota = b.notas?.find((x) => x.id === id && x.autor_id === eu());
      if (!nota) throw new Error('Nota não encontrada.');
      if (dados.alarme_em !== undefined && dados.alarme_em !== nota.alarme_em) nota.alarme_visto_em = null;
      Object.assign(nota, dados);
      salvar(b);
    },
    async apagarNota(id) {
      const b = carregar();
      b.notas = (b.notas ?? []).filter((x) => !(x.id === id && x.autor_id === eu()));
      salvar(b);
    },
    async pessoas() {
      const banco = JSON.parse(localStorage.getItem('central-chamados-demo-v1') ?? '{}') as { usuarios?: { id: string; foto?: string | null }[] };
      return USUARIOS.filter((u) => u.ativo).map((u) => ({ id: u.id, nome: u.nome, ramal: u.ramal, setor_nome: SETORES.find((s) => s.id === u.setor_id)?.nome ?? null, foto: banco.usuarios?.find((x) => x.id === u.id)?.foto ?? null }))
        .sort((a, b) => a.nome.localeCompare(b.nome));
    },
    async grupos() {
      await espera();
      return carregar().canais.filter((c) => (c.tipo === 'grupo' || c.tipo === 'geral') && !c.arquivado)
        .map(({ id, tipo, nome, descricao, somente_leitura }) => ({ id, tipo, nome, descricao, somente_leitura }))
        .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome));
    },
    async membrosGrupo(id) {
      if (!podeGerir(eu())) throw new Error('Só a T.I., a Diretoria e os gestores podem ver a configuração.');
      return carregar().membros.filter((m) => m.canal_id === id).map((m) => ({ usuario_id: m.usuario_id, gestor: m.papel === 'admin' }));
    },
    async salvarGrupo(d) {
      await espera();
      const uid = eu();
      if (!podeGerir(uid)) throw new Error('Só a T.I., a Diretoria e os gestores podem criar ou alterar canais e grupos.');
      let nome = d.nome.replace(/^#+/, '').trim();
      if (nome.length < 2 || nome.length > 40) throw new Error('Dê um nome (de 2 a 40 letras).');
      const b = carregar();
      let c = d.id ? b.canais.find((x) => x.id === d.id && (x.tipo === 'grupo' || x.tipo === 'geral') && !x.arquivado) : undefined;
      if (d.id && !c) throw new Error('Canal ou grupo não encontrado. Ele pode ter sido arquivado.');
      const tipo: TipoCanal = c ? c.tipo : d.todaEmpresa ? 'geral' : 'grupo';
      if (tipo === 'geral') nome = nome.toLowerCase().replace(/\s+/g, '-');
      const todos = tipo === 'geral'
        ? (JSON.parse(localStorage.getItem('central-chamados-demo-v1') ?? '{}').usuarios as { id: string; ativo: boolean }[] ?? USUARIOS).filter((u) => u.ativo).map((u) => u.id)
        : [...new Set([...d.membros, ...d.gestores, uid])];
      if (tipo === 'grupo' && !todos.length) throw new Error('Escolha quem vai participar do grupo.');
      if (tipo === 'grupo' && d.soGestores && !d.gestores.length) throw new Error('Escolha pelo menos um gestor: só eles vão poder escrever neste grupo.');
      if (!c) {
        c = { id: b.ids++, nome, descricao: d.descricao.trim(), tipo, setor_id: null, somente_leitura: d.soGestores, chave_direto: null, ordem: tipo === 'geral' ? 5 : 50, criado_por: uid, ultima_mensagem_em: new Date().toISOString() };
        b.canais.push(c);
      } else {
        Object.assign(c, { nome, descricao: d.descricao.trim(), somente_leitura: d.soGestores });
      }
      const id = c.id;
      b.membros = b.membros.filter((m) => m.canal_id !== id || todos.includes(m.usuario_id));
      const agora = new Date().toISOString();
      for (const u of todos) {
        const papel = d.gestores.includes(u) ? 'admin' : 'membro';
        const m = membro(b, id, u);
        if (m) m.papel = papel;
        else b.membros.push({ canal_id: id, usuario_id: u, ultima_leitura: agora, silenciado: false, papel });
      }
      salvar(b);
      return id;
    },
    async arquivarGrupo(id) {
      await espera();
      if (!podeGerir(eu())) throw new Error('Só a T.I., a Diretoria e os gestores podem arquivar canais e grupos.');
      const b = carregar();
      const c = b.canais.find((x) => x.id === id && (x.tipo === 'grupo' || x.tipo === 'geral'));
      if (!c) throw new Error('Canal ou grupo não encontrado.');
      c.arquivado = true;
      salvar(b);
    },
    async urlAnexo(path) {
      return carregar().anexos[path] ?? null;
    },
    aoReceber(cb) {
      ouvintes.add(cb);
      return () => { ouvintes.delete(cb); };
    },
    presenca(meuId, cb) {
      // cada aba avisa as outras que está viva a cada 10 s
      const vistos = new Map<string, number>();
      const publicar = () => cb(new Set([...SEMPRE_ONLINE, meuId, ...[...vistos].filter(([, t]) => Date.now() - t < 25_000).map(([id]) => id)]));
      const aoMsg = (e: MessageEvent) => {
        if (e.data?.tipo === 'online') { vistos.set(e.data.id, Date.now()); publicar(); }
      };
      bc?.addEventListener('message', aoMsg);
      const pulso = () => bc?.postMessage({ tipo: 'online', id: meuId });
      pulso();
      publicar();
      const t = setInterval(() => { pulso(); publicar(); }, 10_000);
      return () => { clearInterval(t); bc?.removeEventListener('message', aoMsg); };
    },
  };
}
