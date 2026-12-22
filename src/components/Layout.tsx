import { BookOpen, Clock, Inbox, KeyRound, LayoutDashboard, LogOut, Moon, Sun, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { resetarDemo } from '../lib/api-demo';
import { useSessao } from '../lib/sessao';
import { alternarTema, temaEscuro } from '../lib/tema';
import { Avatar } from './chat/pecas';
import { MarcaComNome } from './Marca';
import { Modulos } from './Modulos';

export function Layout({ children, largo = false }: { children: ReactNode; largo?: boolean }) {
  const { usuario, ehTI, ehAdmin } = useSessao();
  const navegar = useNavigate();
  const [escuro, setEscuro] = useState(temaEscuro());

  const itemMenu = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-[15px] font-semibold transition ${
      isActive ? 'bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300' : 'text-slate-600 hover:bg-slate-100 hover:text-tinta dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="min-h-screen pb-16 md:pb-0 md:pl-[88px]">
      <Modulos />
      {api.modo === 'demo' && (
        <div className="bg-marinho px-4 py-2 text-center text-sm text-white">
          Modo demonstração: os dados ficam só neste navegador.{' '}
          <button
            className="font-semibold underline underline-offset-2"
            onClick={() => { resetarDemo(); location.reload(); }}
          >
            Restaurar dados de exemplo
          </button>
        </div>
      )}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-700 dark:bg-slate-900/90">
        <div className={`mx-auto flex flex-wrap items-center gap-2 px-4 py-2 ${largo ? 'max-w-7xl' : 'max-w-3xl'}`}>
          <Link to="/" className="mr-auto flex items-center gap-2 rounded-xl py-1 pr-2">
            <span className="md:hidden"><MarcaComNome altura={30} /><MarcaComNome negativo altura={30} className="hidden dark:block" /></span>
            <span className="hidden text-[13px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 md:inline">Ajuda T.I.</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-1" aria-label="Menu principal">
            {ehTI && (
              <NavLink to="/ti" end className={itemMenu}>
                <LayoutDashboard className="h-5 w-5" aria-hidden />
                <span>Painel</span>
              </NavLink>
            )}
            {ehTI && (
              <NavLink to="/ti/conhecimento" className={itemMenu} title="Artigos de ajuda e respostas prontas">
                <BookOpen className="h-5 w-5" aria-hidden />
                <span>Conhecimento</span>
              </NavLink>
            )}
            <NavLink to={ehTI ? '/meus' : '/'} end className={itemMenu}>
              <Inbox className="h-5 w-5" aria-hidden />
              <span>{ehTI ? 'Meus pedidos' : 'Meus chamados'}</span>
            </NavLink>
            {!ehTI && (
              <NavLink to="/conhecimento" className={itemMenu} title="Manuais, apresentações e vídeos da T.I.">
                <BookOpen className="h-5 w-5" aria-hidden />
                <span>Conhecimento</span>
              </NavLink>
            )}
            {ehAdmin && (
              <NavLink to="/admin/pessoas" className={itemMenu}>
                <Users className="h-5 w-5" aria-hidden />
                <span>Pessoas</span>
              </NavLink>
            )}
            {ehAdmin && (
              <NavLink to="/admin/prazos" className={itemMenu}>
                <Clock className="h-5 w-5" aria-hidden />
                <span>Prazos</span>
              </NavLink>
            )}
            {usuario && (
              <Link to="/perfil" className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden" aria-label="Meu perfil" title="Meu perfil">
                <Avatar id={usuario.id} nome={usuario.nome} tamanho="sm" />
              </Link>
            )}
            <button
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-gray-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 md:hidden"
              onClick={() => setEscuro(alternarTema())}
              aria-label={escuro ? 'Usar modo claro' : 'Usar modo escuro'}
              title={escuro ? 'Modo claro' : 'Modo escuro'}
            >
              {escuro ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
            </button>
            <button
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-gray-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 md:hidden"
              onClick={() => navegar('/nova-senha')}
              aria-label="Trocar minha senha"
              title="Trocar minha senha"
            >
              <KeyRound className="h-5 w-5" aria-hidden />
            </button>
            <button
              className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-gray-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 md:hidden"
              onClick={async () => { await api.sair(); navegar('/'); }}
              title={usuario ? `Sair (${usuario.email})` : 'Sair'}
            >
              <LogOut className="h-5 w-5" aria-hidden />
              <span>Sair</span>
            </button>
          </nav>
        </div>
      </header>
      <main className={`mx-auto px-4 pb-24 pt-6 ${largo ? 'max-w-7xl' : 'max-w-3xl'}`}>{children}</main>
    </div>
  );
}
