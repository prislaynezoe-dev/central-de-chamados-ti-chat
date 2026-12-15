import { Lock, MessageSquareText, Paperclip, Search, Send, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { ACEITA_ANEXO, ehPlanilha, validarArquivo } from '../lib/anexos';
import { useAviso } from '../lib/aviso';
import { useSessao } from '../lib/sessao';
import { dataHora } from '../lib/formato';
import type { Comentario, RespostaPronta } from '../lib/types';
import { Girando, MensagemErro, textoErro } from './ui';

interface Props {
  chamadoId: number;
  comentarios: Comentario[];
  visaoTI: boolean;
  souSolicitante: boolean;
  aguardandoResposta: boolean;
  /** Para ordenar as respostas prontas (as da categoria do chamado vêm primeiro) */
  categoriaId?: number;
  /** Preenche {nome} nas respostas prontas */
  nomeSolicitante?: string;
  aoEnviar: () => void;
}

export function Conversa({ chamadoId, comentarios, visaoTI, souSolicitante, aguardandoResposta, categoriaId, nomeSolicitante, aoEnviar }: Props) {
  const [texto, setTexto] = useState('');
  const [interno, setInterno] = useState(false);
  const [anexo, setAnexo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const arquivoRef = useRef<HTMLInputElement>(null);
  const textoRef = useRef<HTMLTextAreaElement>(null);
  const aviso = useAviso();

  function inserirResposta(r: RespostaPronta) {
    const primeiroNome = (nomeSolicitante ?? '').trim().split(/\s+/)[0] ?? '';
    const pronto = r.texto.replace(/\{nome\}/gi, primeiroNome).replace(/, !/g, '!');
    setTexto((t) => (t.trim() ? `${t.trimEnd()}\n\n${pronto}` : pronto));
    api.respostaProntaUsada(r.id).catch(() => {});
    setTimeout(() => textoRef.current?.focus(), 0);
  }
  const { usuario } = useSessao();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return setErro('Escreva sua mensagem antes de enviar.');
    setErro('');
    setEnviando(true);
    try {
      await api.comentar(chamadoId, texto, visaoTI && interno, anexo);
      setTexto('');
      setAnexo(null);
      aviso(interno ? 'Nota interna salva.' : 'Mensagem enviada!');
      aoEnviar();
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Conversa">
      <h2 className="mb-3 text-lg font-semibold">Conversa</h2>
      {comentarios.length === 0 && (
        <p className="mb-4 texto-suave">{souSolicitante ? 'Ainda não há mensagens. Se lembrar de algo, escreva aqui.' : 'Nenhuma mensagem ainda.'}</p>
      )}
      <ul className="mb-4 flex flex-col gap-3">
        {comentarios.map((c) => {
          const minha = !!usuario && c.autor_id === usuario.id;
          return (
            <li
              key={c.id}
              className={`animate-surgir rounded-2xl p-4 ${
                c.interno
                  ? 'bg-amber-50 ring-1 ring-amber-200 dark:bg-amber-900/20 dark:ring-amber-800'
                  : minha
                    ? 'ml-6 bg-brand-50 dark:bg-slate-700'
                    : 'mr-6 bg-white shadow-sm dark:bg-slate-800'
              }`}
            >
              <p className="mb-1 flex flex-wrap items-center gap-2 text-sm texto-suave">
                <span className="font-semibold text-tinta dark:text-slate-100">{c.autor_nome}{c.autor_eh_ti && c.autor_id ? ' (T.I.)' : ''}</span>
                <span>{dataHora(c.criado_em)}</span>
                {c.interno && <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-200"><Lock className="h-3.5 w-3.5" aria-hidden /> Nota interna: só a T.I. vê</span>}
              </p>
              <p className="whitespace-pre-wrap break-words">{c.texto}</p>
              {c.anexo_url && (
                <a href={c.anexo_url} target="_blank" rel="noreferrer" className="link mt-2 inline-flex items-center gap-1 text-[15px]">
                  <Paperclip className="h-4 w-4" aria-hidden /> {ehPlanilha(c.anexo_url.split('?')[0]) ? 'Baixar planilha' : 'Ver anexo'}
                </a>
              )}
            </li>
          );
        })}
      </ul>

      <form onSubmit={enviar} className="cartao flex flex-col gap-3 p-4" noValidate>
        {visaoTI && (
          <div className="flex gap-2" role="radiogroup" aria-label="Tipo de mensagem">
            <button type="button" role="radio" aria-checked={!interno} onClick={() => setInterno(false)}
              className={`rounded-xl px-3 py-2 text-[15px] font-semibold ${!interno ? 'bg-brand-600 text-white dark:bg-brand-400 dark:text-slate-900' : 'texto-suave hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
              Responder ao solicitante
            </button>
            <button type="button" role="radio" aria-checked={interno} onClick={() => setInterno(true)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-[15px] font-semibold ${interno ? 'bg-amber-200 text-amber-900' : 'texto-suave hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
              <Lock className="h-4 w-4" aria-hidden /> Nota interna
            </button>
          </div>
        )}
        <label htmlFor="resposta" className="sr-only">Escrever mensagem</label>
        <textarea
          id="resposta"
          ref={textoRef}
          rows={aguardandoResposta ? 3 : 2}
          className={`campo ${interno ? 'bg-amber-50 dark:bg-amber-900/20' : ''}`}
          placeholder={interno ? 'Anotação que só a T.I. vai ver…' : aguardandoResposta && souSolicitante ? 'Responda aqui o que a T.I. pediu…' : 'Escreva uma mensagem…'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          autoFocus={aguardandoResposta && souSolicitante}
        />
        {erro && <MensagemErro erro={erro} />}
        <div className="flex flex-wrap items-center gap-2">
          <input ref={arquivoRef} type="file" className="sr-only" id="anexo-resposta" accept={ACEITA_ANEXO} onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            const problema = f && validarArquivo(f);
            if (problema) { aviso(problema, 'erro'); e.target.value = ''; return; }
            setAnexo(f);
          }} />
          {anexo ? (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-sm dark:bg-slate-700">
              <Paperclip className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{anexo.name}</span>
              <button type="button" onClick={() => setAnexo(null)} aria-label="Remover anexo" className="p-1"><X className="h-4 w-4" aria-hidden /></button>
            </span>
          ) : (
            <label htmlFor="anexo-resposta" className="btn-fantasma cursor-pointer text-[15px]"><Paperclip className="h-5 w-5" aria-hidden /> Anexar</label>
          )}
          {visaoTI && <EscolherRespostaPronta categoriaId={categoriaId} aoEscolher={inserirResposta} />}
          <button type="submit" className="btn-primario ml-auto" disabled={enviando}>
            {enviando ? <Girando /> : <Send className="h-5 w-5" aria-hidden />} {interno ? 'Salvar nota' : 'Enviar'}
          </button>
        </div>
      </form>
    </section>
  );
}

/** Botão "Respostas prontas" (só T.I.): lista com busca; as da categoria do chamado aparecem primeiro */
function EscolherRespostaPronta({ categoriaId, aoEscolher }: { categoriaId?: number; aoEscolher: (r: RespostaPronta) => void }) {
  const [aberto, setAberto] = useState(false);
  const [respostas, setRespostas] = useState<RespostaPronta[] | null>(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const caixaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto || respostas) return;
    api.respostasProntas().then(setRespostas).catch((e) => setErro(textoErro(e)));
  }, [aberto, respostas]);

  // fecha ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixaRef.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  const sem = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const q = sem(busca);
  const lista = (respostas ?? [])
    .filter((r) => r.ativo && (r.categoria_id === null || r.categoria_id === categoriaId) && sem(`${r.titulo} ${r.texto}`).includes(q))
    .sort((a, b) => Number(b.categoria_id === categoriaId) - Number(a.categoria_id === categoriaId) || b.usos - a.usos || a.titulo.localeCompare(b.titulo));

  return (
    <div className="relative" ref={caixaRef}>
      <button type="button" className="btn-fantasma text-[15px]" aria-expanded={aberto} aria-haspopup="listbox" onClick={() => setAberto((x) => !x)}>
        <MessageSquareText className="h-5 w-5" aria-hidden /> Respostas prontas
      </button>
      {aberto && (
        <div className="absolute bottom-full left-0 z-30 mb-2 w-[min(22rem,calc(100vw-3rem))] rounded-2xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
            <label htmlFor="busca-resposta-pronta" className="sr-only">Buscar resposta pronta</label>
            <input id="busca-resposta-pronta" className="campo py-2 pl-9 text-[15px]" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
          </div>
          {erro && <p className="aviso-erro">{erro}</p>}
          {!respostas && !erro && <p className="flex items-center gap-2 px-2 py-3 text-sm texto-suave"><Girando /> Carregando…</p>}
          {respostas && lista.length === 0 && <p className="px-2 py-3 text-sm texto-suave">Nenhuma resposta pronta{busca ? ' com essa busca' : ' para esta categoria'}.</p>}
          <ul className="max-h-72 overflow-y-auto" role="listbox" aria-label="Respostas prontas">
            {lista.map((r) => (
              <li key={r.id} role="option" aria-selected={false}>
                <button type="button" className="w-full rounded-xl px-3 py-2 text-left hover:bg-brand-50 focus-visible:bg-brand-50 dark:hover:bg-slate-700 dark:focus-visible:bg-slate-700"
                  onClick={() => { aoEscolher(r); setAberto(false); setBusca(''); }}>
                  <span className="block text-[15px] font-semibold">{r.titulo}</span>
                  <span className="line-clamp-2 block text-sm texto-suave">{r.texto}</span>
                </button>
              </li>
            ))}
          </ul>
          <Link to="/ti/conhecimento" className="link mt-1 block px-3 py-2 text-sm">Gerenciar respostas prontas</Link>
        </div>
      )}
    </div>
  );
}
