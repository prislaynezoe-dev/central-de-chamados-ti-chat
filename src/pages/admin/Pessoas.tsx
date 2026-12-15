import { Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Layout } from '../../components/Layout';
import { Carregando, MensagemErro, textoErro } from '../../components/ui';
import { api } from '../../lib/api';
import { useAviso } from '../../lib/aviso';
import { useSessao } from '../../lib/sessao';
import type { Perfil, Setor, Usuario } from '../../lib/types';

/** Os 4 perfis que a empresa usa. "Diretoria e gestores" = colaborador que publica no #avisos. */
type PerfilTela = 'ti' | 'gestor' | 'colaborador';
const PERFIS: [PerfilTela, string][] = [['ti', 'T.I. (acesso total)'], ['gestor', 'Diretoria e gestores'], ['colaborador', 'Colaborador']];
const perfilTela = (u: Usuario): PerfilTela => (u.perfil !== 'colaborador' ? 'ti' : u.gestor ? 'gestor' : 'colaborador');
const paraBanco = (p: PerfilTela): { perfil: Perfil; gestor: boolean } =>
  p === 'ti' ? { perfil: 'admin', gestor: false } : { perfil: 'colaborador', gestor: p === 'gestor' };

export default function Pessoas() {
  const [pessoas, setPessoas] = useState<Usuario[] | null>(null);
  const [setores, setSetores] = useState<Setor[]>([]);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const aviso = useAviso();
  const { usuario: eu } = useSessao();

  async function carregar() {
    try {
      const [p, s] = await Promise.all([api.usuarios(), api.setores()]);
      setPessoas(p);
      setSetores(s);
    } catch (e) {
      setErro(textoErro(e));
    }
  }
  useEffect(() => { carregar(); }, []);

  async function salvar(u: Usuario, dados: Parameters<typeof api.atualizarUsuario>[1], msg = 'Alteração salva.') {
    try {
      await api.atualizarUsuario(u.id, dados);
      aviso(msg);
      carregar();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  async function excluir(u: Usuario) {
    const ok = window.confirm(
      `Excluir ${u.nome} (${u.email}) de vez?\n\n` +
      '• O acesso ao ELO é apagado.\n• Os chamados que essa pessoa abriu continuam no histórico, como "Pessoa excluída" (sem nome, setor, ramal ou equipamento).\n• Chamados dela ainda abertos são encerrados automaticamente.\n• Mensagens e comentários dela ficam sem o nome.\n\n' +
      'Se a pessoa só saiu da empresa, prefira desmarcar "Ativo": o histórico fica guardado.\n\nEssa ação não pode ser desfeita.',
    );
    if (!ok) return;
    try {
      await api.excluirUsuario(u.email);
      aviso(`${u.nome} foi excluído(a).`);
      carregar();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  const q = busca.toLowerCase();
  const lista = (pessoas ?? []).filter((p) => `${p.nome} ${p.email} ${p.setor_nome ?? ''}`.toLowerCase().includes(q));

  return (
    <Layout largo>
      <h1 className="text-3xl font-bold tracking-tight">Pessoas</h1>
      <p className="mb-6 mt-1 texto-suave texto-corrido">Cada pessoa aparece aqui depois do primeiro acesso. Ajuste setor, ramal, equipamento e perfil quando precisar. Perfis: T.I. tem acesso total (chamados, pessoas, canais e grupos); Diretoria e gestores usam tudo normalmente e publicam no #avisos; Colaborador usa a Ajuda T.I., as conversas e os canais, sem publicar no #avisos.</p>
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" aria-hidden />
        <label htmlFor="busca-pessoas" className="sr-only">Buscar pessoa</label>
        <input id="busca-pessoas" className="campo pl-10" placeholder="Buscar por nome, e-mail ou setor" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
      {!pessoas && !erro && <Carregando />}
      {pessoas && (
        <div className="cartao overflow-x-auto p-2">
          <table className="w-full min-w-[1100px] text-left text-[15px]">
            <thead>
              <tr className="border-b border-slate-200 text-sm texto-suave dark:border-slate-700">
                <th scope="col" className="px-3 py-2">Pessoa</th>
                <th scope="col" className="px-3 py-2">Setor</th>
                <th scope="col" className="px-3 py-2">Ramal</th>
                <th scope="col" className="px-3 py-2">Equipamento</th>
                <th scope="col" className="px-3 py-2">Perfil</th>
                <th scope="col" className="px-3 py-2" title="Pode remover mensagens inadequadas no chat">Moderador do chat</th>
                <th scope="col" className="px-3 py-2" title="Depois de definir uma senha provisória no Supabase, marque para a pessoa criar uma senha nova ao entrar">Pedir senha nova</th>
                <th scope="col" className="px-3 py-2">Ativo</th>
                <th scope="col" className="px-3 py-2"><span className="sr-only">Excluir</span></th>
              </tr>
            </thead>
            <tbody>
              {lista.map((u) => (
                <tr key={u.id} className={`border-b border-slate-100 dark:border-slate-700/60 ${u.ativo ? '' : 'opacity-60'}`}>
                  <td className="px-3 py-2"><span className="font-semibold">{u.nome}</span><span className="block text-sm texto-suave">{u.email}</span></td>
                  <td className="px-3 py-2">
                    <label className="sr-only" htmlFor={`setor-${u.id}`}>Setor de {u.nome}</label>
                    <select id={`setor-${u.id}`} className="campo py-2" value={u.setor_id ?? ''} onChange={(e) => salvar(u, { setor_id: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">—</option>
                      {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <label className="sr-only" htmlFor={`ramal-${u.id}`}>Ramal de {u.nome}</label>
                    <input id={`ramal-${u.id}`} className="campo w-24 py-2" defaultValue={u.ramal ?? ''} onBlur={(e) => e.target.value !== (u.ramal ?? '') && salvar(u, { ramal: e.target.value || null })} />
                  </td>
                  <td className="px-3 py-2">
                    <label className="sr-only" htmlFor={`equip-${u.id}`}>Equipamento de {u.nome}</label>
                    <input id={`equip-${u.id}`} className="campo py-2" defaultValue={u.equipamento ?? ''} placeholder="Ex.: Desktop HP · PAT-0101" onBlur={(e) => e.target.value !== (u.equipamento ?? '') && salvar(u, { equipamento: e.target.value || null })} />
                  </td>
                  <td className="px-3 py-2">
                    <label className="sr-only" htmlFor={`perfil-${u.id}`}>Perfil de {u.nome}</label>
                    <select id={`perfil-${u.id}`} className="campo min-w-[13.5rem] py-2" value={perfilTela(u)} onChange={(e) => salvar(u, paraBanco(e.target.value as PerfilTela), 'Perfil alterado.')}>
                      {PERFIS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={!!u.pode_moderar || u.perfil === 'admin'} disabled={u.perfil === 'admin'}
                      aria-label={`${u.nome} é moderador do chat`} title={u.perfil === 'admin' ? 'A T.I. já modera o chat' : undefined}
                      onChange={(e) => salvar(u, { pode_moderar: e.target.checked }, e.target.checked ? 'Agora pode moderar o chat.' : 'Não modera mais o chat.')} />
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={!!u.trocar_senha} aria-label={`${u.nome} precisa criar senha nova`}
                      onChange={(e) => salvar(u, { trocar_senha: e.target.checked }, e.target.checked ? 'No próximo acesso, a pessoa vai criar uma senha nova.' : 'Pedido de senha nova cancelado.')} />
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={u.ativo} aria-label={`${u.nome} ativo`} onChange={(e) => salvar(u, { ativo: e.target.checked }, e.target.checked ? 'Pessoa reativada.' : 'Pessoa desativada.')} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    {u.id !== eu?.id && (
                      <button type="button" onClick={() => excluir(u)} title={`Excluir ${u.nome}`} aria-label={`Excluir ${u.nome}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40">
                        <Trash2 className="h-4 w-4" aria-hidden /> Excluir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}
