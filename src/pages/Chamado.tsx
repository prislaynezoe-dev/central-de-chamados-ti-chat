import { ArrowLeft, Clock, Monitor, Paperclip, Phone, UserRound } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Avaliacao } from '../components/Avaliacao';
import { Conversa } from '../components/Conversa';
import { Layout } from '../components/Layout';
import { LinhaDoTempo } from '../components/LinhaDoTempo';
import { Carregando, Girando, IconeCategoria, MensagemErro, SeloStatus, textoErro } from '../components/ui';
import { ehPlanilha } from '../lib/anexos';
import { api } from '../lib/api';
import { useAviso } from '../lib/aviso';
import { atrasado, dataHora, PRIORIDADE, proximoPasso, ROTULO_STATUS_TI, ORDEM_STATUS, textoPrazo, URGENCIA } from '../lib/formato';
import { useSessao } from '../lib/sessao';
import type { DetalheChamado, Prioridade, Status, Usuario } from '../lib/types';

export default function Chamado() {
  const { id } = useParams();
  const { usuario, ehTI } = useSessao();
  const [d, setD] = useState<DetalheChamado | null>(null);
  const [erro, setErro] = useState('');
  const [reabrindo, setReabrindo] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setD(await api.chamado(Number(id)));
      setErro('');
    } catch (e) {
      setErro(textoErro(e));
    }
  }, [id]);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro && !d) {
    return (
      <Layout>
        <MensagemErro erro={erro} aoTentarDeNovo={carregar} />
        <Link to="/" className="btn-secundario mt-4">Voltar ao início</Link>
      </Layout>
    );
  }
  if (!d) return <Layout><Carregando /></Layout>;

  const c = d.chamado;
  const souSolicitante = usuario?.id === c.solicitante_id;
  const visaoTI = ehTI && !souSolicitante;

  return (
    <Layout largo={visaoTI}>
      <Link to={visaoTI ? '/ti' : ehTI ? '/meus' : '/'} className="btn-fantasma -ml-3 mb-3">
        <ArrowLeft className="h-5 w-5" aria-hidden /> {visaoTI ? 'Voltar para a fila' : 'Meus chamados'}
      </Link>

      <div className={visaoTI ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]' : ''}>
        <div className="flex min-w-0 flex-col gap-5">
          <header className="animate-surgir">
            <p className="mb-2 flex flex-wrap items-center gap-2 text-[15px] texto-suave">
              <span>#{c.protocolo}</span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1"><IconeCategoria nome={c.categoria_icone} className="h-4 w-4" /> {c.categoria_nome}</span>
              <SeloStatus status={c.status} visaoTI={visaoTI} />
              {visaoTI && atrasado(c) && <SeloStatus status={c.status} atrasado />}
            </p>
            <h1 className="whitespace-pre-wrap break-words text-2xl font-bold">{c.descricao}</h1>
            <p className="mt-2 text-[15px] texto-suave">
              Aberto {dataHora(c.criado_em).toLowerCase()}{visaoTI ? ` por ${c.solicitante_nome}` : ''} · {URGENCIA[c.urgencia].rotulo}
            </p>
            {c.anexo_url && (
              <a href={c.anexo_url} target="_blank" rel="noreferrer" className="link mt-2 inline-flex items-center gap-1">
                <Paperclip className="h-4 w-4" aria-hidden /> {ehPlanilha(c.anexo_url.split('?')[0]) ? 'Baixar planilha' : 'Ver anexo'}
              </a>
            )}
          </header>

          {!visaoTI && (
            <>
              <p className={`rounded-2xl px-4 py-3 font-medium ${c.status === 'aguardando' ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100' : 'bg-brand-50 text-brand-800 dark:bg-slate-800 dark:text-brand-300'}`} role="status">
                <span className="font-semibold">Próximo passo: </span>{proximoPasso(c)}
              </p>
              <div className="cartao p-5"><LinhaDoTempo chamado={c} eventos={d.eventos} /></div>
            </>
          )}

          {!visaoTI && c.status === 'resolvido' && !c.avaliacao && !reabrindo && (
            <Avaliacao chamadoId={c.id} aoAvaliar={carregar} aoReabrir={() => setReabrindo(true)} />
          )}
          {!visaoTI && c.status === 'resolvido' && (c.avaliacao || reabrindo) && (
            <Reabrir chamadoId={c.id} iniciarAberto={reabrindo} aoReabrir={() => { setReabrindo(false); carregar(); }} />
          )}

          <Conversa
            chamadoId={c.id}
            comentarios={d.comentarios}
            visaoTI={visaoTI}
            souSolicitante={souSolicitante}
            aguardandoResposta={c.status === 'aguardando'}
            categoriaId={c.categoria_id}
            nomeSolicitante={c.solicitante_nome}
            aoEnviar={carregar}
          />
        </div>

        {visaoTI && <PainelLateralTI detalhe={d} aoAlterar={carregar} />}
      </div>
    </Layout>
  );
}

