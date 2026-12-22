import { ArrowDown, ArrowLeft, Bell, BellOff, Check, CornerUpLeft, Info, Paperclip, SendHorizontal, Pencil, Settings, StickyNote, Vibrate, X } from 'lucide-react';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { chatApi } from '../../lib/chat/api-chat';
import { useChat } from '../../lib/chat/contexto';
import { tocarChamada } from '../../lib/chat/som';
import { tremerTela } from '../../lib/tremer';
import { INTERVALO_CHAMADA_MS, podeEditar, validarAnexo, type MensagemChat } from '../../lib/chat/tipos';
import { BarraGravando, BotaoMicrofone, gravacaoSuportada, useGravador } from './Audio';
import { BotaoEmoji, SeletorEmoji } from './Emojis';
import { ACEITA_ANEXO } from '../../lib/anexos';
import { useAviso } from '../../lib/aviso';
import { useSessao } from '../../lib/sessao';
import { Carregando, Girando, MensagemErro, textoErro } from '../ui';
import { GerenciarGrupos } from './Grupos';
import { Anexo, Avatar, Citacao, horaCurta, IconeCanal, resumoMensagem, rotuloDia, TextoComLinks } from './pecas';
import { PainelNotas, useNotasPendentes } from './Notas';

const POR_PAGINA = 40;

