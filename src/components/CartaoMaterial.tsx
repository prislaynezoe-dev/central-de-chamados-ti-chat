import { EyeOff, Image, Play, Presentation, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { dataCurta } from '../lib/formato';
import { ehPdf, ehVideo, rotuloMaterial } from '../lib/materiais';
import type { Material } from '../lib/types';

/** Cartão de um manual, apresentação ou vídeo. Clicar abre em tela cheia. */
export function CartaoMaterial({ m, aoAbrir, visaoTI = false, acoes }: { m: Material; aoAbrir: () => void; visaoTI?: boolean; acoes?: ReactNode }) {
  const I = ehVideo(m) ? Play : ehPdf(m) ? Presentation : Image;
  return (
    <li className={`cartao flex animate-surgir flex-col overflow-hidden ${visaoTI && !m.publicado ? 'opacity-75' : ''}`}>
      <button type="button" onClick={aoAbrir} className="group flex flex-1 flex-col text-left" aria-label={`Abrir ${m.titulo}`}>
        <span className="flex h-28 w-full items-center justify-center bg-marinho text-ciano-400">
          <I className="h-11 w-11 transition group-hover:scale-110" aria-hidden />
        </span>
        <span className="flex flex-1 flex-col gap-1 p-4">
          <span className="text-[17px] font-semibold leading-snug group-hover:text-brand-700 dark:group-hover:text-brand-300">{m.titulo}</span>
          {m.descricao && <span className="line-clamp-3 text-[15px] texto-suave">{m.descricao}</span>}
          <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2 text-[13px] texto-suave">
            <span>{rotuloMaterial(m)} · {dataCurta(m.atualizado_em)}</span>
            {m.publico === 'gestores' && <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden /> Diretoria e gestores</span>}
            {visaoTI && !m.publicado && <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-200"><EyeOff className="h-3.5 w-3.5" aria-hidden /> Rascunho</span>}
          </span>
        </span>
      </button>
      {acoes && <div className="flex flex-wrap gap-1 border-t border-linha px-2 py-1.5 dark:border-slate-700">{acoes}</div>}
    </li>
  );
}
