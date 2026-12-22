import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAviso } from '../aviso';
import { useSessao } from '../sessao';
import { chatApi } from './api-chat';
import { tocarChamada, tocarPlim } from './som';
import { tremerTela } from '../tremer';
import { foraDaTela, mostrarAvisoTela } from '../aviso-tela';
import type { ConversaChat, MensagemChat, PessoaChat } from './tipos';

type Ouvinte = (m: MensagemChat, tipo: 'INSERT' | 'UPDATE') => void;

interface ChatCtx {
  conversas: ConversaChat[] | null;
  erro: string;
  pessoas: Map<string, PessoaChat>;
  online: Set<string>;
  totalNaoLidas: number;
  canalAberto: number | null;
  abrirCanal: (id: number | null) => void;
  recarregar: () => Promise<void>;
  /** Busca de novo nomes, ramais e fotos dos colegas */
  recarregarPessoas: () => Promise<void>;
  ouvir: (cb: Ouvinte) => () => void;
  nomeConversa: (c: ConversaChat) => string;
  atualizarConversa: (id: number, dados: Partial<ConversaChat>) => void;
}

const Ctx = createContext<ChatCtx | null>(null);

/** Mantém a lista de conversas, não lidas e "quem está online" sempre atualizados,
 *  em qualquer tela do app (inclusive na Central de T.I.). */
export function ProvedorChat({ children }: { children: ReactNode }) {
  const { usuario } = useSessao();
  const aviso = useAviso();
  const [conversas, setConversas] = useState<ConversaChat[] | null>(null);
  const [erro, setErro] = useState('');
  const [pessoas, setPessoas] = useState<Map<string, PessoaChat>>(new Map());
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [canalAberto, setCanalAberto] = useState<number | null>(null);
  const abertoRef = useRef<number | null>(null);
  const conversasRef = useRef<ConversaChat[] | null>(null);
  const pessoasRef = useRef(pessoas);
  const ouvintes = useRef(new Set<Ouvinte>());
  conversasRef.current = conversas;
  pessoasRef.current = pessoas;

  const recarregar = useCallback(async () => {
    try {
      setConversas(await chatApi.conversas());
      setErro('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não conseguimos carregar as conversas.');
    }
  }, []);

  const pessoasEm = useRef(0);
  const recarregarPessoas = useCallback(async () => {
    pessoasEm.current = Date.now();
    try {
      setPessoas(new Map((await chatApi.pessoas()).map((p) => [p.id, p])));
    } catch {
      /* sem conexão: fica com a lista que já tinha */
    }
  }, []);

  const nomeConversa = useCallback(
    (c: ConversaChat) => (c.tipo === 'direto' ? pessoasRef.current.get(c.outro_usuario_id ?? '')?.nome ?? 'Conversa direta' : c.tipo === 'grupo' ? c.nome : `#${c.nome}`),
    [],
  );

  useEffect(() => {
    if (!usuario) return;
    recarregar();
    recarregarPessoas();
    const pararPresenca = chatApi.presenca(usuario.id, setOnline);
    const pararMensagens = chatApi.aoReceber((m, tipo) => {
      ouvintes.current.forEach((f) => f(m, tipo));
      if (tipo === 'UPDATE') { recarregar(); return; }
      const lista = conversasRef.current;
      const conv = lista?.find((c) => c.id === m.canal_id);
      if (!conv) { recarregar(); }
      const minha = m.autor_id === usuario.id;
      const aberta = abertoRef.current === m.canal_id && document.visibilityState === 'visible';
      setConversas((cs) =>
        cs?.map((c) =>
          c.id === m.canal_id
            ? { ...c, ultima_texto: m.texto, ultima_autor_id: m.autor_id, ultima_anexo: !!m.anexo_path, ultima_em: m.criada_em, nao_lidas: minha || aberta ? 0 : c.nao_lidas + 1 }
            : c,
        ) ?? cs,
      );
      if (aberta && !minha) chatApi.marcarLido(m.canal_id);
      if (!minha && !conv?.silenciado) {
        // som a cada mensagem nova (também com a conversa aberta)
        if (m.chamada) { tocarChamada(); tremerTela(); } else tocarPlim();
        const autor = pessoasRef.current.get(m.autor_id ?? '')?.nome.split(' ')[0] ?? 'Alguém';
        const onde = conv && conv.tipo !== 'direto' ? ` em ${conv.tipo === 'grupo' ? conv.nome : `#${conv.nome}`}` : '';
        const resumo = m.chamada ? '🔔 Está chamando a sua atenção!' : m.texto ? m.texto.slice(0, 120) : 'Enviou um anexo';
        if (!aberta && abertoRef.current !== m.canal_id) aviso(`${autor}${onde}: ${resumo.slice(0, 60)}`);
        // ELO minimizado, em outra aba ou atrás de outro programa: aviso do sistema
        if (foraDaTela()) mostrarAvisoTela(`${autor}${onde}`, resumo, `/chat/${m.canal_id}`, `chat-${m.canal_id}`);
      }
    });
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return;
      recarregar();
      // colegas podem ter trocado de foto (e o endereço das fotos vence em 24 h)
      if (Date.now() - pessoasEm.current > 10 * 60_000) recarregarPessoas();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { pararPresenca(); pararMensagens(); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [usuario, recarregar, recarregarPessoas, aviso]);

  const totalNaoLidas = useMemo(() => (conversas ?? []).filter((c) => !c.silenciado).reduce((t, c) => t + c.nao_lidas, 0), [conversas]);

  useEffect(() => {
    document.title = totalNaoLidas ? `(${totalNaoLidas}) ELO` : 'ELO';
  }, [totalNaoLidas]);

  const abrirCanal = useCallback((id: number | null) => {
    abertoRef.current = id;
    setCanalAberto(id);
    if (id) {
      chatApi.marcarLido(id);
      setConversas((cs) => cs?.map((c) => (c.id === id ? { ...c, nao_lidas: 0 } : c)) ?? cs);
    }
  }, []);

  const ouvir = useCallback((cb: Ouvinte) => {
    ouvintes.current.add(cb);
    return () => { ouvintes.current.delete(cb); };
  }, []);

  const atualizarConversa = useCallback((id: number, dados: Partial<ConversaChat>) => {
    setConversas((cs) => cs?.map((c) => (c.id === id ? { ...c, ...dados } : c)) ?? cs);
  }, []);

  return (
    <Ctx.Provider value={{ conversas, erro, pessoas, online, totalNaoLidas, canalAberto, abrirCanal, recarregar, recarregarPessoas, ouvir, nomeConversa, atualizarConversa }}>
      {children}
    </Ctx.Provider>
  );
}

export function useChat() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useChat fora do ProvedorChat');
  return c;
}

/** Versão que não quebra fora do provedor (ex.: tela de login) */
export const useChatOpcional = () => useContext(Ctx);
