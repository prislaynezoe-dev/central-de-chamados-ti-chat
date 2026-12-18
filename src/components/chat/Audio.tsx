import { Mic, Pause, Play, SendHorizontal, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi } from '../../lib/chat/api-chat';
import { duracaoDoNome, duracaoTexto, extensaoAudio, LIMITE_AUDIO_SEG, nomeAudio, type MensagemChat } from '../../lib/chat/tipos';

/* =====================================================================
   Gravação de áudio (mensagem de voz) — só nas conversas privadas.
   Usa o microfone do navegador (MediaRecorder). Nada é enviado enquanto
   a pessoa grava: o arquivo só sobe quando ela aperta Enviar.
   ===================================================================== */

/** Formatos em ordem de preferência. O Safari (iPhone/Mac) só grava MP4. */
const FORMATOS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];

export const gravacaoSuportada = () =>
  typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

function escolherFormato() {
  return FORMATOS.find((f) => MediaRecorder.isTypeSupported?.(f)) ?? '';
}

function mensagemErroMicrofone(e: unknown) {
  const nome = (e as { name?: string })?.name;
  if (nome === 'NotAllowedError' || nome === 'SecurityError')
    return 'O microfone está bloqueado. Clique no cadeado ao lado do endereço do site, libere o microfone e tente de novo.';
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError') return 'Nenhum microfone foi encontrado neste computador.';
  if (nome === 'NotReadableError') return 'O microfone está sendo usado por outro programa (Teams, Zoom…). Feche-o e tente de novo.';
  return 'Não foi possível usar o microfone.';
}

export type EstadoGravacao = 'parado' | 'pedindo' | 'gravando';

