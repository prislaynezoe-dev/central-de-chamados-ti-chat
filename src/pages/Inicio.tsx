import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { Carregando, EstadoVazio, IconeCategoria, MensagemErro, SeloStatus, textoErro } from '../components/ui';
import { api } from '../lib/api';
import { primeiroNome, relativo, titulo } from '../lib/formato';
import { useSessao } from '../lib/sessao';
import type { Chamado } from '../lib/types';

const PESO = { aguardando: 0, em_atendimento: 1, aberto: 2, resolvido: 3 } as const;

export default function Inicio() {
  const { usuario } = useSessao();
  const [chamados, setChamados] = useState<Chamado[] | null>(null);
  const [erro, setErro] = useState('');
  const [verResolvidos, setVerResolvidos] = useState(false);

  async function carregar() {
    setErro('');
    try {
      setChamados(await api.meusChamados());
    } catch (e) {
      setErro(textoErro(e));
    }
  }
  useEffect(() => { carregar(); }, []);

  const ativos = (chamados ?? []).filter((c) => c.status !== 'resolvido').sort((a, b) => PESO[a.status] - PESO[b.status]);
  const resolvidos = (chamados ?? []).filter((c) => c.status === 'resolvido');
  const precisaResposta = ativos.filter((c) => c.status === 'aguardando').length;

  return (
    <Layout>
      <section className="mb-6 animate-surgir">
        {usuario && (
          <p className="text-[15px] texto-suave">
            {[usuario.setor_nome, usuario.ramal && `Ramal ${usuario.ramal}`].filter(Boolean).join(' · ')}
          </p>
        )}
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Olá, {usuario ? primeiroNome(usuario.nome) : ''}!</h1>
        <p className="mt-1 text-lg texto-suave">Como podemos ajudar hoje?</p>
      </section>

      <Link
        to="/novo"
        className="mb-8 flex min-h-[64px] items-center justify-center gap-3 rounded-2xl bg-brand-600 px-6 py-5 text-xl font-semibold text-white shadow-[0_6px_16px_rgba(14,116,144,0.25)] transition hover:bg-brand-700 active:scale-[0.99] dark:bg-brand-400 dark:text-slate-900 dark:hover:bg-brand-300"
      >
        <Plus className="h-6 w-6" aria-hidden />
        Abrir novo chamado
      </Link>

      {precisaResposta > 0 && (
        <p className="mb-4 rounded-2xl bg-amber-100 px-4 py-3 font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-100" role="status">
          {precisaResposta === 1 ? 'A T.I. está esperando uma resposta sua em 1 chamado.' : `A T.I. está esperando uma resposta sua em ${precisaResposta} chamados.`}
        </p>
      )}

      <h2 className="mb-3 text-xl font-semibold">Meus chamados</h2>
      {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
      {!chamados && !erro && <Carregando />}
      {chamados && ativos.length === 0 && (
        <EstadoVazio titulo="Tudo certo por aqui! Nenhum chamado aberto 🎉" texto="Se algo der errado com o computador, internet ou sistemas, é só tocar no botão acima." />
      )}
      <ul className="flex flex-col gap-3">
        {ativos.map((c) => <ItemChamado key={c.id} c={c} />)}
      </ul>

      {resolvidos.length > 0 && (
        <div className="mt-8">
          <button className="btn-fantasma -ml-3" onClick={() => setVerResolvidos((v) => !v)} aria-expanded={verResolvidos}>
            {verResolvidos ? 'Esconder' : 'Ver'} chamados resolvidos ({resolvidos.length})
          </button>
          {verResolvidos && (
            <ul className="mt-3 flex flex-col gap-3">
              {resolvidos.map((c) => <ItemChamado key={c.id} c={c} />)}
            </ul>
          )}
        </div>
      )}
    </Layout>
  );
}

function ItemChamado({ c }: { c: Chamado }) {
  return (
    <li className="animate-surgir">
      <Link to={`/chamados/${c.id}`} className="cartao flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
        <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-slate-700 dark:text-brand-300 sm:flex">
          <IconeCategoria nome={c.categoria_icone} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="mb-1 flex flex-wrap items-center gap-2">
            <span className="text-sm texto-suave">#{c.protocolo}</span>
            <SeloStatus status={c.status} />
            {c.status === 'resolvido' && !c.avaliacao && <span className="text-sm font-semibold text-brand-700 dark:text-brand-300">Avalie!</span>}
          </span>
          <span className="block truncate text-[17px] font-semibold">{titulo(c)}</span>
          <span className="block text-sm texto-suave">Atualizado {relativo(c.atualizado_em)}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" aria-hidden />
      </Link>
    </li>
  );
}
