import { Check } from 'lucide-react';
import { dataHora, STATUS } from '../lib/formato';
import type { Chamado, Evento, Status } from '../lib/types';

/** Aberto → Em atendimento → Aguardando você → Resolvido */
export function LinhaDoTempo({ chamado, eventos }: { chamado: Chamado; eventos: Evento[] }) {
  const ultimaVez = (s: Status) =>
    [...eventos].reverse().find((e) => (e.tipo === 'status' || e.tipo === 'criado') && e.para === s)?.criado_em ?? null;

  const etapas: { s: Status; detalhe: string | null; feito: boolean; atual: boolean }[] = [];
  const atual = chamado.status;
  const passouAguardando = !!ultimaVez('aguardando');
  const ordem: Status[] = ['aberto', 'em_atendimento', 'aguardando', 'resolvido'];
  const idxAtual = ordem.indexOf(atual);

  for (const s of ordem) {
    const quando = ultimaVez(s);
    const idx = ordem.indexOf(s);
    let feito = idx <= idxAtual && (s !== 'aguardando' || passouAguardando || atual === 'aguardando');
    if (s === 'em_atendimento' && atual !== 'aberto') feito = true;
    let detalhe = quando ? dataHora(quando) : null;
    if (s === 'em_atendimento' && chamado.responsavel_nome && feito) detalhe = `${detalhe ?? ''} · ${chamado.responsavel_nome}`.replace(/^ · /, '');
    if (!feito) {
      detalhe = s === 'aguardando' ? 'Só se precisarmos de algo de você' : s === 'resolvido' ? 'Você poderá avaliar o atendimento' : 'Em breve';
    }
    etapas.push({ s, detalhe, feito, atual: s === atual });
  }

  return (
    <ol className="flex flex-col" aria-label="Andamento do chamado">
      {etapas.map((e, i) => (
        <li key={e.s} className="relative flex gap-3 pb-5 last:pb-0">
          {i < etapas.length - 1 && (
            <span className={`absolute left-[11px] top-6 h-[calc(100%-20px)] w-0.5 ${etapas[i + 1].feito ? 'bg-brand-600 dark:bg-brand-400' : 'bg-slate-200 dark:bg-slate-700'}`} aria-hidden />
          )}
          <span
            className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
              e.feito ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-slate-900' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
            } ${e.atual ? 'ring-4 ring-brand-100 dark:ring-slate-700' : ''}`}
            aria-hidden
          >
            {e.feito && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
          </span>
          <span>
            <span className={`block ${e.feito ? 'font-semibold' : 'texto-suave'}`}>
              {STATUS[e.s].rotulo}
              {e.atual && <span className="sr-only"> (etapa atual)</span>}
            </span>
            {e.detalhe && <span className="block text-sm texto-suave">{e.detalhe}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
