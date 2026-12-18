import { AlarmClock, Check, Pencil, Plus, StickyNote, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { chatApi } from '../../lib/chat/api-chat';
import type { NotaChat } from '../../lib/chat/tipos';
import { useAviso } from '../../lib/aviso';
import { Carregando, Girando, textoErro } from '../ui';

/** Avisa as outras partes do app (alarme, contador) que as notas mudaram */
export const avisarNotasMudaram = () => window.dispatchEvent(new Event('elo-notas'));

export function useAoMudarNotas(cb: () => void) {
  useEffect(() => {
    window.addEventListener('elo-notas', cb);
    return () => window.removeEventListener('elo-notas', cb);
  }, [cb]);
}

/** Quantas notas desta conversa ainda não foram concluídas */
export function useNotasPendentes(canalId: number) {
  const [n, setN] = useState(0);
  const carregar = useCallback(() => {
    chatApi.notas(canalId).then((ns) => setN(ns.filter((x) => !x.concluida).length)).catch(() => setN(0));
  }, [canalId]);
  useEffect(() => { carregar(); }, [carregar]);
  useAoMudarNotas(carregar);
  return n;
}

/** "2026-12-18T14:30" (campo datetime-local, hora local) <-> ISO */
function paraCampo(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const doCampo = (v: string) => (v ? new Date(v).toISOString() : null);

export function quandoAlarme(iso: string) {
  const d = new Date(iso);
  const hoje = new Date();
  const amanha = new Date(Date.now() + 86400_000);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === hoje.toDateString()) return `hoje às ${hora}`;
  if (d.toDateString() === amanha.toDateString()) return `amanhã às ${hora}`;
  return `${d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })} às ${hora}`;
}

function atalhos(): { rotulo: string; valor: () => Date }[] {
  const as = (dias: number, h: number) => () => { const d = new Date(); d.setDate(d.getDate() + dias); d.setHours(h, 0, 0, 0); return d; };
  return [
    { rotulo: 'Em 1 hora', valor: () => new Date(Date.now() + 3600_000) },
    { rotulo: 'Hoje 17h', valor: as(0, 17) },
    { rotulo: 'Amanhã 9h', valor: as(1, 9) },
  ];
}

/** Painel de notas da conversa individual: o que ficou combinado, com prazo e alarme. Só quem escreve vê. */
export function PainelNotas({ canalId, comQuem, aoFechar }: { canalId: number; comQuem: string; aoFechar: () => void }) {
  const aviso = useAviso();
  const [notas, setNotas] = useState<NotaChat[] | null>(null);
  const [editando, setEditando] = useState<NotaChat | 'nova' | null>(null);
  const [texto, setTexto] = useState('');
  const [prazo, setPrazo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const primeiroNome = comQuem.split(' ')[0];

  const carregar = useCallback(() => {
    chatApi.notas(canalId).then(setNotas).catch((e) => { aviso(textoErro(e), 'erro'); setNotas([]); });
  }, [canalId, aviso]);
  useEffect(() => { carregar(); }, [carregar]);
  useAoMudarNotas(carregar);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !editando) aoFechar(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [aoFechar, editando]);

  function abrirForm(n: NotaChat | 'nova') {
    setEditando(n);
    setTexto(n === 'nova' ? '' : n.texto);
    setPrazo(n === 'nova' ? '' : paraCampo(n.alarme_em));
    setTimeout(() => campo.current?.focus(), 0);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim() || salvando || !editando) return;
    const alarme = doCampo(prazo);
    if (alarme && new Date(alarme).getTime() < Date.now() - 60_000 && (editando === 'nova' || alarme !== editando.alarme_em)) {
      return aviso('Esse prazo já passou. Escolha uma data e hora no futuro.', 'erro');
    }
    setSalvando(true);
    try {
      await chatApi.salvarNota({ id: editando === 'nova' ? undefined : editando.id, canal_id: canalId, texto, alarme_em: alarme });
      setEditando(null);
      avisarNotasMudaram();
      aviso(alarme ? `Nota salva. O alarme toca ${quandoAlarme(alarme)}.` : 'Nota salva.');
    } catch (err) {
      aviso(textoErro(err), 'erro');
    } finally {
      setSalvando(false);
    }
  }

  async function alternarConcluida(n: NotaChat) {
    try {
      await chatApi.atualizarNota(n.id, { concluida: !n.concluida });
      avisarNotasMudaram();
    } catch (err) {
      aviso(textoErro(err), 'erro');
    }
  }

  async function apagar(n: NotaChat) {
    if (!window.confirm('Apagar esta nota?')) return;
    try {
      await chatApi.apagarNota(n.id);
      avisarNotasMudaram();
    } catch (err) {
      aviso(textoErro(err), 'erro');
    }
  }

  const agora = Date.now();

  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/30 md:hidden" onClick={aoFechar} aria-hidden />
      <aside
        role="dialog"
        aria-label={`Notas da conversa com ${comQuem}`}
        className="fixed inset-x-0 bottom-0 top-12 z-50 flex flex-col rounded-t-2xl bg-white shadow-2xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 md:inset-x-auto md:bottom-4 md:right-4 md:top-4 md:w-[400px] md:rounded-2xl"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <StickyNote className="h-5 w-5 text-amber-500" aria-hidden />
          <div className="mr-auto min-w-0">
            <h2 className="text-[17px] font-bold">Notas com {primeiroNome}</h2>
            <p className="text-[13px] texto-suave">Só você vê. O alarme avisa na hora do prazo.</p>
          </div>
          <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={aoFechar} aria-label="Fechar notas">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {editando ? (
            <form onSubmit={salvar} className="space-y-3 rounded-xl bg-amber-50 p-3 dark:bg-slate-800">
              <label className="block">
                <span className="mb-1 block text-[14px] font-semibold">O que ficou combinado</span>
                <textarea
                  ref={campo}
                  className="campo min-h-[110px] w-full resize-y"
                  maxLength={2000}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder={`Ex.: Enviar a planilha de férias para ${primeiroNome}; revisar a DCTF do cliente X.`}
                  required
                />
              </label>
              <div>
                <label className="block">
                  <span className="mb-1 flex items-center gap-1 text-[14px] font-semibold"><AlarmClock className="h-4 w-4" aria-hidden /> Prazo e alarme</span>
                  <input type="datetime-local" className="campo w-full" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {atalhos().map((a) => (
                    <button key={a.rotulo} type="button" className="rounded-full bg-white px-3 py-1 text-[13px] font-semibold ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:ring-slate-600" onClick={() => setPrazo(paraCampo(a.valor().toISOString()))}>
                      {a.rotulo}
                    </button>
                  ))}
                  {prazo && (
                    <button type="button" className="rounded-full px-3 py-1 text-[13px] font-semibold texto-suave hover:bg-white dark:hover:bg-slate-900" onClick={() => setPrazo('')}>
                      Sem alarme
                    </button>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-fantasma" onClick={() => setEditando(null)}>Cancelar</button>
                <button type="submit" className="btn-primario" disabled={salvando || !texto.trim()}>{salvando ? <Girando /> : 'Salvar nota'}</button>
              </div>
            </form>
          ) : (
            <button className="btn-primario w-full" onClick={() => abrirForm('nova')}>
              <Plus className="h-5 w-5" aria-hidden /> Nova nota
            </button>
          )}

          {!notas ? <Carregando /> : notas.length === 0 && !editando ? (
            <p className="px-2 py-8 text-center text-[15px] texto-suave">
              Anote aqui as demandas que você combinou com {primeiroNome}, com prazo. Quando o prazo chegar, o ELO toca um alarme e mostra o aviso na tela.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {notas.map((n) => {
                const atrasada = !n.concluida && !!n.alarme_em && new Date(n.alarme_em).getTime() <= agora;
                return (
                  <li key={n.id} className={`rounded-xl border px-3 py-2.5 ${n.concluida ? 'border-slate-200 opacity-60 dark:border-slate-700' : atrasada ? 'border-red-300 bg-red-50 dark:border-red-500/50 dark:bg-red-500/10' : 'border-amber-200 bg-amber-50/60 dark:border-slate-600 dark:bg-slate-800'}`}>
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => alternarConcluida(n)}
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${n.concluida ? 'border-green-600 bg-green-600 text-white' : 'border-slate-400 hover:border-green-600'}`}
                        role="checkbox"
                        aria-checked={n.concluida}
                        aria-label={n.concluida ? 'Marcar como pendente' : 'Marcar como concluída'}
                        title={n.concluida ? 'Concluída' : 'Marcar como concluída'}
                      >
                        {n.concluida && <Check className="h-4 w-4" aria-hidden />}
                      </button>
                      <p className={`min-w-0 flex-1 whitespace-pre-wrap break-words text-[15px] ${n.concluida ? 'line-through' : ''}`}>{n.texto}</p>
                      <button className="rounded-lg p-1 texto-suave hover:bg-white dark:hover:bg-slate-700" onClick={() => abrirForm(n)} aria-label="Editar nota" title="Editar">
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                      <button className="rounded-lg p-1 texto-suave hover:bg-white dark:hover:bg-slate-700" onClick={() => apagar(n)} aria-label="Apagar nota" title="Apagar">
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                    {n.alarme_em && (
                      <p className={`mt-1 flex items-center gap-1 pl-8 text-[13px] font-semibold ${atrasada ? 'text-red-700 dark:text-red-400' : 'texto-suave'}`}>
                        <AlarmClock className="h-3.5 w-3.5" aria-hidden />
                        {atrasada ? `Prazo vencido (${quandoAlarme(n.alarme_em)})` : `Alarme ${quandoAlarme(n.alarme_em)}`}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
