import {
  AlertCircle, CircleHelp, KeyRound, LayoutGrid, Loader2, Mail, Monitor, Phone, Printer, Wifi, type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { ROTULO_STATUS_TI, STATUS } from '../lib/formato';
import type { Status } from '../lib/types';

const ICONES: Record<string, LucideIcon> = {
  monitor: Monitor, wifi: Wifi, printer: Printer, mail: Mail, 'layout-grid': LayoutGrid,
  'key-round': KeyRound, phone: Phone, 'circle-help': CircleHelp,
};

export function IconeCategoria({ nome, className = 'h-5 w-5' }: { nome: string; className?: string }) {
  const I = ICONES[nome] ?? CircleHelp;
  return <I className={className} aria-hidden />;
}

export function SeloStatus({ status, visaoTI = false, atrasado = false }: { status: Status; visaoTI?: boolean; atrasado?: boolean }) {
  if (atrasado) {
    return (
      <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-red-100 px-3 py-1 text-[13px] font-semibold text-red-800 dark:bg-red-900/50 dark:text-red-100">
        <span className="h-2 w-2 rounded-full bg-red-600" aria-hidden />
        Atrasado
      </span>
    );
  }
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold ${s.classe}`}>
      <span className={`h-2 w-2 rounded-full ${s.ponto}`} aria-hidden />
      {visaoTI ? ROTULO_STATUS_TI[status] : s.rotulo}
    </span>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 texto-suave" role="status">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      {texto}
    </div>
  );
}

export function EstadoVazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="cartao flex flex-col items-center gap-2 px-6 py-12 text-center animate-surgir">
      <p className="text-xl font-semibold">{titulo}</p>
      {texto && <p className="max-w-sm texto-suave texto-corrido-centro">{texto}</p>}
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  );
}

export function MensagemErro({ erro, aoTentarDeNovo }: { erro: string; aoTentarDeNovo?: () => void }) {
  return (
    <div className="aviso-erro flex items-start gap-3" role="alert">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="flex-1">
        <p>{erro}</p>
        {aoTentarDeNovo && (
          <button className="mt-1 font-semibold underline underline-offset-2" onClick={aoTentarDeNovo}>
            Tentar de novo
          </button>
        )}
      </div>
    </div>
  );
}

export function Girando() {
  return <Loader2 className="h-5 w-5 animate-spin" aria-hidden />;
}

/** Converte qualquer erro em texto gentil */
export function textoErro(e: unknown) {
  return e instanceof Error && e.message ? e.message : 'Algo deu errado. Tente de novo em instantes.';
}
