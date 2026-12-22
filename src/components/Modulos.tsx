import { KeyRound, LifeBuoy, LogOut, MessagesSquare, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Avatar } from './chat/pecas';
import { Marca } from './Marca';
import { Sino } from './Sino';
import { useChatOpcional } from '../lib/chat/contexto';
import { useSessao } from '../lib/sessao';
import { alternarTema, temaEscuro } from '../lib/tema';

function Contador({ n, className = '' }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={`absolute flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white ring-2 ${className}`}>
      {n > 99 ? '99+' : n}
      <span className="sr-only"> mensagens não lidas</span>
    </span>
  );
}

/** Troca entre os dois módulos: barra lateral no computador, abas embaixo no celular */
export function Modulos() {
  const { usuario, ehTI } = useSessao();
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
      <nav aria-label="Módulos" className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col items-center gap-2 bg-marinho py-5 md:flex">
        <span className="mb-4 flex h-12 w-14 items-center justify-center" aria-hidden><Marca negativo tamanho={52} /></span>
        {itens.map(({ para, rotulo, Icone, ativo, n }) => (
          <NavLink
            key={rotulo}
            to={para}
            aria-current={ativo ? 'page' : undefined}
            className={`relative flex w-[76px] flex-col items-center gap-1 rounded-xl py-2.5 text-[12px] font-medium transition ${
              ativo ? 'bg-white/10 text-white before:absolute before:-left-1.5 before:top-1/2 before:h-7 before:w-1 before:-translate-y-1/2 before:rounded-full before:bg-ciano-500' : 'text-white/65 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Icone className="h-6 w-6" aria-hidden />
            {rotulo}
            <Contador n={n} className="right-2 top-1 ring-marinho" />
          </NavLink>
        ))}
        <Sino variante="lateral" />
        <div className="mt-auto flex flex-col items-center gap-1">
          {usuario && (
            <NavLink to="/perfil" className={({ isActive }) => `mb-1 flex rounded-full ring-2 transition hover:ring-white/70 ${isActive ? 'ring-ciano-500' : 'ring-white/25'}`} aria-label="Meu perfil: trocar foto ou avatar" title="Meu perfil (foto ou avatar)">
              <Avatar id={usuario.id} nome={usuario.nome} />
            </NavLink>
          )}
          <button
            className="flex h-11 w-11 items-center justify-center rounded-xl text-white/65 hover:bg-white/10 hover:text-white"
            onClick={() => setEscuro(alternarTema())}
            aria-label={escuro ? 'Usar modo claro' : 'Usar modo escuro'}
            title={escuro ? 'Modo claro' : 'Modo escuro'}
          >
            {escuro ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
          </button>
          <button
            className="flex h-11 w-11 items-center justify-center rounded-xl text-white/65 hover:bg-white/10 hover:text-white"
            onClick={() => navegar('/nova-senha')}
            aria-label="Trocar minha senha"
            title="Trocar minha senha"
          >
            <KeyRound className="h-5 w-5" aria-hidden />
          </button>
          <button
            className="flex h-11 w-11 items-center justify-center rounded-xl text-white/65 hover:bg-white/10 hover:text-white"
            onClick={async () => { await api.sair(); navegar('/'); }}
            aria-label="Sair"
            title="Sair"
          >
            <LogOut className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </nav>

      {/* Celular: abas embaixo */}
      <nav aria-label="Módulos" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 md:hidden">
        {itens.map(({ para, rotulo, Icone, ativo, n }) => (
          <NavLink
            key={rotulo}
            to={para}
            aria-current={ativo ? 'page' : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold ${ativo ? 'text-brand-600 dark:text-brand-300' : 'text-slate-500 dark:text-slate-300'}`}
          >
            <span className="relative">
              <Icone className="h-6 w-6" aria-hidden />
              <Contador n={n} className="-right-3 -top-2 ring-white dark:ring-slate-900" />
            </span>
            {rotulo}
          </NavLink>
        ))}
        <Sino variante="celular" />
      </nav>
    </>
  );
}
