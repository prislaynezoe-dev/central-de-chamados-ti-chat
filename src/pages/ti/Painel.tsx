import { Download, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../../components/Layout';
import { Carregando, EstadoVazio, MensagemErro, SeloStatus, textoErro } from '../../components/ui';
import { api } from '../../lib/api';
import { useAviso } from '../../lib/aviso';
import { atrasado, minutosParaTexto, primeiroNome, PRIORIDADE, ROTULO_STATUS_TI, saudacao, textoPrazo, titulo } from '../../lib/formato';
import { useSessao } from '../../lib/sessao';
import type { Categoria, Chamado, Setor, Status, Usuario } from '../../lib/types';

type FiltroStatus = 'ativos' | 'todos' | Status | 'atrasados';
const PESO_PRIO = { alta: 0, media: 1, baixa: 2 } as const;

export default function Painel() {
  const { usuario } = useSessao();
  const [chamados, setChamados] = useState<Chamado[] | null>(null);
  const [equipe, setEquipe] = useState<Usuario[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [setores, setSetores] = useState<Setor[]>([]);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [fStatus, setFStatus] = useState<FiltroStatus>('ativos');
  const [fPrio, setFPrio] = useState('');
  const [fCat, setFCat] = useState('');
  const [fSetor, setFSetor] = useState('');
  const [fResp, setFResp] = useState('');
  const [agora, setAgora] = useState(Date.now());
  const aviso = useAviso();

  const carregar = useCallback(async () => {
    try {
      setChamados(await api.todosChamados());
      setAgora(Date.now());
      setErro('');
    } catch (e) {
      setErro(textoErro(e));
    }
  }, []);

  useEffect(() => {
    carregar();
    Promise.all([api.equipeTI(), api.categorias(), api.setores()]).then(([e, c, s]) => { setEquipe(e); setCategorias(c); setSetores(s); }).catch(() => {});
    const t = setInterval(carregar, 60_000); // atualiza sozinho a cada minuto
    return () => clearInterval(t);
  }, [carregar]);

  const ind = useMemo(() => {
    const cs = chamados ?? [];
    const hoje = new Date().toDateString();
    const resp = cs.filter((c) => c.primeira_resposta_em).map((c) => (new Date(c.primeira_resposta_em!).getTime() - new Date(c.criado_em).getTime()) / 60000);
    const res = cs.filter((c) => c.resolvido_em).map((c) => (new Date(c.resolvido_em!).getTime() - new Date(c.criado_em).getTime()) / 60000);
    const notas = cs.filter((c) => c.avaliacao).map((c) => c.avaliacao!);
    const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    return {
      abertos: cs.filter((c) => c.status === 'aberto').length,
      andamento: cs.filter((c) => c.status === 'em_atendimento' || c.status === 'aguardando').length,
      atrasados: cs.filter((c) => atrasado(c, agora)).length,
      hoje: cs.filter((c) => c.resolvido_em && new Date(c.resolvido_em).toDateString() === hoje).length,
      tResp: media(resp),
      tRes: media(res),
      satisf: media(notas),
      semResp: cs.filter((c) => c.status !== 'resolvido' && !c.responsavel_id).length,
    };
  }, [chamados, agora]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (chamados ?? [])
      .filter((c) => {
        if (fStatus === 'ativos' && c.status === 'resolvido') return false;
        if (fStatus === 'atrasados' && !atrasado(c, agora)) return false;
        if (!['ativos', 'todos', 'atrasados'].includes(fStatus) && c.status !== fStatus) return false;
        if (fPrio && c.prioridade !== fPrio) return false;
        if (fCat && String(c.categoria_id) !== fCat) return false;
        if (fSetor && c.solicitante_setor !== fSetor) return false;
        if (fResp === 'eu' && c.responsavel_id !== usuario?.id) return false;
        if (fResp === 'nenhum' && c.responsavel_id) return false;
        if (fResp && !['eu', 'nenhum'].includes(fResp) && c.responsavel_id !== fResp) return false;
        if (q && !`${c.protocolo} ${c.descricao} ${c.solicitante_nome} ${c.categoria_nome}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const atA = atrasado(a, agora) ? 0 : 1, atB = atrasado(b, agora) ? 0 : 1;
        if (a.status === 'resolvido' || b.status === 'resolvido') return b.criado_em.localeCompare(a.criado_em);
        return atA - atB || PESO_PRIO[a.prioridade] - PESO_PRIO[b.prioridade] || a.criado_em.localeCompare(b.criado_em);
      });
  }, [chamados, busca, fStatus, fPrio, fCat, fSetor, fResp, usuario, agora]);

  async function atribuir(c: Chamado, responsavel_id: string) {
    try {
      await api.alterarChamado(c.id, { responsavel_id: responsavel_id || null });
      aviso(responsavel_id ? `#${c.protocolo} atribuído a ${primeiroNome(equipe.find((u) => u.id === responsavel_id)?.nome ?? '')}.` : `#${c.protocolo} ficou sem responsável.`);
      carregar();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  function exportarCSV() {
    const cab = ['Protocolo', 'Aberto em', 'Solicitante', 'Setor', 'Categoria', 'Descrição', 'Urgência', 'Prioridade', 'Status', 'Responsável', 'Prazo', 'Resolvido em', 'Avaliação (1-3)'];
    const linhas = filtrados.map((c) => [c.protocolo, c.criado_em, c.solicitante_nome, c.solicitante_setor ?? '', c.categoria_nome, c.descricao, c.urgencia, c.prioridade, ROTULO_STATUS_TI[c.status], c.responsavel_nome ?? '', c.prazo_em ?? '', c.resolvido_em ?? '', c.avaliacao ?? '']);
    const csv = [cab, ...linhas].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `chamados-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  const atencao = ind.atrasados + ind.semResp;
  const kpis = [
    { rotulo: 'Abertos', valor: String(ind.abertos), cor: '', filtro: 'aberto' as FiltroStatus },
    { rotulo: 'Em andamento', valor: String(ind.andamento), cor: 'text-blue-800 dark:text-blue-200', filtro: 'em_atendimento' as FiltroStatus },
    { rotulo: 'Atrasados', valor: String(ind.atrasados), cor: ind.atrasados ? 'text-red-700 dark:text-red-300' : '', filtro: 'atrasados' as FiltroStatus },
    { rotulo: 'Resolvidos hoje', valor: String(ind.hoje), cor: 'text-green-800 dark:text-green-300', filtro: 'resolvido' as FiltroStatus },
    { rotulo: 'Tempo médio de resposta', valor: minutosParaTexto(ind.tResp), cor: '' },
    { rotulo: 'Tempo médio de resolução', valor: minutosParaTexto(ind.tRes), cor: '' },
    { rotulo: 'Satisfação média', valor: ind.satisf ? `${(((ind.satisf - 1) / 2) * 4 + 1).toFixed(1).replace('.', ',')} de 5` : '—', cor: '' },
  ];

  return (
    <Layout largo>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{saudacao()}, {usuario ? primeiroNome(usuario.nome) : ''}</h1>
          <p className="mt-1 texto-suave">
            {chamados ? (atencao ? `${atencao} ${atencao === 1 ? 'chamado precisa' : 'chamados precisam'} de atenção agora (atrasados ou sem responsável).` : 'Tudo em dia por aqui!') : ' '}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secundario" onClick={carregar}><RefreshCw className="h-5 w-5" aria-hidden /> Atualizar</button>
          <button className="btn-secundario" onClick={exportarCSV} disabled={!filtrados.length}><Download className="h-5 w-5" aria-hidden /> Exportar CSV</button>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {kpis.map((k) => {
          const conteudo = (
            <>
              <span className="block text-sm texto-suave">{k.rotulo}</span>
              <span className={`mt-1 block text-2xl font-bold ${k.cor}`}>{chamados ? k.valor : '…'}</span>
            </>
          );
          return k.filtro ? (
            <button key={k.rotulo} onClick={() => setFStatus(k.filtro!)} className={`cartao p-4 text-left transition hover:-translate-y-0.5 ${fStatus === k.filtro ? 'ring-2 ring-brand-600 dark:ring-brand-400' : ''}`} aria-pressed={fStatus === k.filtro}>
              {conteudo}
            </button>
          ) : (
            <div key={k.rotulo} className="cartao p-4">{conteudo}</div>
          );
        })}
      </div>

      <section className="cartao p-4 sm:p-5" aria-label="Fila de chamados">
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-[2_1_260px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" aria-hidden />
            <label htmlFor="busca" className="sr-only">Buscar chamado</label>
            <input id="busca" className="campo pl-10" placeholder="Buscar por protocolo, pessoa ou assunto" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <Filtro rotulo="Status" valor={fStatus} aoMudar={(v) => setFStatus(v as FiltroStatus)}
            opcoes={[['ativos', 'Não resolvidos'], ['atrasados', 'Atrasados'], ['aberto', 'Abertos'], ['em_atendimento', 'Em atendimento'], ['aguardando', 'Aguardando solicitante'], ['resolvido', 'Resolvidos'], ['todos', 'Todos']]} />
          <Filtro rotulo="Prioridade" valor={fPrio} aoMudar={setFPrio} opcoes={[['', 'Toda prioridade'], ['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']]} />
          <Filtro rotulo="Categoria" valor={fCat} aoMudar={setFCat} opcoes={[['', 'Toda categoria'], ...categorias.map((c) => [String(c.id), c.nome] as [string, string])]} />
          <Filtro rotulo="Setor" valor={fSetor} aoMudar={setFSetor} opcoes={[['', 'Todo setor'], ...setores.map((s) => [s.nome, s.nome] as [string, string])]} />
          <Filtro rotulo="Responsável" valor={fResp} aoMudar={setFResp} opcoes={[['', 'Qualquer responsável'], ['eu', 'Comigo'], ['nenhum', 'Sem responsável'], ...equipe.map((u) => [u.id, u.nome] as [string, string])]} />
        </div>

        {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
        {!chamados && !erro && <Carregando />}
        {chamados && filtrados.length === 0 && (
          <EstadoVazio titulo={fStatus === 'ativos' && !busca ? 'Fila zerada! Nenhum chamado pendente 🎉' : 'Nenhum chamado com esses filtros.'} texto={fStatus === 'ativos' && !busca ? undefined : 'Tente limpar a busca ou escolher outro filtro.'} />
        )}

        {filtrados.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-[15px]">
              <thead>
                <tr className="border-b border-slate-200 text-sm texto-suave dark:border-slate-700">
                  <th scope="col" className="px-3 py-2 font-semibold">Protocolo</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Assunto</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Solicitante</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Prioridade</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Responsável</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Prazo</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((c) => {
                  const at = atrasado(c, agora);
                  return (
                    <tr key={c.id} className={`border-b border-slate-100 transition hover:bg-slate-50 dark:border-slate-700/60 dark:hover:bg-slate-700/40 ${at ? 'bg-red-50/60 dark:bg-red-900/10' : ''}`}>
                      <td className="whitespace-nowrap px-3 py-3 texto-suave">#{c.protocolo}</td>
                      <td className="max-w-[340px] px-3 py-3">
                        <Link to={`/chamados/${c.id}`} className="font-semibold hover:text-brand-700 hover:underline dark:hover:text-brand-300">{titulo(c)}</Link>
                        <span className="block text-sm texto-suave">{c.categoria_nome}</span>
                      </td>
                      <td className="px-3 py-3">{c.solicitante_nome}<span className="block text-sm texto-suave">{c.solicitante_setor}</span></td>
                      <td className={`px-3 py-3 ${PRIORIDADE[c.prioridade].classe}`}>{PRIORIDADE[c.prioridade].rotulo}</td>
                      <td className="px-3 py-3"><SeloStatus status={c.status} visaoTI /></td>
                      <td className="px-3 py-3">
                        <label className="sr-only" htmlFor={`resp-${c.id}`}>Responsável por #{c.protocolo}</label>
                        <select id={`resp-${c.id}`} className="campo w-auto min-w-[170px] py-2 text-[15px]" value={c.responsavel_id ?? ''} onChange={(e) => atribuir(c, e.target.value)}>
                          <option value="">Sem responsável</option>
                          {equipe.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                        </select>
                      </td>
                      <td className={`whitespace-nowrap px-3 py-3 ${at ? 'font-semibold text-red-700 dark:text-red-300' : 'texto-suave'}`}>{textoPrazo(c, agora)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  );
}

function Filtro({ rotulo, valor, aoMudar, opcoes }: { rotulo: string; valor: string; aoMudar: (v: string) => void; opcoes: [string, string][] }) {
  return (
    <div className="flex-[1_1_160px]">
      <label className="sr-only" htmlFor={`f-${rotulo}`}>{rotulo}</label>
      <select id={`f-${rotulo}`} className={`campo py-3 text-[15px] ${valor && valor !== 'ativos' ? 'border-brand-600 dark:border-brand-400' : ''}`} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </div>
  );
}
