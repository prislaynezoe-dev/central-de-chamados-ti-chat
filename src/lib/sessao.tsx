import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Usuario } from './types';

interface Sessao {
  usuario: Usuario | null;
  carregando: boolean;
  recarregar: () => Promise<void>;
  ehTI: boolean;
  ehAdmin: boolean;
}

const Ctx = createContext<Sessao>({ usuario: null, carregando: true, recarregar: async () => {}, ehTI: false, ehAdmin: false });

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    try {
      setUsuario(await api.usuarioAtual());
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    recarregar();
    return api.aoMudarSessao(() => { recarregar(); });
  }, [recarregar]);

  const ehTI = !!usuario && usuario.perfil !== 'colaborador';
  return (
    <Ctx.Provider value={{ usuario, carregando, recarregar, ehTI, ehAdmin: usuario?.perfil === 'admin' }}>
      {children}
    </Ctx.Provider>
  );
}

export const useSessao = () => useContext(Ctx);
