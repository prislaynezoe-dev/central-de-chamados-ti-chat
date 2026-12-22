import { ChevronLeft, ChevronRight, Download, Maximize, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { api } from '../lib/api';
import { useAviso } from '../lib/aviso';
import { ehPdf, ehVideo, salvarNoComputador } from '../lib/materiais';
import type { Material } from '../lib/types';
import { Carregando, Girando, MensagemErro, textoErro } from './ui';

/* Mostra um material em tela cheia, como uma apresentação.
   - PDF: uma página por vez, desenhada num canvas (não usa o leitor do navegador, que tem botão de baixar e imprimir).
   - Vídeo: player sem a opção de baixar.
   - Só a T.I. vê o botão Baixar. Para os outros, clique direito, Ctrl+S e Ctrl+P ficam desligados aqui.
     Isso evita a cópia no dia a dia, mas nenhum site impede print da tela ou gravação. */

export function Apresentacao({ material: m, podeBaixar, aoFechar }: { material: Material; podeBaixar: boolean; aoFechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const aviso = useAviso();
  const [baixando, setBaixando] = useState(false);

  // o foco vem para a apresentação e volta para onde estava ao fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.focus();
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = rolagem; antes?.focus(); };
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) aoFechar();
      if (!podeBaixar && (e.ctrlKey || e.metaKey) && ['s', 'p'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        aviso('Este material é só para ver aqui no ELO.', 'erro');
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [aoFechar, podeBaixar, aviso]);

  function telaCheia() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else caixa.current?.requestFullscreen?.().catch(() => {});
  }

  async function baixar() {
    setBaixando(true);
    try {
      salvarNoComputador(await api.arquivoMaterial(m), m.arquivo_nome);
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setBaixando(false);
    }
  }

  const botao = 'flex h-10 items-center justify-center gap-2 rounded-xl px-2.5 text-[15px] font-semibold text-white/85 hover:bg-white/15 hover:text-white';
  return createPortal(
    <div ref={caixa} data-tremer tabIndex={-1} role="dialog" aria-modal="true" aria-label={m.titulo}
      className="fixed inset-0 z-40 flex flex-col bg-[#06183d] text-white outline-none print:hidden"
      onContextMenu={podeBaixar ? undefined : (e) => e.preventDefault()}>
      <header className="flex items-center gap-1 bg-marinho px-3 py-2 md:px-5">
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{m.titulo}</h2>
        {podeBaixar && (
          <button type="button" className={botao} onClick={baixar} disabled={baixando} title="Baixar o arquivo (só a T.I. vê este botão)">
            {baixando ? <Girando /> : <Download className="h-5 w-5" aria-hidden />} <span className="hidden sm:inline">Baixar</span>
          </button>
        )}
        <button type="button" className={`${botao} hidden sm:flex`} onClick={telaCheia} aria-label="Tela cheia" title="Tela cheia"><Maximize className="h-5 w-5" aria-hidden /></button>
        <button type="button" className={botao} onClick={aoFechar} aria-label="Fechar" title="Fechar (Esc)"><X className="h-6 w-6" aria-hidden /></button>
      </header>
      {ehPdf(m) ? <Slides m={m} /> : ehVideo(m) ? <Video m={m} /> : <Imagem m={m} />}
    </div>,
    document.body,
  );
}

