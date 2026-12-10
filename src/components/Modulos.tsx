import { Headphones, KeyRound, LifeBuoy, LogOut, MessagesSquare, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useChatOpcional } from '../lib/chat/contexto';
import { useSessao } from '../lib/sessao';
import { alternarTema, temaEscuro } from '../lib/tema';

function Contador({ n, className = '' }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={`absolute flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white ring-2 ring-white dark:ring-slate-900 ${className}`}>
      {n > 99 ? '99+' : n}
      <span className="sr-only"> mensagens não lidas</span>
    </span>
  );
}

/** Troca entre os dois módulos: barra lateral no computador, abas embaixo no celular */
export function Modulos() {
  const { ehTI } = useSessao();
  const chat = useChatOpcional();
  const local = useLocation();
  const navegar = useNavigate();
  const [escuro, setEscuro] = useState(temaEscuro());
  const noChat = local.pathname.startsWith('/chat');
  const n = chat?.totalNaoLidas ?? 0;
  const destinoTI = ehTI ? '/ti' : '/';

  const itens = [
    { para: destinoTI, rotulo: 'Ajuda T.I.', Icone: LifeBuoy, ativo: !noChat, n: 0 },
    { para: '/chat', rotulo: 'Comunicação', Icone: MessagesSquare, ativo: noChat, n },
  ];

  return (
    <>
      {/* Computador: barra lateral */}
      <nav aria-label="Módulos" className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col items-center gap-2 border-r border-slate-200 bg-white py-4 dark:border-slate-700 dark:bg-slate-900 md:flex">
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-600 text-white dark:bg-brand-400 dark:text-slate-900" aria-hidden>
          <Headphones className="h-6 w-6" />
        </span>
        {itens.map(({ para, rotulo, Icone, ativo, n }) => (
          <NavLink
            key={rotulo}
            to={para}
            aria-current={ativo ? 'page' : undefined}
            className={`relative flex w-[78px] flex-col items-center gap-1 rounded-2xl py-2.5 text-[12px] font-semibold transition ${
              ativo ? 'bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300' : 'text-gray-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Icone className="h-6 w-6" aria-hidden />
            {rotulo}
            <Contador n={n} className="right-1 top-1" />
          </NavLink>
        ))}
        <div className="mt-auto flex flex-col items-center gap-1">
          <button
            className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            onClick={() => setEscuro(alternarTema())}
            aria-label={escuro ? 'Usar modo claro' : 'Usar modo escuro'}
            title={escuro ? 'Modo claro' : 'Modo escuro'}
          >
            {escuro ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
          </button>
          <button
            className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            onClick={() => navegar('/nova-senha')}
            aria-label="Trocar minha senha"
            title="Trocar minha senha"
          >
            <KeyRound className="h-5 w-5" aria-hidden />
          </button>
          <button
            className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            onClick={async () => { await api.sair(); navegar('/'); }}
            aria-label="Sair"
            title="Sair"
          >
            <LogOut className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </nav>

      {/* Celular: abas embaixo */}
      <nav aria-label="Módulos" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 md:hidden">
        {itens.map(({ para, rotulo, Icone, ativo, n }) => (
          <NavLink
            key={rotulo}
            to={para}
            aria-current={ativo ? 'page' : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold ${ativo ? 'text-brand-700 dark:text-brand-300' : 'text-gray-600 dark:text-slate-300'}`}
          >
            <span className="relative">
              <Icone className="h-6 w-6" aria-hidden />
              <Contador n={n} className="-right-3 -top-2" />
            </span>
            {rotulo}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
