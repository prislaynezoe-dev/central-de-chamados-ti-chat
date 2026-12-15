import { CalendarOff, Clock, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Layout } from '../../components/Layout';
import { Carregando, IconeCategoria, MensagemErro, textoErro } from '../../components/ui';
import { api } from '../../lib/api';
import { useAviso } from '../../lib/aviso';
import { DIAS_SEMANA, horasPorDia, validarExpediente } from '../../lib/expediente';
import type { Categoria, Expediente, Feriado } from '../../lib/types';

const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dataLonga = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });

/** "12 h" → "12 h úteis (≈ 1,3 dia)" para a T.I. ter noção do prazo real */
function textoHoras(h: number, porDia: number, ativo: boolean) {
  if (!ativo || porDia <= 0) return `${h} h corridas`;
  const dias = h / porDia;
  if (dias < 1) return `${h} h úteis`;
  return `${h} h úteis (≈ ${dias.toFixed(1).replace('.', ',').replace(',0', '')} dia${dias >= 2 ? 's' : ''} de trabalho)`;
}

export default function Prazos() {
  const [exp, setExp] = useState<Expediente | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [feriados, setFeriados] = useState<Feriado[]>([]);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [novoFeriado, setNovoFeriado] = useState<Feriado>({ data: '', descricao: '' });
  const [verAnteriores, setVerAnteriores] = useState(false);
  const aviso = useAviso();

  async function carregar() {
    try {
      const [e, c, f] = await Promise.all([api.expediente(), api.categorias(), api.feriados()]);
      setExp(e); setCategorias(c); setFeriados(f); setErro('');
    } catch (e) {
      setErro(textoErro(e));
    }
  }
  useEffect(() => { carregar(); }, []);

  if (erro) return <Layout largo><MensagemErro erro={erro} aoTentarDeNovo={carregar} /></Layout>;
  if (!exp) return <Layout largo><Carregando /></Layout>;

  const problema = validarExpediente(exp);
  const porDia = horasPorDia(exp);
  const muda = (d: Partial<Expediente>) => setExp({ ...exp, ...d });
  const hoje = hojeIso();
  const proximos = feriados.filter((f) => f.data >= hoje);
  const anteriores = feriados.filter((f) => f.data < hoje);

  async function salvarExpediente() {
    if (!exp || problema) return;
    setSalvando(true);
    try {
      await api.salvarExpediente(exp);
      aviso('Horário comercial salvo. Vale para os chamados abertos a partir de agora.');
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setSalvando(false);
    }
  }

  async function salvarSla(c: Categoria, valor: string) {
    const horas = Math.round(Number(valor));
    if (!Number.isFinite(horas) || horas < 1 || horas > 720) {
      aviso('Use um número de horas entre 1 e 720.', 'erro');
      return;
    }
    if (horas === c.sla_horas) return;
    try {
      await api.alterarSlaCategoria(c.id, horas);
      setCategorias((lista) => lista.map((x) => (x.id === c.id ? { ...x, sla_horas: horas } : x)));
      aviso(`Prazo de ${c.nome} alterado para ${horas} h.`);
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  async function adicionarFeriado(e: FormEvent) {
    e.preventDefault();
    if (!novoFeriado.data) return;
    try {
      await api.adicionarFeriado({ data: novoFeriado.data, descricao: novoFeriado.descricao.trim() || 'Feriado' });
      setNovoFeriado({ data: '', descricao: '' });
      setFeriados(await api.feriados());
      aviso('Feriado incluído.');
    } catch (err) {
      aviso(textoErro(err), 'erro');
    }
  }

  async function removerFeriado(f: Feriado) {
    try {
      await api.removerFeriado(f.data);
      setFeriados((lista) => lista.filter((x) => x.data !== f.data));
      aviso('Feriado removido.');
    } catch (err) {
      aviso(textoErro(err), 'erro');
    }
  }

  return (
    <Layout largo>
      <h1 className="text-3xl font-bold tracking-tight">Prazos</h1>
      <p className="mb-6 mt-1 max-w-3xl texto-suave texto-corrido">
        Aqui a T.I. define quanto tempo tem para resolver cada chamado e em que horário esse relógio corre. Com o horário comercial ligado,
        o prazo não anda à noite, no fim de semana nem nos feriados. Enquanto o chamado está "Aguardando solicitante", o prazo fica pausado.
        As mudanças valem para os chamados abertos a partir de agora.
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ---------- Horário comercial ---------- */}
        <section className="cartao p-5" aria-labelledby="titulo-expediente">
          <h2 id="titulo-expediente" className="flex items-center gap-2 text-xl font-bold"><Clock className="h-5 w-5" aria-hidden /> Horário comercial</h2>

          <label className="mt-4 flex items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-brand-600" checked={exp.ativo} onChange={(e) => muda({ ativo: e.target.checked })} />
            <span>
              <span className="font-semibold">Contar o prazo só em horário comercial</span>
              <span className="block text-sm texto-suave">Desligado, o prazo corre 24 horas por dia, todos os dias.</span>
            </span>
          </label>

          <fieldset className={`mt-5 ${exp.ativo ? '' : 'pointer-events-none opacity-50'}`} disabled={!exp.ativo}>
            <legend className="rotulo">Dias de trabalho</legend>
            <div className="flex flex-wrap gap-2">
              {DIAS_SEMANA.map(([n, curto, longo]) => {
                const marcado = exp.dias.includes(n);
                return (
                  <label key={n} title={longo}
                    className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border-[1.5px] px-3 font-semibold ${marcado ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-slate-700 dark:text-brand-300' : 'border-slate-300 dark:border-slate-600'}`}>
                    <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={marcado}
                      onChange={(e) => muda({ dias: e.target.checked ? [...exp.dias, n].sort((a, b) => a - b) : exp.dias.filter((d) => d !== n) })} />
                    {curto}
                  </label>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="exp-inicio" className="rotulo">Início</label>
                <input id="exp-inicio" type="time" className="campo" value={exp.inicio} onChange={(e) => muda({ inicio: e.target.value })} />
              </div>
              <div>
                <label htmlFor="exp-fim" className="rotulo">Fim</label>
                <input id="exp-fim" type="time" className="campo" value={exp.fim} onChange={(e) => muda({ fim: e.target.value })} />
              </div>
            </div>

            <label className="mt-5 flex items-center gap-3 font-semibold">
              <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={!!exp.almoco_inicio}
                onChange={(e) => muda(e.target.checked ? { almoco_inicio: '12:00', almoco_fim: '13:00' } : { almoco_inicio: null, almoco_fim: null })} />
              Pausa de almoço (o prazo não corre)
            </label>
            {exp.almoco_inicio && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exp-alm-ini" className="rotulo">Almoço começa</label>
                  <input id="exp-alm-ini" type="time" className="campo" value={exp.almoco_inicio} onChange={(e) => muda({ almoco_inicio: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="exp-alm-fim" className="rotulo">Almoço termina</label>
                  <input id="exp-alm-fim" type="time" className="campo" value={exp.almoco_fim ?? ''} onChange={(e) => muda({ almoco_fim: e.target.value })} />
                </div>
              </div>
            )}
          </fieldset>

          {problema
            ? <p className="aviso-erro mt-5" role="alert">{problema}</p>
            : exp.ativo && <p className="mt-5 text-sm texto-suave">{String(porDia).replace('.', ',')} h de trabalho por dia. Horário de Brasília.</p>}

          <button type="button" className="btn-primario mt-5" onClick={salvarExpediente} disabled={salvando || !!problema}>
            {salvando ? 'Salvando…' : 'Salvar horário'}
          </button>
        </section>

        {/* ---------- Feriados ---------- */}
        <section className="cartao p-5" aria-labelledby="titulo-feriados">
          <h2 id="titulo-feriados" className="flex items-center gap-2 text-xl font-bold"><CalendarOff className="h-5 w-5" aria-hidden /> Feriados e folgas</h2>
          <p className="mt-1 text-sm texto-suave">Nesses dias o prazo não corre. Os feriados nacionais já vêm cadastrados; inclua os da cidade, do estado e as folgas da empresa.</p>

          <form onSubmit={adicionarFeriado} className="mt-4 flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="fer-data" className="rotulo">Data</label>
              <input id="fer-data" type="date" className="campo" required value={novoFeriado.data} onChange={(e) => setNovoFeriado({ ...novoFeriado, data: e.target.value })} />
            </div>
            <div className="min-w-[12rem] flex-1">
              <label htmlFor="fer-desc" className="rotulo">Descrição</label>
              <input id="fer-desc" className="campo" placeholder="Ex.: Aniversário da cidade" maxLength={80} value={novoFeriado.descricao} onChange={(e) => setNovoFeriado({ ...novoFeriado, descricao: e.target.value })} />
            </div>
            <button type="submit" className="btn-secundario" disabled={!novoFeriado.data}><Plus className="h-5 w-5" aria-hidden /> Incluir</button>
          </form>

          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-700/60">
            {proximos.length === 0 && <li className="py-3 texto-suave">Nenhum feriado futuro cadastrado.</li>}
            {(verAnteriores ? [...anteriores, ...proximos] : proximos).map((f) => (
              <li key={f.data} className={`flex items-center gap-3 py-2 ${f.data < hoje ? 'opacity-60' : ''}`}>
                <span className="w-40 shrink-0 font-semibold tabular-nums">{dataLonga(f.data)}</span>
                <span className="flex-1">{f.descricao}</span>
                <button type="button" onClick={() => removerFeriado(f)} aria-label={`Remover feriado ${f.descricao} (${dataLonga(f.data)})`} title="Remover"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {anteriores.length > 0 && (
            <button type="button" className="btn-fantasma mt-2" onClick={() => setVerAnteriores(!verAnteriores)}>
              {verAnteriores ? 'Esconder datas que já passaram' : `Ver ${anteriores.length} data${anteriores.length > 1 ? 's' : ''} que já passaram`}
            </button>
          )}
        </section>
      </div>

      {/* ---------- Prazo por categoria ---------- */}
      <section className="cartao mt-6 p-5" aria-labelledby="titulo-sla">
        <h2 id="titulo-sla" className="text-xl font-bold">Prazo por categoria</h2>
        <p className="mt-1 text-sm texto-suave">
          Informe o prazo para a prioridade <strong>média</strong> ("Atrapalha meu trabalho"). A prioridade alta ("Estou parado") recebe 1/4 desse tempo
          (no mínimo 1 h) e a baixa ("Consigo trabalhar"), o dobro.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[15px]">
            <thead>
              <tr className="border-b border-slate-200 text-sm texto-suave dark:border-slate-700">
                <th scope="col" className="px-3 py-2">Categoria</th>
                <th scope="col" className="px-3 py-2">Média (horas)</th>
                <th scope="col" className="px-3 py-2">Alta</th>
                <th scope="col" className="px-3 py-2">Baixa</th>
              </tr>
            </thead>
            <tbody>
              {categorias.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 dark:border-slate-700/60">
                  <td className="px-3 py-2"><span className="inline-flex items-center gap-2 font-semibold"><IconeCategoria nome={c.icone} /> {c.nome}</span></td>
                  <td className="px-3 py-2">
                    <label className="sr-only" htmlFor={`sla-${c.id}`}>Prazo em horas para {c.nome}</label>
                    <input id={`sla-${c.id}`} key={c.sla_horas} type="number" min={1} max={720} step={1} inputMode="numeric" className="campo w-28 py-2"
                      defaultValue={c.sla_horas} onBlur={(e) => salvarSla(c, e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
                    <span className="mt-1 block text-xs texto-suave">{textoHoras(c.sla_horas, porDia, exp.ativo)}</span>
                  </td>
                  <td className="px-3 py-2 texto-suave">{textoHoras(Math.max(1, Math.floor(c.sla_horas / 4)), porDia, exp.ativo)}</td>
                  <td className="px-3 py-2 texto-suave">{textoHoras(c.sla_horas * 2, porDia, exp.ativo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  );
}