function Reabrir({ chamadoId, iniciarAberto, aoReabrir }: { chamadoId: number; iniciarAberto: boolean; aoReabrir: () => void }) {
  const [aberto, setAberto] = useState(iniciarAberto);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const aviso = useAviso();
  if (!aberto) {
    return <p className="texto-suave">O problema voltou? <button className="link" onClick={() => setAberto(true)}>Reabrir chamado</button></p>;
  }
  return (
    <div className="cartao flex flex-col gap-3 p-5 animate-surgir">
      <label htmlFor="motivo" className="font-semibold">O que continua acontecendo?</label>
      <textarea id="motivo" rows={2} className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
      {erro && <MensagemErro erro={erro} />}
      <div className="flex gap-2">
        <button className="btn-primario" disabled={enviando} onClick={async () => {
          setEnviando(true);
          try { await api.reabrir(chamadoId, motivo); aviso('Chamado reaberto. A T.I. já foi avisada.'); aoReabrir(); }
          catch (e) { setErro(textoErro(e)); }
          finally { setEnviando(false); }
        }}>{enviando && <Girando />}Reabrir</button>
        <button className="btn-fantasma" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </div>
  );
}

function PainelLateralTI({ detalhe, aoAlterar }: { detalhe: DetalheChamado; aoAlterar: () => void }) {
  const c = detalhe.chamado;
  const { usuario } = useSessao();
  const [equipe, setEquipe] = useState<Usuario[]>([]);
  const [salvando, setSalvando] = useState('');
  const aviso = useAviso();

  useEffect(() => { api.equipeTI().then(setEquipe).catch(() => {}); }, []);

  async function alterar(rotulo: string, dados: { status?: Status; responsavel_id?: string | null; prioridade?: Prioridade }, msg: string) {
    setSalvando(rotulo);
    try {
      await api.alterarChamado(c.id, dados);
      aviso(msg);
      aoAlterar();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setSalvando('');
    }
  }

  const acoes: { rotulo: string; visivel: boolean; dados: { status?: Status; responsavel_id?: string }; msg: string; primaria?: boolean }[] = [
    { rotulo: 'Assumir e começar', visivel: c.status === 'aberto', dados: { status: 'em_atendimento', responsavel_id: c.responsavel_id ?? usuario!.id }, msg: 'Chamado em atendimento. O solicitante foi avisado.', primaria: true },
    { rotulo: 'Marcar como resolvido', visivel: c.status !== 'resolvido', dados: { status: 'resolvido' }, msg: 'Chamado resolvido! O solicitante vai poder avaliar.', primaria: c.status !== 'aberto' },
    { rotulo: 'Pedir informação ao solicitante', visivel: c.status === 'em_atendimento', dados: { status: 'aguardando' }, msg: 'Status: aguardando solicitante. Escreva a pergunta na conversa.' },
  ];

  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start" aria-label="Detalhes para a T.I.">
      <div className="cartao flex flex-col gap-2 p-5">
        {acoes.filter((a) => a.visivel).map((a) => (
          <button key={a.rotulo} className={a.primaria ? 'btn-primario' : 'btn-secundario'} disabled={!!salvando} onClick={() => alterar(a.rotulo, a.dados, a.msg)}>
            {salvando === a.rotulo && <Girando />}{a.rotulo}
          </button>
        ))}
        {c.status === 'resolvido' && (
          <p className="text-[15px] texto-suave">
            {c.avaliacao ? `Avaliação: ${['', '😞 Ruim', '😐 Mais ou menos', '🙂 Bom'][c.avaliacao]}` : 'Aguardando avaliação do solicitante.'}
            {c.avaliacao_comentario && <span className="mt-1 block italic">“{c.avaliacao_comentario}”</span>}
          </p>
        )}
      </div>

      <div className="cartao flex flex-col gap-4 p-5">
        <Campo rotulo="Status" id="sel-status">
          <select id="sel-status" className="campo" value={c.status} disabled={!!salvando}
            onChange={(e) => alterar('status', { status: e.target.value as Status }, 'Status atualizado.')}>
            {ORDEM_STATUS.map((s) => <option key={s} value={s}>{ROTULO_STATUS_TI[s]}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Responsável" id="sel-resp">
          <select id="sel-resp" className="campo" value={c.responsavel_id ?? ''} disabled={!!salvando}
            onChange={(e) => alterar('resp', { responsavel_id: e.target.value || null }, 'Responsável atualizado.')}>
            <option value="">Sem responsável</option>
            {equipe.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Prioridade" id="sel-prio">
          <select id="sel-prio" className="campo" value={c.prioridade} disabled={!!salvando}
            onChange={(e) => alterar('prio', { prioridade: e.target.value as Prioridade }, 'Prioridade atualizada.')}>
            {(Object.keys(PRIORIDADE) as Prioridade[]).map((p) => <option key={p} value={p}>{PRIORIDADE[p].rotulo}</option>)}
          </select>
        </Campo>
        <p className={`flex items-center gap-2 text-[15px] font-semibold ${atrasado(c) ? 'text-red-700 dark:text-red-300' : 'texto-suave'}`}>
          <Clock className="h-4 w-4" aria-hidden /> {textoPrazo(c)}
        </p>
      </div>

      <div className="cartao flex flex-col gap-2 p-5 text-[15px]">
        <p className="font-semibold">Solicitante</p>
        <p className="flex items-center gap-2"><UserRound className="h-4 w-4 texto-suave" aria-hidden /> {c.solicitante_nome}{c.solicitante_setor ? ` · ${c.solicitante_setor}` : ''}</p>
        {c.solicitante_ramal && <p className="flex items-center gap-2"><Phone className="h-4 w-4 texto-suave" aria-hidden /> Ramal {c.solicitante_ramal}</p>}
        {c.solicitante_equipamento && <p className="flex items-center gap-2"><Monitor className="h-4 w-4 texto-suave" aria-hidden /> {c.solicitante_equipamento}</p>}
      </div>

      <details className="cartao p-5 text-[15px]">
        <summary className="cursor-pointer font-semibold">Histórico</summary>
        <ul className="mt-3 flex flex-col gap-2">
          {detalhe.eventos.map((e) => (
            <li key={e.id} className="texto-suave">
              <span className="font-medium text-tinta dark:text-slate-100">{dataHora(e.criado_em)}</span> · {descreverEvento(e.tipo, e.para)}{e.autor_nome ? ` (${e.autor_nome})` : ''}
            </li>
          ))}
        </ul>
      </details>
    </aside>
  );
}

function descreverEvento(tipo: string, para: string | null) {
  switch (tipo) {
    case 'criado': return 'Chamado aberto';
    case 'status': return `Status: ${ROTULO_STATUS_TI[para as Status] ?? para}`;
    case 'responsavel': return para ? 'Responsável alterado' : 'Responsável removido';
    case 'prioridade': return `Prioridade: ${PRIORIDADE[para as Prioridade]?.rotulo ?? para}`;
    case 'avaliado': return 'Atendimento avaliado';
    default: return tipo;
  }
}

function Campo({ rotulo, id, children }: { rotulo: string; id: string; children: React.ReactNode }) {
  return <div><label htmlFor={id} className="mb-1 block text-sm font-semibold texto-suave">{rotulo}</label>{children}</div>;
}
