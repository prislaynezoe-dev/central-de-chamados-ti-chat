import { AlarmClock, Check, MessagesSquare, Timer } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi } from '../lib/chat/api-chat';
import { useChatOpcional } from '../lib/chat/contexto';
import { tocarAlarme } from '../lib/chat/som';
import type { NotaChat } from '../lib/chat/tipos';
import { foraDaTela, irPara } from '../lib/aviso-tela';
import { useAviso } from '../lib/aviso';
import { useSessao } from '../lib/sessao';
import { avisarNotasMudaram, quandoAlarme, useAoMudarNotas } from './chat/Notas';
import { textoErro } from './ui';

/** Mostra o banner do sistema (Windows/macOS) do alarme, fixo até a pessoa clicar */
async function bannerDoSistema(n: NotaChat, titulo: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opcoes = { body: n.texto.slice(0, 220), icon: '/icone-512.png', badge: '/favicon.png', tag: `nota-${n.id}`, renotify: true, requireInteraction: true, data: { url: `/chat/${n.canal_id}?nota=${n.id}` } } as NotificationOptions;
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) return await reg.showNotification(titulo, opcoes);
    const aviso = new Notification(titulo, opcoes);
    aviso.onclick = () => { window.focus(); irPara(`/chat/${n.canal_id}?nota=${n.id}`); aviso.close(); };
  } catch { /* tudo bem */ }
}

/** Alarme das notas: na hora do prazo, pop-up na tela + som alto + banner do sistema.
 *  Com o ELO fechado, quem avisa é o servidor (notificação push). */
export function AlarmeNotas() {
  const { usuario } = useSessao();
  const chat = useChatOpcional();
  const aviso = useAviso();
  const [pendentes, setPendentes] = useState<NotaChat[]>([]);
  const [agora, setAgora] = useState(Date.now());
  const pararSom = useRef<(() => void) | null>(null);
  const jaAvisadas = useRef(new Set<number>());

  const carregar = useCallback(() => {
    if (!usuario) return;
    chatApi.notas().then(setPendentes).catch(() => {});
  }, [usuario]);

  useEffect(() => {
    if (!usuario) { setPendentes([]); return; }
    carregar();
    const t = setInterval(carregar, 60_000);
    const relogio = setInterval(() => setAgora(Date.now()), 5_000);
    const aoVoltar = () => { if (document.visibilityState === 'visible') carregar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { clearInterval(t); clearInterval(relogio); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [usuario, carregar]);
  useAoMudarNotas(carregar);

  const vencidas = pendentes.filter((n) => n.alarme_em && new Date(n.alarme_em).getTime() <= agora && !n.concluida && !n.alarme_visto_em);
  const atual = vencidas[0] ?? null;

  const conversa = atual ? chat?.conversas?.find((c) => c.id === atual.canal_id) : null;
  const comQuem = conversa ? chat!.nomeConversa(conversa) : 'conversa';

  // começa o som e o banner quando chega um alarme novo
  useEffect(() => {
    if (!atual) { pararSom.current?.(); pararSom.current = null; return; }
    if (!pararSom.current) pararSom.current = tocarAlarme();
    if (!jaAvisadas.current.has(atual.id)) {
      jaAvisadas.current.add(atual.id);
      if (foraDaTela()) bannerDoSistema(atual, `⏰ Lembrete: conversa com ${comQuem}`);
    }
  }, [atual, comQuem]);
  useEffect(() => () => pararSom.current?.(), []);

  // pisca o título da aba enquanto o alarme está aberto
  useEffect(() => {
    if (!atual) return;
    const original = document.title;
    let alterna = false;
    const t = setInterval(() => { alterna = !alterna; document.title = alterna ? '⏰ LEMBRETE' : original; }, 1000);
    return () => { clearInterval(t); document.title = original; };
  }, [atual]);

  async function resolver(n: NotaChat, dados: Partial<Pick<NotaChat, 'concluida' | 'alarme_em' | 'alarme_visto_em'>>, msg?: string) {
    pararSom.current?.(); pararSom.current = null;
    setPendentes((ps) => ps.filter((x) => x.id !== n.id));
    jaAvisadas.current.delete(n.id);
    try {
      await chatApi.atualizarNota(n.id, dados);
      if (msg) aviso(msg);
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
    avisarNotasMudaram();
  }

  if (!atual) return null;
  const adiar = new Date(Date.now() + 10 * 60_000).toISOString();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4" role="alertdialog" aria-modal="true" aria-labelledby="alarme-titulo" aria-describedby="alarme-texto">
      <div className="w-full max-w-md animate-surgir rounded-3xl bg-white p-6 shadow-2xl ring-4 ring-amber-400 dark:bg-slate-900">
        <div className="mb-3 flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 animate-pulse items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300">
            <AlarmClock className="h-8 w-8" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 id="alarme-titulo" className="text-xl font-extrabold">Lembrete: chegou o prazo</h2>
            <p className="truncate text-[14px] texto-suave">Nota da conversa com {comQuem} · {quandoAlarme(atual.alarme_em!)}</p>
          </div>
        </div>
        <p id="alarme-texto" className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-amber-50 p-4 text-[16px] dark:bg-slate-800">{atual.texto}</p>
        {vencidas.length > 1 && <p className="mt-2 text-[13px] font-semibold texto-suave">Mais {vencidas.length - 1} lembrete(s) depois deste.</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button className="btn-primario col-span-2" onClick={() => resolver(atual, { alarme_visto_em: new Date().toISOString() })} autoFocus>
            OK, vi
          </button>
          <button className="btn-secundario" onClick={() => resolver(atual, { alarme_em: adiar }, 'Alarme adiado por 10 minutos.')}>
            <Timer className="h-4 w-4" aria-hidden /> Adiar 10 min
          </button>
          <button className="btn-secundario" onClick={() => resolver(atual, { concluida: true }, 'Nota concluída.')}>
            <Check className="h-4 w-4" aria-hidden /> Já fiz
          </button>
          <button className="btn-fantasma col-span-2" onClick={() => { resolver(atual, { alarme_visto_em: new Date().toISOString() }); irPara(`/chat/${atual.canal_id}?nota=${atual.id}`); }}>
            <MessagesSquare className="h-4 w-4" aria-hidden /> Abrir a conversa e as notas
          </button>
        </div>
      </div>
    </div>
  );
}
