import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { useAviso } from './aviso';
import { mostrarAvisoTela } from './aviso-tela';
import { tocarPlim } from './chat/som';
import { sincronizarPush } from './push';
import { useSessao } from './sessao';
import type { Notificacao } from './types';

interface NotificacoesCtx {
  lista: Notificacao[];
  naoLidas: number;
  marcarLidas: (ids?: number[]) => void;
}

const Ctx = createContext<NotificacoesCtx>({ lista: [], naoLidas: 0, marcarLidas: () => {} });

/** Avisos das etapas dos chamados (sino) */
export function ProvedorNotificacoes({ children }: { children: ReactNode }) {
  const { usuario } = useSessao();
  const aviso = useAviso();
  const [lista, setLista] = useState<Notificacao[]>([]);

  const carregar = useCallback(() => {
    api.notificacoes().then(setLista).catch(() => {});
  }, []);

  useEffect(() => {
    if (!usuario) { setLista([]); return; }
    carregar();
    sincronizarPush(); // se a pessoa já liberou os avisos, este navegador fica ligado à conta dela
    const parar = api.aoNotificar(usuario.id, (n) => {
      setLista((l) => (l.some((x) => x.id === n.id) ? l : [n, ...l].slice(0, 50)));
      tocarPlim();
      aviso(n.titulo);
      mostrarAvisoTela(n.titulo, n.texto, n.link, `notificacao-${n.chamado_id ?? n.id}`);
    });
    const aoVoltar = () => { if (document.visibilityState === 'visible') carregar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { parar(); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [usuario, carregar, aviso]);

  const marcarLidas = useCallback((ids?: number[]) => {
    setLista((l) => l.map((n) => (!ids || ids.includes(n.id) ? { ...n, lida: true } : n)));
    api.marcarNotificacoesLidas(ids).catch(() => {});
  }, []);

  const naoLidas = useMemo(() => lista.filter((n) => !n.lida).length, [lista]);

  return <Ctx.Provider value={{ lista, naoLidas, marcarLidas }}>{children}</Ctx.Provider>;
}

export const useNotificacoes = () => useContext(Ctx);