function Slides({ m }: { m: Material }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pagina, setPagina] = useState(1);
  const [erro, setErro] = useState('');
  const [area, setArea] = useState({ l: 0, a: 0 });
  const palco = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const toque = useRef<number | null>(null);
  const total = doc?.numPages ?? 0;

  useEffect(() => {
    let vivo = true;
    let aberto: PDFDocumentProxy | null = null;
    (async () => {
      try {
        // o leitor de PDF só é carregado quando alguém abre um material
        const [pdfjs, { default: worker }, arquivo] = await Promise.all([
          import('pdfjs-dist/legacy/build/pdf.mjs'),
          import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
          api.arquivoMaterial(m),
        ]);
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        aberto = await pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), isEvalSupported: false }).promise;
        if (vivo) setDoc(aberto); else aberto.destroy();
      } catch (e) {
        if (!vivo) return;
        const nome = (e as { name?: string })?.name;
        setErro(nome === 'PasswordException' ? 'Este PDF tem senha. Peça à T.I. para enviar uma versão sem senha.'
          : nome === 'InvalidPDFException' ? 'Este PDF está com defeito. Avise a T.I. para enviar de novo.' : textoErro(e));
      }
    })();
    return () => { vivo = false; aberto?.destroy(); };
  }, [m]);

  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const o = new ResizeObserver(() => setArea({ l: el.clientWidth, a: el.clientHeight }));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (!doc || !area.l) return;
    let tarefa: RenderTask | null = null;
    let vivo = true;
    (async () => {
      try {
        const p = await doc.getPage(pagina);
        if (!vivo) return;
        const base = p.getViewport({ scale: 1 });
        // paisagem: cabe inteira na tela; página em pé (A4): usa a largura e rola para baixo
        const emPe = base.height > base.width;
        const larguraMax = Math.min(area.l - 24, emPe ? 960 : Infinity);
        const escala = emPe ? larguraMax / base.width : Math.min(larguraMax / base.width, (area.a - 24) / base.height);
        const nitidez = Math.min(window.devicePixelRatio || 1, 2);
        const v = p.getViewport({ scale: Math.max(escala, 0.1) * nitidez });
        // desenha fora da tela e troca de uma vez, para não piscar
        const fora = document.createElement('canvas');
        fora.width = Math.floor(v.width);
        fora.height = Math.floor(v.height);
        tarefa = p.render({ canvasContext: fora.getContext('2d')!, viewport: v });
        await tarefa.promise;
        const c = tela.current;
        if (!vivo || !c) return;
        c.width = fora.width;
        c.height = fora.height;
        c.style.width = `${fora.width / nitidez}px`;
        c.style.height = `${fora.height / nitidez}px`;
        c.getContext('2d')!.drawImage(fora, 0, 0);
      } catch (e) {
        if (vivo && (e as { name?: string })?.name !== 'RenderingCancelledException') setErro('Não conseguimos mostrar esta página.');
      }
    })();
    return () => { vivo = false; tarefa?.cancel(); };
  }, [doc, pagina, area]);

  const ir = useCallback((n: number) => {
    setPagina((p) => Math.min(Math.max(1, p + n), total || 1));
    palco.current?.scrollTo({ top: 0 });
  }, [total]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); ir(1); }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); ir(-1); }
      if (e.key === 'Home') ir(-Infinity);
      if (e.key === 'End') ir(Infinity);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [ir]);

  const seta = 'flex h-11 items-center gap-1 rounded-xl px-3 font-semibold hover:bg-white/15 disabled:opacity-35';
  return (
    <>
      <div ref={palco} className="flex min-h-0 flex-1 overflow-auto p-3"
        onTouchStart={(e) => { toque.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          const d = e.changedTouches[0].clientX - (toque.current ?? 0);
          if (Math.abs(d) > 60) ir(d < 0 ? 1 : -1);
        }}>
        {erro ? <div className="m-auto max-w-md"><MensagemErro erro={erro} /></div>
          : !doc ? <div className="m-auto [&_*]:!text-white"><Carregando texto="Abrindo a apresentação…" /></div>
            : <canvas ref={tela} className="m-auto block shrink-0 rounded-lg bg-white shadow-2xl" role="img" aria-label={`${m.titulo}, página ${pagina} de ${total}`} />}
      </div>
      {doc && (
        <footer className="bg-marinho">
          <div className="h-1 bg-white/15"><div className="h-full bg-ciano-400 transition-all" style={{ width: `${(pagina / total) * 100}%` }} /></div>
          <div className="flex items-center justify-center gap-3 px-3 py-2">
            <button type="button" className={seta} onClick={() => ir(-1)} disabled={pagina <= 1}><ChevronLeft className="h-5 w-5" aria-hidden /> Anterior</button>
            <span className="min-w-[5rem] text-center tabular-nums" aria-live="polite">{pagina} de {total}</span>
            <button type="button" className={seta} onClick={() => ir(1)} disabled={pagina >= total}>Próxima <ChevronRight className="h-5 w-5" aria-hidden /></button>
          </div>
        </footer>
      )}
    </>
  );
}

function Video({ m }: { m: Material }) {
  const [url, setUrl] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => {
    let vivo = true;
    api.urlVideo(m).then((u) => { if (vivo) setUrl(u); }).catch((e) => { if (vivo) setErro(textoErro(e)); });
    return () => { vivo = false; };
  }, [m]);
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-3">
      {erro ? <div className="max-w-md"><MensagemErro erro={erro} /></div> : !url ? <div className="[&_*]:!text-white"><Carregando texto="Abrindo o vídeo…" /></div> : (
        <video src={url} controls autoPlay playsInline controlsList="nodownload noremoteplayback" disablePictureInPicture disableRemotePlayback
          className="max-h-full max-w-full rounded-lg bg-black" onError={() => setErro('Este vídeo não toca neste navegador. Avise a T.I. para enviar em MP4.')} />
      )}
    </div>
  );
}

function Imagem({ m }: { m: Material }) {
  const [url, setUrl] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => {
    let vivo = true;
    let feita = '';
    api.arquivoMaterial(m).then((b) => { if (vivo) setUrl((feita = URL.createObjectURL(b))); }).catch((e) => { if (vivo) setErro(textoErro(e)); });
    return () => { vivo = false; if (feita) URL.revokeObjectURL(feita); };
  }, [m]);
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-3">
      {erro ? <div className="max-w-md"><MensagemErro erro={erro} /></div> : !url ? <div className="[&_*]:!text-white"><Carregando texto="Abrindo a imagem…" /></div>
        : <img src={url} alt={m.titulo} draggable={false} className="max-h-full max-w-full select-none rounded-lg bg-white object-contain" />}
    </div>
  );
}
