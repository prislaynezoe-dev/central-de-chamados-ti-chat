import { Bell, BellOff, BellRing, CheckCheck, LifeBuoy, MessagesSquare, Monitor, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAviso } from '../lib/aviso';
import { irPara } from '../lib/aviso-tela';
import { ativarPush, estadoPush, type EstadoPush } from '../lib/push';
import { pedirAvisoTela, permissaoAvisoTela } from '../lib/aviso-tela';
import { useChatOpcional } from '../lib/chat/contexto';
import { definirSom, somLigado } from '../lib/chat/som';
import { relativo } from '../lib/formato';
import { useNotificacoes } from '../lib/notificacoes';

/** Sino de notificações: etapas dos chamados + mensagens não lidas do chat + preferências */
export function Sino({ variante }: { variante: 'lateral' | 'celular' }) {
  const chat = useChatOpcional();
  const { lista, naoLidas, marcarLidas } = useNotificacoes();
  const aviso = useAviso();
  const [aberto, setAberto] = useState(false);
  const [som, setSom] = useState(somLigado());
  const [permissao, setPermissao] = useState(permissaoAvisoTela());
  const [push, setPush] = useState<EstadoPush | null>(null);
  const [ativando, setAtivando] = useState(false);
  const painel = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  const conversasNaoLidas = (chat?.conversas ?? []).filter((c) => c.nao_lidas > 0 && !c.silenciado);
  const totalChat = chat?.totalNaoLidas ?? 0;
  const total = naoLidas + totalChat;

  useEffect(() => {
    if (!aberto) return;
    setPermissao(permissaoAvisoTela());
    estadoPush().then(setPush).catch(() => setPush('indisponivel'));
    const fora = (e: MouseEvent) => {
      if (!painel.current?.contains(e.target as Node) && !botao.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus(); } };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  function abrir(link: string | null, id?: number) {
    if (id) marcarLidas([id]);
    setAberto(false);
    if (link) irPara(link);
  }

  async function ativarAvisoTela() {
    setAtivando(true);
    try {
      // 1º tenta o push do servidor (avisa mesmo com o ELO fechado); sem ele, avisa só com o ELO aberto
      const p = await ativarPush().catch(() => 'indisponivel' as EstadoPush);
      setPush(p);
      if (p === 'ligado') { setPermissao('granted'); return aviso('Pronto! Os avisos vão aparecer mesmo com o ELO fechado.'); }
      const r = p === 'bloqueado' ? 'denied' : await pedirAvisoTela();
      setPermissao(r);
      if (r === 'granted') aviso('Pronto! Você vai ver avisos com o ELO minimizado.');
      else if (r === 'denied') aviso('O navegador bloqueou os avisos. Libere no cadeado ao lado do endereço do site.', 'erro');
    } finally {
      setAtivando(false);
    }
  }

  const rotulo = total ? `Notificações: ${total} não lidas` : 'Notificações';
  const Icone = total ? BellRing : Bell;

  return (
    <>
      {variante === 'lateral' ? (
        <button
          ref={botao}
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          aria-label={rotulo}
          title="Notificações"
          className={`relative flex w-[76px] flex-col items-center gap-1 rounded-xl py-2.5 text-[12px] font-medium transition ${aberto ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white'}`}
        >
          <Icone className="h-6 w-6" aria-hidden />
          Avisos
          <Contador n={total} className="right-2 top-1 ring-marinho" />
        </button>
      ) : (
        <button
          ref={botao}
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          aria-label={rotulo}
          className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold ${aberto ? 'text-brand-600 dark:text-brand-300' : 'text-slate-500 dark:text-slate-300'}`}
        >
          <span className="relative">
            <Icone className="h-6 w-6" aria-hidden />
            <Contador n={total} className="-right-3 -top-2 ring-white dark:ring-slate-900" />
          </span>
          Avisos
        </button>
      )}

      {aberto && (
        <div
          ref={painel}
          role="dialog"
          aria-label="Notificações"
          className={`fixed z-50 flex max-h-[min(640px,80vh)] flex-col overflow-hidden rounded-2xl bg-white text-tinta shadow-2xl ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 ${
            variante === 'lateral' ? 'left-[96px] top-4 w-[380px]' : 'inset-x-2 bottom-20'
          }`}
        >
          <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <h2 className="mr-auto text-[17px] font-bold">Notificações</h2>
            {naoLidas > 0 && (
              <button className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-semibold text-brand-700 hover:bg-slate-100 dark:text-brand-300 dark:hover:bg-slate-800" onClick={() => marcarLidas()}>
                <CheckCheck className="h-4 w-4" aria-hidden /> Marcar todas como lidas
              </button>
            )}
            <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setAberto(false)} aria-label="Fechar notificações">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {conversasNaoLidas.length > 0 && (
              <section className="border-b border-slate-100 px-2 py-2 dark:border-slate-800">
                <p className="px-2 pb-1 text-[12px] font-semibold uppercase tracking-wider texto-suave">Comunicação</p>
                {conversasNaoLidas.slice(0, 6).map((c) => (
                  <button key={c.id} onClick={() => abrir(`/chat/${c.id}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                    <MessagesSquare className="h-5 w-5 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{chat?.nomeConversa(c)}</span>
                      <span className="block truncate text-[13px] texto-suave">{c.ultima_texto || (c.ultima_anexo ? 'Anexo' : '')}</span>
                    </span>
                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-[12px] font-bold text-white">{c.nao_lidas > 99 ? '99+' : c.nao_lidas}</span>
                  </button>
                ))}
              </section>
            )}

            <section className="px-2 py-2">
              <p className="px-2 pb-1 text-[12px] font-semibold uppercase tracking-wider texto-suave">Ajuda T.I.</p>
              {lista.length === 0 ? (
                <p className="px-2 py-6 text-center text-[15px] texto-suave">Nenhum aviso por enquanto. Cada nova etapa dos seus chamados aparece aqui.</p>
              ) : (
                lista.map((n) => (
                  <button key={n.id} onClick={() => abrir(n.link, n.id)} className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                    <LifeBuoy className={`mt-0.5 h-5 w-5 shrink-0 ${n.lida ? 'texto-suave' : 'text-brand-600 dark:text-brand-300'}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={`block ${n.lida ? 'font-medium texto-suave' : 'font-semibold'}`}>{n.titulo}</span>
                      {n.texto && <span className="line-clamp-2 block text-[14px] texto-suave">{n.texto}</span>}
                      <span className="block text-[12px] texto-suave">{relativo(n.criada_em)}</span>
                    </span>
                    {!n.lida && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" aria-label="não lida" />}
                  </button>
                ))
              )}
            </section>
          </div>

          <div className="space-y-1 border-t border-slate-200 px-4 py-3 text-[14px] dark:border-slate-700">
            <Preferencia Icone={Monitor} texto={push === 'ligado' ? 'Avisos na tela, mesmo com o ELO fechado' : 'Avisos na tela com o ELO minimizado'}>
              {push === 'ligado' ? <span className="font-semibold text-green-700 dark:text-green-400">Ligado</span>
                : permissao === 'denied' || push === 'bloqueado' ? <span className="texto-suave" title="Libere no cadeado ao lado do endereço do site">Bloqueado no navegador</span>
                : permissao === 'granted' && push !== 'desligado' ? <span className="font-semibold text-green-700 dark:text-green-400" title="Só com o ELO aberto em alguma aba">Ligado</span>
                : permissao === 'indisponivel' ? <span className="texto-suave">Indisponível aqui</span>
                : <button className="btn-primario min-h-0 px-3 py-1 text-[13px]" onClick={ativarAvisoTela} disabled={ativando}>Ativar</button>}
            </Preferencia>
            <Preferencia Icone={som ? Bell : BellOff} texto="Som a cada nova mensagem">
              <Chave ligado={som} onClick={() => { definirSom(!som); setSom(!som); }} rotulo="Som a cada nova mensagem" />
            </Preferencia>
          </div>
        </div>
      )}
    </>
  );
}

function Contador({ n, className = '' }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={`absolute flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white ring-2 ${className}`} aria-hidden>
      {n > 99 ? '99+' : n}
    </span>
  );
}

function Preferencia({ Icone, texto, children }: { Icone: typeof Bell; texto: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[36px] items-center gap-2">
      <Icone className="h-4 w-4 shrink-0 texto-suave" aria-hidden />
      <span className="mr-auto">{texto}</span>
      {children}
    </div>
  );
}

function Chave({ ligado, onClick, rotulo }: { ligado: boolean; onClick: () => void; rotulo: string }) {
  return (
    <button
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${ligado ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-600'}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ligado ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}
