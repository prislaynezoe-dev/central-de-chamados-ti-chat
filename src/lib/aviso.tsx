import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Tipo = 'sucesso' | 'erro';
interface Aviso { id: number; texto: string; tipo: Tipo }
const Ctx = createContext<(texto: string, tipo?: Tipo) => void>(() => {});

/** Mensagens rápidas de confirmação ("Resposta enviada!") que somem sozinhas */
export function ProvedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const mostrar = useCallback((texto: string, tipo: Tipo = 'sucesso') => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === 'erro' ? 7000 : 3500);
  }, []);
  return (
    <Ctx.Provider value={mostrar}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 md:bottom-4 flex flex-col items-center gap-2 px-4">
        {avisos.map((a) => (
          <div
            key={a.id}
            role={a.tipo === 'erro' ? 'alert' : 'status'}
            className={`pointer-events-auto flex max-w-md animate-surgir items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-medium shadow-lg ${
              a.tipo === 'erro' ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
            }`}
          >
            {a.tipo === 'erro' ? <AlertCircle className="h-5 w-5 shrink-0" aria-hidden /> : <CheckCircle2 className="h-5 w-5 shrink-0 text-green-400 dark:text-green-600" aria-hidden />}
            <span>{a.texto}</span>
            <button className="ml-1 rounded-lg p-1 opacity-70 hover:opacity-100" onClick={() => setAvisos((x) => x.filter((y) => y.id !== a.id))} aria-label="Fechar aviso">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useAviso = () => useContext(Ctx);