export function JanelaConversa({ canalId, aoVoltar }: { canalId: number; aoVoltar: () => void }) {
  const { usuario, podeGerirCanais } = useSessao();
  const [editarGrupo, setEditarGrupo] = useState(false);
  const { conversas, pessoas, online, nomeConversa, ouvir, abrirCanal, atualizarConversa } = useChat();
  const conversa = conversas?.find((c) => c.id === canalId) ?? null;
  const [msgs, setMsgs] = useState<MensagemChat[] | null>(null);
  const [erro, setErro] = useState('');
  const [fim, setFim] = useState(false);
  const [carregandoAntigas, setCarregandoAntigas] = useState(false);
  const [texto, setTexto] = useState('');
  const [anexo, setAnexo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [novasAbaixo, setNovasAbaixo] = useState(false);
  const rolagem = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const ajusteAltura = useRef<number | null>(null);
  const irProFim = useRef(true);
  const aviso = useAviso();
  const [respondendo, setRespondendo] = useState<MensagemChat | null>(null);
  const [editando, setEditando] = useState<MensagemChat | null>(null);
  const rascunho = useRef(''); // o que estava escrito antes de começar a editar
  const [chamadaEm, setChamadaEm] = useState(0);
  const [chamando, setChamando] = useState(false);
  const [destaque, setDestaque] = useState<number | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const [busca, setBusca] = useSearchParams();
  const [notasAbertas, setNotasAbertas] = useState(false);
  const notasPendentes = useNotasPendentes(canalId);
  const [emojisAbertos, setEmojisAbertos] = useState(false);
  const avisoErro = useCallback((msg: string) => aviso(msg, 'erro'), [aviso]);
  const gravador = useGravador(avisoErro);

  // o lápis some sozinho quando passam os 5 minutos
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 15_000); return () => clearInterval(t); }, []);

  // vindo do alarme (?nota=…): abre as notas
  useEffect(() => {
    if (busca.get('nota')) { setNotasAbertas(true); busca.delete('nota'); setBusca(busca, { replace: true }); }
  }, [busca, setBusca]);

  const porId = useMemo(() => new Map((msgs ?? []).map((m) => [m.id, m])), [msgs]);
  const nomeAutor = useCallback((id: string | null) => (id === usuario?.id ? 'Você' : pessoas.get(id ?? '')?.nome ?? 'Ex-colaborador'), [pessoas, usuario]);

  useEffect(() => { abrirCanal(canalId); return () => abrirCanal(null); }, [canalId, abrirCanal]);

  const carregar = useCallback(async () => {
    setMsgs(null); setErro(''); setFim(false); setNovasAbaixo(false);
    try {
      const m = await chatApi.mensagens(canalId, undefined, POR_PAGINA);
      irProFim.current = true;
      setMsgs(m);
      setFim(m.length < POR_PAGINA);
    } catch (e) {
      setErro(textoErro(e));
    }
  }, [canalId]);

  useEffect(() => { carregar(); setTexto(''); setAnexo(null); setRespondendo(null); setEditando(null); setNotasAbertas(false); setEmojisAbertos(false); }, [carregar]);
  // trocou de conversa no meio da gravação: descarta
  const pararGravacao = gravador.parar;
  useEffect(() => () => { pararGravacao(true); }, [canalId, pararGravacao]);
  // Esc cancela a gravação
  const gravando = gravador.estado === 'gravando';
  useEffect(() => {
    if (!gravando) return;
    const tecla = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') pararGravacao(true); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [gravando, pararGravacao]);
  useEffect(() => { if (msgs && window.matchMedia('(min-width: 768px)').matches) campo.current?.focus(); }, [canalId, msgs === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // tempo real: mensagens chegando nesta conversa
  useEffect(() => ouvir((m, tipo) => {
    if (m.canal_id !== canalId) return;
    if (tipo === 'UPDATE') { setMsgs((ms) => ms?.map((x) => (x.id === m.id ? m : x)) ?? ms); return; }
    const el = rolagem.current;
    const pertoDoFim = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (pertoDoFim || m.autor_id === usuario?.id) irProFim.current = true;
    else setNovasAbaixo(true);
    setMsgs((ms) => (ms && !ms.some((x) => x.id === m.id) ? [...ms, m] : ms));
  }), [canalId, ouvir, usuario]);

  useLayoutEffect(() => {
    const el = rolagem.current;
    if (!el) return;
    if (ajusteAltura.current !== null) {
      el.scrollTop += el.scrollHeight - ajusteAltura.current; // mantém a posição ao carregar mensagens antigas
      ajusteAltura.current = null;
    } else if (irProFim.current) {
      el.scrollTop = el.scrollHeight;
      irProFim.current = false;
    }
  }, [msgs]);

  async function carregarAntigas() {
    if (!msgs?.length || fim || carregandoAntigas) return;
    setCarregandoAntigas(true);
    try {
      const antigas = await chatApi.mensagens(canalId, msgs[0].id, POR_PAGINA);
      ajusteAltura.current = rolagem.current?.scrollHeight ?? null;
      setMsgs((ms) => [...antigas, ...(ms ?? [])]);
      setFim(antigas.length < POR_PAGINA);
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setCarregandoAntigas(false);
    }
  }

  function aoRolar() {
    const el = rolagem.current!;
    if (el.scrollTop < 150) carregarAntigas();
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 60) setNovasAbaixo(false);
  }

  function escolherAnexo(f: File | null | undefined) {
    if (!f || editando) return;
    const problema = validarAnexo(f);
    if (problema) return aviso(problema, 'erro');
    setAnexo(f);
    campo.current?.focus();
  }

  async function enviar(e?: FormEvent, audio?: File) {
    e?.preventDefault();
    if (editando) return salvarEdicao();
    if ((!texto.trim() && !anexo && !audio) || enviando) return;
    setEnviando(true);
    try {
      // áudio vai sozinho; o texto digitado (se houver) fica no campo
      const m = audio
        ? await chatApi.enviar(canalId, '', audio, respondendo?.id)
        : await chatApi.enviar(canalId, texto, anexo, respondendo?.id);
      irProFim.current = true;
      setMsgs((ms) => (ms && !ms.some((x) => x.id === m.id) ? [...ms, m] : ms));
      atualizarConversa(canalId, { ultima_texto: m.texto, ultima_autor_id: m.autor_id, ultima_anexo: !!m.anexo_path, ultima_em: m.criada_em, nao_lidas: 0 });
      if (!audio) { setTexto(''); setAnexo(null); }
      setRespondendo(null);
      setEmojisAbertos(false);
      campo.current?.focus();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setEnviando(false);
    }
  }

  async function enviarAudio() {
    const f = await gravador.parar();
    if (f) await enviar(undefined, f);
  }

  /** Coloca o emoji onde está o cursor do campo de texto */
  function inserirEmoji(emoji: string) {
    const el = campo.current;
    const ini = el?.selectionStart ?? texto.length;
    const fimSel = el?.selectionEnd ?? texto.length;
    const novo = (texto.slice(0, ini) + emoji + texto.slice(fimSel)).slice(0, 4000);
    setTexto(novo);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = ini + emoji.length;
      el.setSelectionRange(pos, pos);
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    });
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar(); }
    if (e.key === 'Escape' && editando) { e.preventDefault(); cancelarEdicao(); return; }
    if (e.key === 'Escape' && respondendo) { e.preventDefault(); setRespondendo(null); }
  }

  /** Troca o texto do campo e ajusta a altura dele */
  function porTexto(t: string) {
    setTexto(t);
    requestAnimationFrame(() => {
      const el = campo.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
      el.focus();
      el.setSelectionRange(t.length, t.length);
    });
  }

  function editar(m: MensagemChat) {
    if (!podeEditar(m, usuario?.id)) return aviso('Passaram mais de 5 minutos: esta mensagem não pode mais ser editada.', 'erro');
    if (!editando) rascunho.current = texto;
    setRespondendo(null);
    setEmojisAbertos(false);
    setEditando(m);
    porTexto(m.texto);
  }

  function cancelarEdicao() {
    setEditando(null);
    porTexto(rascunho.current);
    rascunho.current = '';
  }

  async function salvarEdicao() {
    if (!editando || enviando) return;
    const novo = texto.trim();
    if (!novo && !editando.anexo_path) return;
    if (novo === editando.texto) return cancelarEdicao();
    setEnviando(true);
    try {
      await chatApi.editar(editando.id, novo);
      setMsgs((ms) => ms?.map((x) => (x.id === editando.id ? { ...x, texto: novo, editada: true } : x)) ?? ms);
      cancelarEdicao();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setEnviando(false);
    }
  }

  /** Treme a tela da outra pessoa (e a sua, para você ver que foi) */
  async function chamarAtencao() {
    if (chamando) return;
    if (Date.now() - chamadaEm < INTERVALO_CHAMADA_MS) return aviso('Você acabou de chamar a atenção. Espere 30 segundos para chamar de novo.', 'erro');
    setChamando(true);
    try {
      const m = await chatApi.chamarAtencao(canalId);
      setChamadaEm(Date.now());
      irProFim.current = true;
      setMsgs((ms) => (ms && !ms.some((x) => x.id === m.id) ? [...ms, m] : ms));
      atualizarConversa(canalId, { ultima_texto: m.texto, ultima_autor_id: m.autor_id, ultima_anexo: false, ultima_em: m.criada_em, nao_lidas: 0 });
      tocarChamada();
      tremerTela();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setChamando(false);
    }
  }

  function responder(m: MensagemChat) {
    if (editando) cancelarEdicao();
    setRespondendo(m);
    campo.current?.focus();
  }

  /** Clique na citação: rola até a mensagem original e pisca */
  function irParaMensagem(id: number) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return aviso('Essa mensagem é mais antiga. Role a conversa para cima para ver.');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setDestaque(id);
    setTimeout(() => setDestaque((d) => (d === id ? null : d)), 1800);
  }

  async function alternarSilencio() {
    if (!conversa) return;
    try {
      await chatApi.silenciar(canalId, !conversa.silenciado);
      atualizarConversa(canalId, { silenciado: !conversa.silenciado });
      aviso(conversa.silenciado ? 'Avisos desta conversa ligados.' : 'Conversa silenciada: sem som nem aviso.');
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  if (!conversa) {
    return conversas ? (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">Não encontramos esta conversa.</p>
        <p className="texto-suave">Ela pode ter sido arquivada ou você não participa dela.</p>
        <button className="btn-secundario" onClick={aoVoltar}>Voltar para as conversas</button>
      </div>
    ) : <Carregando />;
  }

  // áudio: só nas conversas privadas (diretas)
  const podeGravar = conversa.tipo === 'direto' && gravacaoSuportada();
  const outro = conversa.outro_usuario_id ? pessoas.get(conversa.outro_usuario_id) : null;
  const outroOnline = !!conversa.outro_usuario_id && online.has(conversa.outro_usuario_id);
  const subtitulo = conversa.tipo === 'direto'
    ? [outroOnline ? 'Online agora' : 'Offline', outro?.setor_nome, outro?.ramal && `Ramal ${outro.ramal}`].filter(Boolean).join(' · ')
    : conversa.descricao;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {editarGrupo && <GerenciarGrupos grupoInicial={canalId} aoFechar={() => setEditarGrupo(false)} aoAbrir={() => {}} />}
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900 md:px-5">
        <button className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden" onClick={aoVoltar} aria-label="Voltar para as conversas">
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </button>
        {conversa.tipo === 'direto' ? <Avatar id={conversa.outro_usuario_id ?? ''} nome={outro?.nome ?? '?'} online={outroOnline} /> : <IconeCanal c={conversa} />}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{nomeConversa(conversa)}</h2>
          <p className={`truncate text-[14px] ${outroOnline ? 'font-medium text-green-700 dark:text-green-400' : 'texto-suave'}`}>{subtitulo}</p>
        </div>
        {podeGerirCanais && (conversa.tipo === 'grupo' || conversa.tipo === 'geral') && (
          <button
            className="flex h-10 w-10 items-center justify-center rounded-xl texto-suave hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={() => setEditarGrupo(true)}
            aria-label="Editar canal ou grupo"
            title="Editar"
          >
            <Settings className="h-5 w-5" aria-hidden />
          </button>
        )}
        {conversa.tipo === 'direto' && conversa.pode_postar && (
          <button
            className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 font-semibold texto-suave hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            onClick={chamarAtencao}
            disabled={chamando}
            aria-label={`Chamar a atenção de ${outro?.nome ?? 'quem está na conversa'}: a tela da pessoa treme`}
            title="Chamar a atenção (treme a tela da outra pessoa)"
          >
            <Vibrate className="h-5 w-5" aria-hidden />
            <span className="hidden text-[14px] lg:inline">Chamar atenção</span>
          </button>
        )}
        {conversa.tipo === 'direto' && (
          <button
            className={`relative flex h-10 items-center gap-1.5 rounded-xl px-2.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 ${notasAbertas ? 'bg-slate-100 text-brand-700 dark:bg-slate-800 dark:text-brand-300' : 'texto-suave'}`}
            onClick={() => setNotasAbertas((a) => !a)}
            aria-expanded={notasAbertas}
            aria-label={`Notas desta conversa${notasPendentes ? `: ${notasPendentes} pendentes` : ''}`}
            title="Notas com alarme (só você vê)"
          >
            <StickyNote className="h-5 w-5" aria-hidden />
            <span className="hidden text-[14px] sm:inline">Notas</span>
            {notasPendentes > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white" aria-hidden>{notasPendentes}</span>
            )}
          </button>
        )}
        <button
          className="flex h-10 w-10 items-center justify-center rounded-xl texto-suave hover:bg-slate-100 dark:hover:bg-slate-800"
          onClick={alternarSilencio}
          aria-label={conversa.silenciado ? 'Ligar avisos desta conversa' : 'Silenciar esta conversa'}
          title={conversa.silenciado ? 'Silenciada' : 'Silenciar'}
        >
          {conversa.silenciado ? <BellOff className="h-5 w-5" aria-hidden /> : <Bell className="h-5 w-5" aria-hidden />}
        </button>
      </header>

      {notasAbertas && conversa.tipo === 'direto' && (
        <PainelNotas canalId={canalId} comQuem={outro?.nome ?? 'esta pessoa'} aoFechar={() => setNotasAbertas(false)} />
      )}
      <div className="relative min-h-0 flex-1">
        <div
          ref={rolagem}
          onScroll={aoRolar}
          className="h-full overflow-y-auto px-3 py-4 md:px-6"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); escolherAnexo(e.dataTransfer.files[0]); }}
          aria-label={`Mensagens de ${nomeConversa(conversa)}`}
          role="log"
          aria-live="polite"
        >
          {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
          {!msgs && !erro && <Carregando texto="Carregando mensagens…" />}
          {msgs && (
            <>
              {carregandoAntigas && <div className="flex justify-center py-2"><Girando /></div>}
              {fim && msgs.length > 0 && (
                <p className="pb-4 text-center text-[13px] texto-suave">Início da conversa</p>
              )}
              {msgs.length === 0 && (
                <div className="flex h-full flex-col items-center justify-center gap-2 py-16 text-center">
                  <p className="text-lg font-semibold">{conversa.tipo === 'direto' ? `Comece a conversa com ${outro?.nome.split(' ')[0] ?? 'seu colega'}` : 'Ninguém escreveu aqui ainda.'}</p>
                  <p className="texto-suave">{conversa.pode_postar ? 'Escreva sua mensagem lá embaixo e aperte Enter.' : ''}</p>
                </div>
              )}
              <ol className="flex flex-col">
                {msgs.map((m, i) => {
                  const ant = msgs[i - 1];
                  const novoDia = !ant || new Date(ant.criada_em).toDateString() !== new Date(m.criada_em).toDateString();
                  const agrupada = !novoDia && ant && !ant.chamada && ant.autor_id === m.autor_id && new Date(m.criada_em).getTime() - new Date(ant.criada_em).getTime() < 5 * 60_000;
                  const minha = m.autor_id === usuario?.id;
                  const autor = pessoas.get(m.autor_id ?? '');
                  const primeiraNaoLida = !minha && conversa && ant && ant.criada_em <= conversa.ultima_leitura && m.criada_em > conversa.ultima_leitura;
                  return (
                    <Fragment key={m.id}>
                      {novoDia && (
                        <li className="sticky top-0 z-10 my-3 flex justify-center" aria-label={rotuloDia(m.criada_em)}>
                          <span className="rounded-full bg-white px-3 py-1 text-[13px] font-semibold capitalize texto-suave shadow-sm dark:bg-slate-800">{rotuloDia(m.criada_em)}</span>
                        </li>
                      )}
                      {primeiraNaoLida && (
                        <li className="my-2 flex items-center gap-3 text-[13px] font-semibold text-brand-700 dark:text-brand-300">
                          <span className="h-px flex-1 bg-brand-600/40" /> Novas mensagens <span className="h-px flex-1 bg-brand-600/40" />
                        </li>
                      )}
                      {m.chamada ? (
                        <li id={`msg-${m.id}`} className="my-3 flex animate-surgir justify-center">
                          <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3.5 py-1.5 text-[14px] font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
                            <Vibrate className="h-4 w-4 shrink-0" aria-hidden />
                            {minha ? `Você chamou a atenção de ${outro?.nome.split(' ')[0] ?? 'quem está na conversa'}` : `${autor?.nome.split(' ')[0] ?? 'Ex-colaborador'} chamou a sua atenção`}
                            <time className="text-[12px] opacity-80" dateTime={m.criada_em}>{horaCurta(m.criada_em)}</time>
                          </span>
                        </li>
                      ) : (
                      <li id={`msg-${m.id}`} className={`group flex animate-surgir gap-2 rounded-xl transition-colors ${destaque === m.id ? 'bg-amber-100/70 dark:bg-amber-500/20' : ''} ${minha ? 'justify-end' : ''} ${agrupada ? 'mt-0.5' : 'mt-3'}`}>
                        {!minha && (
                          <span className="w-8 shrink-0">{!agrupada && <Avatar id={m.autor_id ?? '?'} nome={autor?.nome ?? '?'} tamanho="sm" />}</span>
                        )}
                        <div className={`flex max-w-[85%] items-end gap-1 md:max-w-[70%] ${minha ? 'flex-row-reverse' : ''}`}>
                          <div
                            className={`min-w-0 rounded-2xl px-3.5 py-2 ${
                              m.removida
                                ? 'border border-dashed border-slate-300 bg-transparent italic texto-suave dark:border-slate-600'
                                : minha
                                  ? 'bg-brand-600 text-white dark:bg-brand-700'
                                  : 'bg-white shadow-sm dark:bg-slate-800'
                            } ${minha && !agrupada ? 'rounded-tr-md' : ''} ${!minha && !agrupada ? 'rounded-tl-md' : ''}`}
                          >
                            {!minha && !agrupada && conversa.tipo !== 'direto' && (
                              <p className="mb-0.5 text-[13px] font-semibold text-brand-700 dark:text-brand-300">{autor?.nome ?? 'Ex-colaborador'}</p>
                            )}
                            {m.removida ? (
                              <p className="text-[15px]">Mensagem removida</p>
                            ) : (
                              <>
                                {m.resposta_a && <Citacao id={m.resposta_a} original={porId.get(m.resposta_a)} minha={minha} nomeAutor={nomeAutor} aoClicar={irParaMensagem} />}
                                <Anexo m={m} minha={minha} />
                                {m.texto && <p className="whitespace-pre-wrap break-words text-[16px] leading-snug"><TextoComLinks texto={m.texto} /></p>}
                              </>
                            )}
                            <p className={`mt-0.5 text-right text-[11px] ${minha && !m.removida ? 'text-white/80' : 'texto-suave'}`}>
                              {m.editada && !m.removida && <span title="O texto foi alterado depois de enviado">editada · </span>}
                              <time dateTime={m.criada_em}>{horaCurta(m.criada_em)}</time>
                            </p>
                          </div>
                          {!m.removida && (
                            <span className={`mb-1 flex shrink-0 items-center opacity-60 transition focus-within:opacity-100 group-hover:opacity-100 md:opacity-0 ${minha ? 'flex-row-reverse' : ''}`}>
                              {conversa.pode_postar && (
                                <button
                                  onClick={() => responder(m)}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg texto-suave hover:bg-slate-200 dark:hover:bg-slate-700"
                                  aria-label="Responder esta mensagem"
                                  title="Responder"
                                >
                                  <CornerUpLeft className="h-4 w-4" aria-hidden />
                                </button>
                              )}
                              {conversa.pode_postar && podeEditar(m, usuario?.id, agora) && (
                                <button
                                  onClick={() => editar(m)}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg texto-suave hover:bg-slate-200 dark:hover:bg-slate-700"
                                  aria-label="Editar mensagem (só nos primeiros 5 minutos)"
                                  title="Editar (só nos primeiros 5 minutos)"
                                >
                                  <Pencil className="h-4 w-4" aria-hidden />
                                </button>
                              )}
                            </span>
                          )}
                        </div>
                      </li>
                      )}
                    </Fragment>
                  );
                })}
              </ol>
            </>
          )}
        </div>
        {novasAbaixo && (
          <button
            onClick={() => { const el = rolagem.current!; el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); setNovasAbaixo(false); }}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 animate-surgir items-center gap-1 rounded-full bg-brand-600 px-4 py-2 text-[14px] font-semibold text-white shadow-lg dark:bg-brand-400 dark:text-slate-900"
          >
            <ArrowDown className="h-4 w-4" aria-hidden /> Novas mensagens
          </button>
        )}
      </div>

      {conversa.pode_postar ? (
        <form onSubmit={enviar} className="border-t border-slate-200 bg-white px-3 pb-2 pt-3 dark:border-slate-700 dark:bg-slate-900 md:px-5">
          {editando && (
            <div className="mb-2 flex items-start gap-2 rounded-xl border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-[14px] dark:bg-amber-900/30">
              <Pencil className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-200" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-amber-900 dark:text-amber-100">Editando a mensagem</span>
                <span className="line-clamp-2 block texto-suave">{resumoMensagem(editando)}</span>
              </span>
              <button type="button" className="rounded-lg p-1 hover:bg-amber-100 dark:hover:bg-slate-700" onClick={cancelarEdicao} aria-label="Cancelar edição" title="Cancelar (Esc)">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
          {respondendo && (
            <div className="mb-2 flex items-start gap-2 rounded-xl border-l-4 border-brand-600 bg-slate-100 px-3 py-2 text-[14px] dark:border-brand-300 dark:bg-slate-800">
              <CornerUpLeft className="mt-0.5 h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-brand-700 dark:text-brand-300">Respondendo a {nomeAutor(respondendo.autor_id)}</span>
                <span className="line-clamp-2 block texto-suave">{resumoMensagem(respondendo)}</span>
              </span>
              <button type="button" className="rounded-lg p-1 hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => setRespondendo(null)} aria-label="Cancelar resposta" title="Cancelar (Esc)">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
          {anexo && (
            <div className="mb-2 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-[14px] dark:bg-slate-800">
              <Paperclip className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{anexo.name}</span>
              <button type="button" className="rounded-lg p-1 hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => setAnexo(null)} aria-label="Remover anexo">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
          <div className="relative flex items-end gap-2">
            {emojisAbertos && <SeletorEmoji aoEscolher={inserirEmoji} aoFechar={() => setEmojisAbertos(false)} />}
            {gravador.estado === 'gravando' ? (
              <BarraGravando segundos={gravador.segundos} enviando={enviando} aoCancelar={() => gravador.parar(true)} aoEnviar={enviarAudio} />
            ) : (<>
            {!editando && <><input type="file" id={`anexo-chat-${canalId}`} className="sr-only" accept={ACEITA_ANEXO} onChange={(e) => { escolherAnexo(e.target.files?.[0]); e.target.value = ''; }} />
            <label htmlFor={`anexo-chat-${canalId}`} className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl texto-suave hover:bg-slate-100 dark:hover:bg-slate-800" title="Anexar imagem, PDF ou planilha Excel (até 10 MB)">
              <Paperclip className="h-5 w-5" aria-hidden />
              <span className="sr-only">Anexar imagem, PDF ou planilha</span>
            </label></>}
            <label htmlFor="campo-mensagem" className="sr-only">Escrever mensagem</label>
            <textarea
              id="campo-mensagem"
              ref={campo}
              rows={1}
              maxLength={4000}
              value={texto}
              onChange={(e) => { setTexto(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`; }}
              onKeyDown={aoTeclar}
              onPaste={(e) => {
                const img = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
                if (img) { e.preventDefault(); escolherAnexo(new File([img], `print-${Date.now()}.png`, { type: img.type })); }
              }}
              placeholder={conversa.tipo === 'direto' ? `Mensagem para ${outro?.nome.split(' ')[0] ?? ''}` : `Mensagem em ${nomeConversa(conversa)}`}
              className="campo max-h-40 min-h-[48px] flex-1 resize-none rounded-2xl py-3"
            />
            <BotaoEmoji aberto={emojisAbertos} aoClicar={() => setEmojisAbertos((a) => !a)} />
            {podeGravar && !editando && !texto.trim() && !anexo && !enviando ? (
              <BotaoMicrofone pedindo={gravador.estado === 'pedindo'} aoClicar={() => { setEmojisAbertos(false); gravador.iniciar(); }} />
            ) : (
              <button type="submit" className="btn-primario h-12 w-12 shrink-0 rounded-xl p-0" disabled={enviando || (!texto.trim() && !(editando ? editando.anexo_path : anexo))} aria-label={editando ? 'Salvar edição' : 'Enviar mensagem'} title={editando ? 'Salvar edição' : undefined}>
                {enviando ? <Girando /> : editando ? <Check className="h-5 w-5" aria-hidden /> : <SendHorizontal className="h-5 w-5" aria-hidden />}
              </button>
            )}
            </>)}
          </div>
          <p className="mt-1.5 flex items-center gap-1 px-1 text-[12px] texto-suave">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {gravador.estado === 'gravando'
              ? 'O áudio só é enviado quando você aperta Enviar. A lixeira descarta a gravação.'
              : editando ? 'Enter salva a edição; Esc cancela. Dá para editar até 5 minutos depois do envio.'
              : `Evite enviar documentos de clientes por aqui. Enter envia; Shift+Enter pula linha.${podeGravar ? ' O microfone grava um áudio.' : ''}`}
          </p>
        </form>
      ) : (
        <p className="border-t border-slate-200 bg-white px-5 py-4 text-center text-[15px] texto-suave dark:border-slate-700 dark:bg-slate-900">
          {conversa.somente_leitura
            ? conversa.tipo === 'grupo'
              ? 'Neste grupo, só os gestores enviam mensagens. Você recebe os avisos por aqui.'
              : `Só a Diretoria e os gestores publicam em ${nomeConversa(conversa)}. Para comentar, use o #geral.`
            : 'Você não pode enviar mensagens nesta conversa.'}
        </p>
      )}
    </div>
  );
}
