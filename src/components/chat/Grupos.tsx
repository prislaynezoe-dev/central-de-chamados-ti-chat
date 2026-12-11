import { Archive, Building2, Hash, Megaphone, Pencil, Plus, Search, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { chatApi } from '../../lib/chat/api-chat';
import { useChat } from '../../lib/chat/contexto';
import type { GrupoChat } from '../../lib/chat/tipos';
import { useAviso } from '../../lib/aviso';
import { useSessao } from '../../lib/sessao';
import { Carregando, Girando, MensagemErro, textoErro } from '../ui';
import { Avatar } from './pecas';

const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Janela simples sobre a tela (fecha com Esc ou clicando fora) */
function Janela({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar(); };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [aoFechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 md:items-center md:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className="flex max-h-[92dvh] w-full max-w-lg animate-surgir flex-col rounded-t-3xl bg-white shadow-xl dark:bg-slate-900 md:rounded-3xl">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-700">
          <h2 className="mr-auto text-xl font-bold">{titulo}</h2>
          <button className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800" onClick={aoFechar} aria-label="Fechar">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Lista de grupos + criar/editar. Só aparece para administradores. */
export function GerenciarGrupos({ aoFechar, aoAbrir, grupoInicial }: { aoFechar: () => void; aoAbrir: (id: number) => void; grupoInicial?: number }) {
  const [grupos, setGrupos] = useState<GrupoChat[] | null>(null);
  const [erro, setErro] = useState('');
  const [editando, setEditando] = useState<number | 'novo' | null>(grupoInicial ?? null);

  async function carregar() {
    try { setGrupos(await chatApi.grupos()); setErro(''); } catch (e) { setErro(textoErro(e)); }
  }
  useEffect(() => { carregar(); }, []);

  if (editando !== null) {
    return (
      <EditorGrupo
        grupoId={editando === 'novo' ? null : editando}
        aoFechar={() => (grupoInicial ? aoFechar() : (setEditando(null), carregar()))}
        aoSalvar={(id, novo) => { if (novo) { aoFechar(); aoAbrir(id); } else if (grupoInicial) aoFechar(); else { setEditando(null); carregar(); } }}
        aoArquivar={() => { if (grupoInicial) aoFechar(); else { setEditando(null); carregar(); } }}
      />
    );
  }

  return (
    <Janela titulo="Canais e grupos" aoFechar={aoFechar}>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <p className="mb-4 text-[15px] texto-suave texto-corrido">
          Canais reúnem a empresa toda; grupos reúnem só as pessoas que você escolher. Marque “Só gestores enviam” para avisos: os demais participantes só leem.
        </p>
        <button className="btn-primario mb-4 w-full" onClick={() => setEditando('novo')}>
          <Plus className="h-5 w-5" aria-hidden /> Novo canal ou grupo
        </button>
        {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
        {!grupos && !erro && <Carregando texto="Carregando…" />}
        {grupos?.length === 0 && <p className="py-4 text-center texto-suave">Nenhum canal ou grupo criado ainda.</p>}
        <ul className="flex flex-col gap-1">
          {grupos?.map((g) => (
            <li key={g.id}>
              <button onClick={() => setEditando(g.id)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300" aria-hidden>
                  {g.somente_leitura ? <Megaphone className="h-5 w-5" /> : g.tipo === 'geral' ? <Hash className="h-5 w-5" /> : <Users className="h-5 w-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{g.tipo === 'geral' ? `#${g.nome}` : g.nome}</span>
                  <span className="block truncate text-[14px] texto-suave">{g.tipo === 'geral' ? 'Canal · toda a empresa' : 'Grupo'} · {g.somente_leitura ? 'só gestores enviam' : 'todos conversam'}</span>
                </span>
                <Pencil className="h-4 w-4 texto-suave" aria-hidden />
                <span className="sr-only">Editar</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Janela>
  );
}

function EditorGrupo({ grupoId, aoFechar, aoSalvar, aoArquivar }: {
  grupoId: number | null;
  aoFechar: () => void;
  aoSalvar: (id: number, novo: boolean) => void;
  aoArquivar: () => void;
}) {
  const { usuario } = useSessao();
  const { pessoas, recarregar } = useChat();
  const aviso = useAviso();
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [soGestores, setSoGestores] = useState(false);
  const [todaEmpresa, setTodaEmpresa] = useState(false);
  const [membros, setMembros] = useState<Set<string>>(new Set(grupoId ? [] : [usuario?.id ?? '']));
  const [gestores, setGestores] = useState<Set<string>>(new Set(grupoId ? [] : [usuario?.id ?? '']));
  const [carregando, setCarregando] = useState(!!grupoId);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!grupoId) return;
    (async () => {
      try {
        const g = (await chatApi.grupos()).find((x) => x.id === grupoId);
        if (g) { setNome(g.nome); setDescricao(g.descricao); setSoGestores(g.somente_leitura); setTodaEmpresa(g.tipo === 'geral'); }
        const ms = await chatApi.membrosGrupo(grupoId);
        setMembros(new Set(ms.map((m) => m.usuario_id)));
        setGestores(new Set(ms.filter((m) => m.gestor).map((m) => m.usuario_id)));
      } catch (e) {
        setErro(textoErro(e));
      } finally {
        setCarregando(false);
      }
    })();
  }, [grupoId]);

  const lista = useMemo(() => [...pessoas.values()].sort((a, b) => a.nome.localeCompare(b.nome)), [pessoas]);
  const setores = useMemo(() => [...new Set(lista.map((p) => p.setor_nome).filter((s): s is string => !!s))].sort(), [lista]);
  const q = normalizar(busca.trim());
  const visiveis = lista.filter((p) => !q || normalizar(`${p.nome} ${p.setor_nome ?? ''}`).includes(q));

  function alternar(set: Set<string>, id: string, ligar: boolean) {
    const n = new Set(set);
    if (ligar) n.add(id); else n.delete(id);
    return n;
  }
  function marcarParticipa(id: string, sim: boolean) {
    setMembros((s) => alternar(s, id, sim));
    if (!sim) setGestores((s) => alternar(s, id, false));
  }
  function marcarGestor(id: string, sim: boolean) {
    setGestores((s) => alternar(s, id, sim));
    if (sim) setMembros((s) => alternar(s, id, true));
  }
  function adicionarVarios(ids: string[]) {
    setMembros((s) => new Set([...s, ...ids]));
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (nome.trim().replace(/^#+/, '').length < 2) return setErro('Dê um nome ao grupo, por exemplo: Avisos da gestão.');
    if (!todaEmpresa && !membros.size) return setErro('Escolha quem vai participar do grupo.');
    if (!todaEmpresa && soGestores && !gestores.size) return setErro('Marque pelo menos um gestor: só eles vão poder escrever neste grupo.');
    setSalvando(true);
    try {
      const id = await chatApi.salvarGrupo({ id: grupoId, nome, descricao, soGestores, membros: todaEmpresa ? [] : [...membros], gestores: [...gestores], todaEmpresa });
      await recarregar();
      aviso(grupoId ? 'Alterações salvas.' : todaEmpresa ? 'Canal criado! Toda a empresa já pode ver.' : 'Grupo criado! Os participantes já podem ver.');
      aoSalvar(id, !grupoId);
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function arquivar() {
    if (!grupoId || !window.confirm(`Arquivar "${nome}"? Ele some da lista de todos. As mensagens ficam guardadas.`)) return;
    try {
      await chatApi.arquivarGrupo(grupoId);
      await recarregar();
      aviso('Grupo arquivado.');
      aoArquivar();
    } catch (e) {
      setErro(textoErro(e));
    }
  }

  return (
    <Janela titulo={grupoId ? (todaEmpresa ? 'Editar canal' : 'Editar grupo') : 'Novo canal ou grupo'} aoFechar={aoFechar}>
      {carregando ? <div className="p-6"><Carregando /></div> : (
        <form onSubmit={salvar} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {erro && <div className="mb-3"><MensagemErro erro={erro} /></div>}
            {!grupoId && (
              <fieldset className="mb-4 grid grid-cols-2 gap-2">
                <legend className="rotulo">O que você quer criar?</legend>
                {([[true, 'Canal', 'Toda a empresa participa', Building2], [false, 'Grupo', 'Só quem você escolher', Users]] as const).map(([v, t, d, I]) => (
                  <label key={t} className={`flex cursor-pointer flex-col gap-1 rounded-xl border-[1.5px] p-3 transition ${todaEmpresa === v ? 'border-brand-600 bg-brand-50 dark:bg-slate-800' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'}`}>
                    <input type="radio" name="g-tipo" className="sr-only" checked={todaEmpresa === v} onChange={() => setTodaEmpresa(v)} />
                    <I className="h-5 w-5 text-brand-600 dark:text-brand-300" aria-hidden />
                    <span className="font-semibold">{t}</span>
                    <span className="text-[13px] texto-suave">{d}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <div className="mb-3">
              <label className="rotulo" htmlFor="g-nome">{todaEmpresa ? 'Nome do canal' : 'Nome do grupo'}</label>
              <input id="g-nome" className="campo" maxLength={40} value={nome} onChange={(e) => setNome(e.target.value)} placeholder={todaEmpresa ? 'Ex.: comunicados-rh' : 'Ex.: Coordenadores'} autoFocus={!grupoId} />
            </div>
            <div className="mb-3">
              <label className="rotulo" htmlFor="g-desc">Descrição (opcional)</label>
              <input id="g-desc" className="campo" maxLength={160} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Para que serve" />
            </div>
            <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
              <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={soGestores} onChange={(e) => setSoGestores(e.target.checked)} />
              <span>
                <span className="block font-semibold">Só gestores enviam mensagens</span>
                <span className="block text-[14px] texto-suave">Bom para avisos: os demais participantes só leem.</span>
              </span>
            </label>

            {todaEmpresa && (
              <p className="mb-3 rounded-xl bg-slate-100 px-3 py-2 text-[14px] texto-suave texto-corrido dark:bg-slate-800">
                Todas as pessoas ativas participam deste canal, inclusive quem for cadastrado depois.
                {soGestores ? ' Marque abaixo quem são os gestores que podem escrever (a Diretoria e os gestores do cadastro já podem).' : ''}
              </p>
            )}
            {(!todaEmpresa || soGestores) && (<>
            {!todaEmpresa && <p className="rotulo mb-1">Participantes ({membros.size})</p>}
            {!todaEmpresa && <div className="mb-2 flex flex-wrap gap-1.5">
              <button type="button" className="rounded-full bg-slate-100 px-3 py-1 text-[13px] font-semibold hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700" onClick={() => adicionarVarios(lista.map((p) => p.id))}>
                + Todos
              </button>
              {setores.map((s) => (
                <button key={s} type="button" className="rounded-full bg-slate-100 px-3 py-1 text-[13px] font-semibold hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
                  onClick={() => adicionarVarios(lista.filter((p) => p.setor_nome === s).map((p) => p.id))}>
                  + {s}
                </button>
              ))}
              {membros.size > 0 && (
                <button type="button" className="rounded-full px-3 py-1 text-[13px] font-semibold texto-suave hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { setMembros(new Set()); setGestores(new Set()); }}>
                  Limpar
                </button>
              )}
            </div>}
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
              <label htmlFor="g-busca" className="sr-only">Buscar pessoa</label>
              <input id="g-busca" className="campo py-2 pl-9" placeholder="Buscar pessoa" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            <ul className="flex flex-col">
              {visiveis.map((p) => {
                const participa = membros.has(p.id);
                const gestor = gestores.has(p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                    {!todaEmpresa && <input type="checkbox" id={`g-m-${p.id}`} className="h-5 w-5 accent-brand-600" checked={participa} onChange={(e) => marcarParticipa(p.id, e.target.checked)} />}
                    <label htmlFor={`g-m-${p.id}`} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <Avatar id={p.id} nome={p.nome} tamanho="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">{p.nome}{p.id === usuario?.id ? ' (você)' : ''}</span>
                        {p.setor_nome && <span className="block truncate text-[13px] texto-suave">{p.setor_nome}</span>}
                      </span>
                    </label>
                    {soGestores && (
                      <button
                        type="button"
                        onClick={() => marcarGestor(p.id, !gestor)}
                        aria-pressed={gestor}
                        className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold ${gestor ? 'bg-brand-600 text-white dark:bg-brand-400 dark:text-slate-900' : 'bg-slate-100 texto-suave hover:bg-slate-200 dark:bg-slate-800'}`}
                      >
                        {gestor ? 'Gestor ✓' : 'Gestor'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            </>)}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-700">
            {grupoId && (
              <button type="button" className="btn-fantasma mr-auto text-red-700 dark:text-red-400" onClick={arquivar}>
                <Archive className="h-4 w-4" aria-hidden /> Arquivar
              </button>
            )}
            <button type="button" className="btn-secundario ml-auto" onClick={aoFechar}>Cancelar</button>
            <button type="submit" className="btn-primario" disabled={salvando}>{salvando && <Girando />}{grupoId ? 'Salvar' : todaEmpresa ? 'Criar canal' : 'Criar grupo'}</button>
          </div>
        </form>
      )}
    </Janela>
  );
}
