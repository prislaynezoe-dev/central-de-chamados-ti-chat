import { FileSpreadsheet, FileText, Hash, Megaphone, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { chatApi } from '../../lib/chat/api-chat';
import { ehPlanilha, rotuloTipo } from '../../lib/anexos';
import { ehAudio, type ConversaChat, type MensagemChat } from '../../lib/chat/tipos';
import { useChatOpcional } from '../../lib/chat/contexto';
import { DesenhoAvatar, existeAvatar } from '../Avatares';
import { PlayerAudio } from './Audio';

const CORES = [
  'bg-cyan-100 text-cyan-900', 'bg-amber-100 text-amber-900', 'bg-violet-100 text-violet-900', 'bg-emerald-100 text-emerald-900',
  'bg-rose-100 text-rose-900', 'bg-sky-100 text-sky-900', 'bg-lime-100 text-lime-900', 'bg-orange-100 text-orange-900',
];

export function iniciais(nome: string) {
  const p = nome.replace(/\(.*\)/, '').trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

const TAMANHOS = { sm: 'h-8 w-8 text-[12px]', md: 'h-11 w-11 text-[15px]', lg: 'h-28 w-28 text-[34px]' };

/** Foto, avatar ou iniciais. Sem "foto", usa a que está na lista de colegas. */
export function Avatar({ id, nome, online, tamanho = 'md', foto }: { id: string; nome: string; online?: boolean; tamanho?: keyof typeof TAMANHOS; foto?: string | null }) {
  const daLista = useChatOpcional()?.pessoas.get(id)?.foto ?? null;
  const f = foto === undefined ? daLista : foto;
  const [quebrada, setQuebrada] = useState<string | null>(null); // foto apagada ou endereço vencido: volta para as iniciais
  const h = [...id].reduce((t, c) => t + c.charCodeAt(0), 0);
  const dim = TAMANHOS[tamanho];
  const desenho = f?.startsWith('avatar:') ? f.slice(7) : null;
  return (
    <span className="relative inline-flex shrink-0">
      {desenho && existeAvatar(desenho) ? (
        <DesenhoAvatar id={desenho} className={`rounded-full ${dim}`} />
      ) : f && !desenho && f !== quebrada ? (
        <img src={f} alt="" className={`rounded-full bg-slate-200 object-cover dark:bg-slate-700 ${dim}`} onError={() => setQuebrada(f)} draggable={false} />
      ) : (
        <span className={`flex items-center justify-center rounded-full font-semibold ${dim} ${CORES[h % CORES.length]}`} aria-hidden>
          {iniciais(nome)}
        </span>
      )}
      {online !== undefined && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${online ? 'bg-green-500' : 'bg-slate-300 dark:bg-slate-600'}`}
          title={online ? 'Online agora' : 'Offline'}
        />
      )}
    </span>
  );
}

export function IconeCanal({ c }: { c: ConversaChat }) {
  const I = c.somente_leitura ? Megaphone : c.tipo === 'grupo' ? Users : Hash;
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300" aria-hidden>
      <I className="h-5 w-5" />
    </span>
  );
}

/** Texto com links clicáveis. O React já escapa todo o conteúdo (sem HTML = sem XSS);
 *  só viram link endereços que começam com http:// ou https:// */
export function TextoComLinks({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/[^\s<>"']+)/g);
  return (
    <>
      {partes.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline underline-offset-2">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function tamanhoArquivo(b: number | null) {
  if (!b) return '';
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function Anexo({ m, minha }: { m: MensagemChat; minha: boolean }) {
  if (m.anexo_path && ehAudio(m.anexo_tipo)) return <PlayerAudio m={m} minha={minha} />;
  return <AnexoArquivo m={m} minha={minha} />;
}

function AnexoArquivo({ m, minha }: { m: MensagemChat; minha: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (m.anexo_path) chatApi.urlAnexo(m.anexo_path).then(setUrl).catch(() => setUrl(null));
  }, [m.anexo_path]);
  if (!m.anexo_path) return null;
  if (m.anexo_tipo?.startsWith('image/')) {
    return (
      <a href={url ?? undefined} target="_blank" rel="noopener noreferrer" className="mb-1 block overflow-hidden rounded-xl">
        {url ? (
          <img src={url} alt={m.anexo_nome ?? 'Imagem enviada'} className="max-h-64 w-auto max-w-full object-contain" loading="lazy" />
        ) : (
          <span className="block h-40 w-56 animate-pulse bg-slate-200 dark:bg-slate-700" />
        )}
      </a>
    );
  }
  return (
    <a
      href={url ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      className={`mb-1 flex items-center gap-3 rounded-xl px-3 py-2 ${minha ? 'bg-white/15' : 'bg-slate-100 dark:bg-slate-700'}`}
    >
      {ehPlanilha(m.anexo_tipo) ? <FileSpreadsheet className="h-6 w-6 shrink-0" aria-hidden /> : <FileText className="h-6 w-6 shrink-0" aria-hidden />}
      <span className="min-w-0">
        <span className="block truncate font-semibold">{m.anexo_nome}</span>
        <span className="block text-[13px] opacity-80">{rotuloTipo(m.anexo_tipo)} · {tamanhoArquivo(m.anexo_tamanho)}</span>
      </span>
    </a>
  );
}

export function horaCurta(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function rotuloDia(iso: string) {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86400_000);
  if (d.toDateString() === hoje.toDateString()) return 'Hoje';
  if (d.toDateString() === ontem.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
}

export function quandoNaLista(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const hoje = new Date();
  if (d.toDateString() === hoje.toDateString()) return horaCurta(iso);
  if (d.toDateString() === new Date(Date.now() - 86400_000).toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

/** Resumo de uma mensagem para citação (resposta) */
export function resumoMensagem(m: MensagemChat | null | undefined) {
  if (!m) return 'Mensagem não encontrada';
  if (m.removida) return 'Mensagem apagada';
  if (m.texto) return m.texto.length > 160 ? `${m.texto.slice(0, 159)}…` : m.texto;
  return `${ehAudio(m.anexo_tipo) ? '🎤' : '📎'} ${m.anexo_nome ?? 'Anexo'}`;
}

/** Citação da mensagem respondida, dentro do balão */
export function Citacao({ id, original, minha, nomeAutor, aoClicar }: {
  id: number;
  original?: MensagemChat;
  minha: boolean;
  nomeAutor: (autorId: string | null) => string;
  aoClicar: (id: number) => void;
}) {
  const [buscada, setBuscada] = useState<MensagemChat | null | undefined>(undefined);
  useEffect(() => {
    if (!original && buscada === undefined) chatApi.mensagem(id).then(setBuscada).catch(() => setBuscada(null));
  }, [id, original, buscada]);
  const m = original ?? buscada;
  return (
    <button
      type="button"
      onClick={() => aoClicar(id)}
      className={`mb-1 block w-full rounded-lg border-l-4 px-2.5 py-1.5 text-left text-[14px] ${
        minha ? 'border-white/70 bg-white/15 hover:bg-white/25' : 'border-brand-600 bg-slate-100 hover:bg-slate-200 dark:border-brand-300 dark:bg-slate-700 dark:hover:bg-slate-600'
      }`}
      title="Ir para a mensagem respondida"
    >
      <span className={`block text-[13px] font-semibold ${minha ? 'text-white' : 'text-brand-700 dark:text-brand-300'}`}>{m === undefined ? '…' : m ? nomeAutor(m.autor_id) : ''}</span>
      <span className={`line-clamp-2 block whitespace-pre-wrap break-words ${minha ? 'text-white/90' : 'texto-suave'} ${m?.removida ? 'italic' : ''}`}>{m === undefined ? 'Carregando…' : resumoMensagem(m)}</span>
    </button>
  );
}
