import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Usuario } from './types';

interface Sessao {
  usuario: Usuario | null;
  carregando: boolean;
  recarregar: () => Promise<void>;
  ehTI: boolean;
  ehAdmin: boolean;
  /** T.I. (admin), Diretoria e gestores: podem criar e editar canais e grupos */
  podeGerirCanais: boolean;
}

const Ctx = createContext<Sessao>({ usuario: null, carregando: true, recarregar: async () => {}, ehTI: false, ehAdmin: false, podeGerirCanais: false });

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
    <Ctx.Provider value={{ usuario, carregando, recarregar, ehTI, ehAdmin: usuario?.perfil === 'admin',
      podeGerirCanais: !!usuario && (usuario.perfil === 'admin' || !!usuario.gestor || usuario.setor_nome === 'Diretoria') }}>
      {children}
    </Ctx.Provider>
  );
}

export const useSessao = () => useContext(Ctx);
