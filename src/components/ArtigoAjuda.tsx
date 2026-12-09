import { Lightbulb } from 'lucide-react';
import { useState } from 'react';
import type { Artigo } from '../lib/types';

export function ArtigoAjuda({ artigo, aoResolver }: { artigo: Artigo; aoResolver?: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="animate-surgir rounded-2xl border border-cyan-200 bg-brand-50 p-4 dark:border-cyan-900 dark:bg-slate-800">
      <p className="flex items-center gap-2 font-semibold text-brand-700 dark:text-brand-300">
        <Lightbulb className="h-5 w-5" aria-hidden /> {artigo.titulo}
      </p>
      <p className="mt-1 text-[15px]">{artigo.resumo}</p>
      {!aberto ? (
        <button type="button" className="link mt-2 text-[15px]" onClick={() => setAberto(true)} aria-expanded={false}>
          Ver passo a passo
        </button>
      ) : (
        <>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px]">
            {artigo.conteudo.split('\n').filter(Boolean).map((passo, i) => <li key={i}>{passo}</li>)}
          </ol>
          {aoResolver && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-secundario py-2 text-[15px]" onClick={aoResolver}>Resolveu! Não preciso mais</button>
              <button type="button" className="btn-fantasma py-2 text-[15px]" onClick={() => setAberto(false)}>Não resolveu, continuar</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
