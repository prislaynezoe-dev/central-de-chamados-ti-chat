import { MessagesSquare } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { JanelaConversa } from '../../components/chat/JanelaConversa';
import { ListaConversas } from '../../components/chat/ListaConversas';
import { Modulos } from '../../components/Modulos';
import { primeiroNome } from '../../lib/formato';
import { useSessao } from '../../lib/sessao';

/** Central de Comunicação: lista de conversas + conversa aberta.
 *  No celular, uma tela por vez; no computador, as duas lado a lado. */
export default function Chat() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { usuario } = useSessao();
  const canalId = id ? Number(id) : null;

  return (
    <div className="h-[100dvh] pb-16 md:pb-0 md:pl-[88px]">
      <Modulos />
      <div className="flex h-full min-h-0">
        <aside className={`h-full w-full shrink-0 border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 md:w-[340px] ${canalId ? 'hidden md:block' : ''}`} aria-label="Conversas">
          <ListaConversas aoAbrir={(c) => navegar(`/chat/${c}`)} />
        </aside>
        <main className={`h-full min-w-0 flex-1 bg-fundo dark:bg-slate-900/60 ${canalId ? '' : 'hidden md:block'}`}>
          {canalId ? (
            <JanelaConversa key={canalId} canalId={canalId} aoVoltar={() => navegar('/chat')} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300">
                <MessagesSquare className="h-8 w-8" aria-hidden />
              </span>
              <p className="text-xl font-semibold">Olá, {usuario ? primeiroNome(usuario.nome) : ''}! Com quem vamos falar?</p>
              <p className="max-w-sm texto-suave texto-corrido-centro">Escolha uma conversa à esquerda ou busque um colega pelo nome para mandar uma mensagem direta.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
