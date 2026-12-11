import { Bell, BellOff, LogOut, Moon, Search, Sun, Users, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { chatApi } from '../../lib/chat/api-chat';
import { useChat } from '../../lib/chat/contexto';
import { definirSom, somLigado } from '../../lib/chat/som';
import type { ConversaChat } from '../../lib/chat/tipos';
import { useAviso } from '../../lib/aviso';
import { useSessao } from '../../lib/sessao';
import { alternarTema, temaEscuro } from '../../lib/tema';
import { Carregando, MensagemErro, textoErro } from '../ui';
import { GerenciarGrupos } from './Grupos';
import { Avatar, IconeCanal, quandoNaLista } from './pecas';

const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function ListaConversas({ aoAbrir }: { aoAbrir: (id: number) => void }) {
  const { usuario, podeGerirCanais } = useSessao();
  const [grupos, setGrupos] = useState(false);
  const { conversas, erro, pessoas, online, canalAberto, nomeConversa, recarregar } = useChat();
  const [busca, setBusca] = useState('');
  const [som, setSom] = useState(somLigado());
  const [escuro, setEscuro] = useState(temaEscuro());
  const buscaRef = useRef<HTMLInputElement>(null);
  const navegar = useNavigate();
  const aviso = useAviso();

  const q = normalizar(busca.trim());
  const { canais, diretas, pessoasEncontradas } = useMemo(() => {
    const cs = (conversas ?? []).filter((c) => !q || normalizar(nomeConversa(c)).includes(q));
    const canais = cs.filter((c) => c.tipo !== 'direto').sort((a, b) => a.ordem - b.ordem);
    const diretas = cs.filter((c) => c.tipo === 'direto').sort((a, b) => (b.ultima_em ?? '').localeCompare(a.ultima_em ?? ''));
    const comDireta = new Set((conversas ?? []).filter((c) => c.tipo === 'direto').map((c) => c.outro_usuario_id));
    const pessoasEncontradas = q
      ? [...pessoas.values()].filter((p) => p.id !== usuario?.id && !comDireta.has(p.id) && normalizar(`${p.nome} ${p.setor_nome ?? ''}`).includes(q)).slice(0, 8)
      : [];
    return { canais, diretas, pessoasEncontradas };
  }, [conversas, pessoas, q, usuario, nomeConversa]);

  async function conversarCom(id: string) {
    try {
      const canal = await chatApi.abrirDireta(id);
      await recarregar();
      setBusca('');
      aoAbrir(canal);
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  function prévia(c: ConversaChat) {
    if (!c.ultima_em) return c.tipo === 'direto' ? 'Diga oi!' : c.descricao;
    const autor = c.ultima_autor_id === usuario?.id ? 'Você' : c.tipo === 'direto' ? '' : pessoas.get(c.ultima_autor_id ?? '')?.nome.split(' ')[0] ?? '';
    const texto = c.ultima_texto || (c.ultima_anexo ? 'Anexo' : '');
    return autor ? `${autor}: ${texto}` : texto;
  }

  function item(c: ConversaChat) {
    const outro = c.outro_usuario_id ? pessoas.get(c.outro_usuario_id) : null;
    const ativo = canalAberto === c.id;
    const temNovas = c.nao_lidas > 0 && !ativo;
    return (
      <li key={c.id}>
        <button
          onClick={() => aoAbrir(c.id)}
          aria-current={ativo ? 'true' : undefined}
          className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${ativo ? 'bg-brand-50 dark:bg-slate-800' : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'}`}
        >
          {c.tipo === 'direto' ? <Avatar id={c.outro_usuario_id ?? ''} nome={outro?.nome ?? '?'} online={online.has(c.outro_usuario_id ?? '')} /> : <IconeCanal c={c} />}
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className={`min-w-0 flex-1 truncate ${temNovas ? 'font-bold' : 'font-semibold'}`}>{nomeConversa(c)}</span>
              <span className={`shrink-0 text-[12px] ${temNovas ? 'font-semibold text-brand-700 dark:text-brand-300' : 'texto-suave'}`}>{quandoNaLista(c.ultima_em)}</span>
            </span>
            <span className="flex items-center gap-2">
              <span className={`min-w-0 flex-1 truncate text-[14px] ${temNovas ? 'text-tinta dark:text-slate-100' : 'texto-suave'}`}>{prévia(c)}</span>
              {c.silenciado && <BellOff className="h-4 w-4 shrink-0 texto-suave" aria-label="Silenciada" />}
              {temNovas && (
                <span className={`flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[12px] font-bold text-white ${c.silenciado ? 'bg-slate-400' : 'bg-brand-600 dark:bg-brand-400 dark:text-slate-900'}`}>
                  {c.nao_lidas > 99 ? '99+' : c.nao_lidas}<span className="sr-only"> não lidas</span>
                </span>
              )}
            </span>
          </span>
        </button>
      </li>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {grupos && <GerenciarGrupos aoFechar={() => setGrupos(false)} aoAbrir={aoAbrir} />}
      <div className="flex items-center gap-1 px-4 pb-2 pt-4">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Comunicação</h1>
        {podeGerirCanais && (
          <button
            className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[14px] font-semibold text-brand-700 hover:bg-slate-100 dark:text-brand-300 dark:hover:bg-slate-800"
            onClick={() => setGrupos(true)}
            title="Criar e editar canais e grupos"
          >
            <Users className="h-5 w-5" aria-hidden /> Gerenciar
          </button>
        )}
        <button
          className="flex h-10 w-10 items-center justify-center rounded-xl texto-suave hover:bg-slate-100 dark:hover:bg-slate-800"
          onClick={() => { definirSom(!som); setSom(!som); aviso(!som ? 'Som de mensagem ligado.' : 'Som de mensagem desligado.'); }}
          aria-label={som ? 'Desligar som de mensagens' : 'Ligar som de mensagens'}
          title={som ? 'Som ligado' : 'Som desligado'}
        >
          {som ? <Bell className="h-5 w-5" aria-hidden /> : <BellOff className="h-5 w-5" aria-hidden />}
        </button>
        <button className="flex h-10 w-10 items-center justify-center rounded-xl texto-suave hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden" onClick={() => setEscuro(alternarTema())} aria-label={escuro ? 'Usar modo claro' : 'Usar modo escuro'}>
          {escuro ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
        </button>
        <button className="flex h-10 w-10 items-center justify-center rounded-xl texto-suave hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden" onClick={async () => { await api.sair(); navegar('/'); }} aria-label="Sair">
          <LogOut className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="relative px-4 pb-3">
        <Search className="pointer-events-none absolute left-7 top-1/2 h-5 w-5 -translate-y-1/2 -mt-1.5 text-gray-500" aria-hidden />
        <label htmlFor="busca-chat" className="sr-only">Buscar pessoas ou conversas</label>
        <input ref={buscaRef} id="busca-chat" className="campo rounded-full py-2.5 pl-10 pr-10" placeholder="Buscar pessoa ou conversa" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {busca && (
          <button className="absolute right-6 top-1/2 -mt-1.5 -translate-y-1/2 rounded-full p-1 texto-suave" onClick={() => setBusca('')} aria-label="Limpar busca">
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {erro && <div className="px-2"><MensagemErro erro={erro} aoTentarDeNovo={recarregar} /></div>}
        {!conversas && !erro && <Carregando texto="Carregando conversas…" />}

        {pessoasEncontradas.length > 0 && (
          <section aria-label="Pessoas">
            <h2 className="px-3 pb-1 pt-2 text-[13px] font-semibold uppercase tracking-wide texto-suave">Pessoas</h2>
            <ul>
              {pessoasEncontradas.map((p) => (
                <li key={p.id}>
                  <button onClick={() => conversarCom(p.id)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800/60">
                    <Avatar id={p.id} nome={p.nome} online={online.has(p.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.nome}</span>
                      <span className="block truncate text-[14px] texto-suave">{[p.setor_nome, p.ramal && `Ramal ${p.ramal}`].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="text-[13px] font-semibold text-brand-700 dark:text-brand-300">Conversar</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {conversas && (
          <>
            {canais.length > 0 && (
              <section aria-label="Canais">
                <h2 className="px-3 pb-1 pt-2 text-[13px] font-semibold uppercase tracking-wide texto-suave">Canais</h2>
                <ul>{canais.map(item)}</ul>
              </section>
            )}
            <section aria-label="Conversas diretas">
              <h2 className="px-3 pb-1 pt-4 text-[13px] font-semibold uppercase tracking-wide texto-suave">Conversas diretas</h2>
              {diretas.length > 0 ? (
                <ul>{diretas.map(item)}</ul>
              ) : (
                !q && (
                  <p className="px-3 py-2 text-[15px] texto-suave">
                    Nenhuma conversa ainda.{' '}
                    <button className="link" onClick={() => buscaRef.current?.focus()}>Busque um colega</button> para começar.
                  </p>
                )
              )}
            </section>
            {q && !canais.length && !diretas.length && !pessoasEncontradas.length && (
              <p className="px-3 py-6 text-center texto-suave">Ninguém encontrado com “{busca}”. Confira a grafia.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