export function useGravador(aoErro: (msg: string) => void) {
  const [estado, setEstado] = useState<EstadoGravacao>('parado');
  const [segundos, setSegundos] = useState(0);
  const gravador = useRef<MediaRecorder | null>(null);
  const partes = useRef<Blob[]>([]);
  const inicio = useRef(0);
  const relogio = useRef<number | null>(null);
  const aoTerminar = useRef<((f: File | null) => void) | null>(null);
  const cancelado = useRef(false);

  const limpar = useCallback(() => {
    if (relogio.current) window.clearInterval(relogio.current);
    relogio.current = null;
    gravador.current?.stream.getTracks().forEach((t) => t.stop());
    gravador.current = null;
    setEstado('parado');
    setSegundos(0);
  }, []);

  /** Para a gravação. Resolve com o arquivo pronto (ou null se cancelou / curto demais). */
  const parar = useCallback((cancelar = false) => new Promise<File | null>((resolve) => {
    const g = gravador.current;
    if (!g || g.state === 'inactive') { limpar(); resolve(null); return; }
    cancelado.current = cancelar;
    aoTerminar.current = resolve;
    g.stop();
  }), [limpar]);

  const iniciar = useCallback(async () => {
    if (estado !== 'parado') return;
    if (!gravacaoSuportada()) return aoErro('Este navegador não grava áudio. Use o Chrome, o Edge ou o Safari atualizado.');
    setEstado('pedindo');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      setEstado('parado');
      return aoErro(mensagemErroMicrofone(e));
    }
    const formato = escolherFormato();
    let g: MediaRecorder;
    try {
      g = new MediaRecorder(stream, formato ? { mimeType: formato, audioBitsPerSecond: 32_000 } : undefined);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setEstado('parado');
      return aoErro('Este navegador não grava áudio. Use o Chrome, o Edge ou o Safari atualizado.');
    }
    partes.current = [];
    cancelado.current = false;
    g.ondataavailable = (ev) => { if (ev.data.size) partes.current.push(ev.data); };
    g.onstop = () => {
      const seg = (Date.now() - inicio.current) / 1000;
      const tipo = (g.mimeType || formato || 'audio/webm').split(';')[0];
      const blob = new Blob(partes.current, { type: tipo });
      const resolver = aoTerminar.current;
      aoTerminar.current = null;
      limpar();
      if (cancelado.current) { resolver?.(null); return; }
      if (seg < 1 || blob.size < 500) { aoErro('Áudio curto demais. Segure um pouco mais antes de enviar.'); resolver?.(null); return; }
      const s = Math.min(Math.round(seg), LIMITE_AUDIO_SEG);
      resolver?.(new File([blob], `${nomeAudio(s)}.${extensaoAudio(tipo)}`, { type: tipo }));
    };
    gravador.current = g;
    inicio.current = Date.now();
    g.start(500);
    setEstado('gravando');
    setSegundos(0);
    relogio.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - inicio.current) / 1000);
      setSegundos(s);
    }, 250);
  }, [estado, aoErro, limpar]);

  // solta o microfone se a pessoa sair da conversa no meio da gravação
  useEffect(() => () => {
    cancelado.current = true;
    if (gravador.current && gravador.current.state !== 'inactive') gravador.current.stop();
    if (relogio.current) window.clearInterval(relogio.current);
    gravador.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  return { estado, segundos, iniciar, parar };
}

/** Barra que aparece no lugar do campo de texto enquanto grava */
export function BarraGravando({ segundos, enviando, aoCancelar, aoEnviar }: {
  segundos: number;
  enviando: boolean;
  aoCancelar: () => void;
  aoEnviar: () => void;
}) {
  const restante = LIMITE_AUDIO_SEG - segundos;
  return (
    <div className="flex min-h-[48px] flex-1 items-center gap-3 rounded-2xl bg-red-50 px-3 dark:bg-red-500/10" role="status" aria-live="polite">
      <button type="button" onClick={aoCancelar} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-500/20" aria-label="Cancelar gravação" title="Cancelar (Esc)">
        <Trash2 className="h-5 w-5" aria-hidden />
      </button>
      <span className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-red-600" aria-hidden />
      <span className="font-semibold tabular-nums text-red-800 dark:text-red-200">{duracaoTexto(segundos)}</span>
      <span className="min-w-0 flex-1 truncate text-[14px] texto-suave">
        {restante <= 30 ? `Faltam ${restante} s (máximo de 5 minutos)` : 'Gravando… fale normalmente'}
      </span>
      <button type="button" onClick={aoEnviar} disabled={enviando} className="btn-primario h-10 shrink-0 gap-1.5 rounded-xl px-3" aria-label="Parar e enviar o áudio">
        <SendHorizontal className="h-5 w-5" aria-hidden />
        <span className="hidden sm:inline">Enviar</span>
      </button>
    </div>
  );
}

/** Botão do microfone (no lugar do Enviar quando o campo está vazio) */
export function BotaoMicrofone({ pedindo, aoClicar }: { pedindo: boolean; aoClicar: () => void }) {
  return (
    <button type="button" onClick={aoClicar} disabled={pedindo} className="btn-primario h-12 w-12 shrink-0 rounded-xl p-0" aria-label="Gravar mensagem de voz" title="Gravar áudio (até 5 minutos)">
      <Mic className={`h-5 w-5 ${pedindo ? 'animate-pulse' : ''}`} aria-hidden />
    </button>
  );
}

/* =====================================================================
   Player do áudio dentro do balão
   ===================================================================== */

const EVENTO_TOCAR = 'elo-audio-tocando';
const VELOCIDADES = [1, 1.5, 2];

export function PlayerAudio({ m, minha }: { m: MensagemChat; minha: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [tocando, setTocando] = useState(false);
  const [atual, setAtual] = useState(0);
  const [duracao, setDuracao] = useState<number>(duracaoDoNome(m.anexo_nome) ?? 0);
  const [velocidade, setVelocidade] = useState(1);
  const [erro, setErro] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (m.anexo_path) chatApi.urlAnexo(m.anexo_path).then(setUrl).catch(() => setUrl(null));
  }, [m.anexo_path]);

  // só um áudio toca por vez
  useEffect(() => {
    const outro = (e: Event) => { if ((e as CustomEvent).detail !== m.id) audio.current?.pause(); };
    window.addEventListener(EVENTO_TOCAR, outro);
    return () => window.removeEventListener(EVENTO_TOCAR, outro);
  }, [m.id]);

  async function alternar() {
    const a = audio.current;
    if (!a || !url) return;
    if (!a.paused) { a.pause(); return; }
    window.dispatchEvent(new CustomEvent(EVENTO_TOCAR, { detail: m.id }));
    try { await a.play(); } catch { setErro(true); }
  }

  function trocarVelocidade() {
    const v = VELOCIDADES[(VELOCIDADES.indexOf(velocidade) + 1) % VELOCIDADES.length];
    setVelocidade(v);
    if (audio.current) audio.current.playbackRate = v;
  }

  const total = duracao || 1;
  const cor = minha ? 'accent-white' : 'accent-brand-600 dark:accent-brand-300';
  return (
    <div className={`mb-1 flex w-64 max-w-full items-center gap-2 rounded-xl px-2 py-1.5 ${minha ? 'bg-white/15' : 'bg-slate-100 dark:bg-slate-700'}`}>
      {url && (
        <audio
          ref={audio}
          src={url}
          preload="metadata"
          onPlay={() => setTocando(true)}
          onPause={() => setTocando(false)}
          onEnded={() => { setTocando(false); setAtual(0); }}
          onTimeUpdate={(e) => setAtual(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDuracao(d); e.currentTarget.playbackRate = velocidade; }}
          onError={() => setErro(true)}
        />
      )}
      <button
        type="button"
        onClick={alternar}
        disabled={!url}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${minha ? 'bg-white text-brand-700' : 'bg-brand-600 text-white dark:bg-brand-400 dark:text-slate-900'} disabled:opacity-60`}
        aria-label={tocando ? 'Pausar áudio' : 'Ouvir áudio'}
      >
        {tocando ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="ml-0.5 h-5 w-5" aria-hidden />}
      </button>
      <div className="min-w-0 flex-1">
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={Math.min(atual, total)}
          onChange={(e) => { const v = Number(e.target.value); if (audio.current) audio.current.currentTime = v; setAtual(v); }}
          className={`h-1.5 w-full cursor-pointer ${cor}`}
          aria-label="Posição do áudio"
          disabled={!url}
        />
        <span className={`flex justify-between text-[12px] tabular-nums ${minha ? 'text-white/85' : 'texto-suave'}`}>
          <span>{erro ? 'Não foi possível tocar' : duracaoTexto(tocando || atual > 0 ? atual : duracao)}</span>
          {erro && url && <a href={url} target="_blank" rel="noopener noreferrer" className="underline">Baixar</a>}
        </span>
      </div>
      <button
        type="button"
        onClick={trocarVelocidade}
        className={`h-7 shrink-0 rounded-full px-2 text-[12px] font-bold ${minha ? 'bg-white/20 hover:bg-white/30' : 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-600 dark:hover:bg-slate-500'}`}
        aria-label={`Velocidade ${velocidade}x. Clique para mudar`}
        title="Velocidade"
      >
        {String(velocidade).replace('.', ',')}x
      </button>
    </div>
  );
}
