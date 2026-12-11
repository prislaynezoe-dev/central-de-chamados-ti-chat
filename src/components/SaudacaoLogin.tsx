import { useEffect, useRef, useState, type ReactNode } from 'react';
import { obterSaudacao, SAUDACAO_NEUTRA, type Saudacao } from '../lib/saudacao';

/** Destaca a palavra "Entre" (ou "entre", no "Sextou! Mas entre…") com o azul da marca */
function comDestaque(texto: string): ReactNode {
  const partes = texto.split(/(\b[Ee]ntre\b)/);
  return partes.map((p, i) =>
    /^entre$/i.test(p) ? <span key={i} className="text-brand-600 dark:text-brand-300">{p}</span> : <span key={i}>{p}</span>,
  );
}

/**
 * Saudação do topo do login: muda conforme o horário e o dia da semana (horário de Brasília).
 * - Primeiro mostra um texto neutro e só depois de montar calcula o dinâmico (sem erro de hidratação).
 * - Confere a cada minuto, para trocar sozinha se a tela ficar aberta.
 * - Troca com um fade de ~300 ms; sem animação para quem prefere menos movimento.
 */
export function SaudacaoLogin({ subtituloDinamico = false, agora }: { subtituloDinamico?: boolean; agora?: () => Date }) {
  const [texto, setTexto] = useState<Saudacao>(SAUDACAO_NEUTRA);
  const [visivel, setVisivel] = useState(true);
  const atual = useRef<Saudacao>(SAUDACAO_NEUTRA);

  useEffect(() => {
    const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let troca: number | undefined;

    function atualizar() {
      const nova = obterSaudacao(agora ? agora() : new Date(), subtituloDinamico);
      if (nova.titulo === atual.current.titulo && nova.subtitulo === atual.current.subtitulo) return;
      atual.current = nova;
      if (reduzir) { setTexto(nova); return; }
      setVisivel(false); // some (150 ms) → troca o texto → aparece (150 ms)
      window.clearTimeout(troca);
      troca = window.setTimeout(() => { setTexto(nova); setVisivel(true); }, 150);
    }

    atualizar();
    const relogio = window.setInterval(atualizar, 60_000);
    return () => { window.clearInterval(relogio); window.clearTimeout(troca); };
  }, [subtituloDinamico, agora]);

  return (
    <div className={`text-center transition-opacity duration-150 ease-out motion-reduce:transition-none md:text-left ${visivel ? 'opacity-100' : 'opacity-0'}`} aria-live="polite">
      <h1 className="text-[24px] font-bold uppercase leading-tight tracking-[0.01em] text-tinta dark:text-white sm:text-[28px]">
        {comDestaque(texto.titulo)}
      </h1>
      <p className="subtitulo-saudacao mt-2 text-[16px] lowercase text-slate-600 dark:text-slate-300 sm:text-[17px]">{texto.subtitulo}</p>
    </div>
  );
}
