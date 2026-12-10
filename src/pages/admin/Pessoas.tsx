import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Layout } from '../../components/Layout';
import { Carregando, MensagemErro, textoErro } from '../../components/ui';
import { api } from '../../lib/api';
import { useAviso } from '../../lib/aviso';
import type { Perfil, Setor, Usuario } from '../../lib/types';

/** Os 4 perfis que a empresa usa. "Diretoria e gestores" = colaborador que publica no #avisos. */
type PerfilTela = 'admin' | 'gestor' | 'ti' | 'colaborador';
const PERFIS: [PerfilTela, string][] = [['admin', 'Admin (acesso total)'], ['gestor', 'Diretoria e gestores'], ['ti', 'T.I.'], ['colaborador', 'Colaborador']];
const perfilTela = (u: Usuario): PerfilTela => (u.perfil === 'admin' ? 'admin' : u.perfil === 'atendente' ? 'ti' : u.gestor ? 'gestor' : 'colaborador');
const paraBanco = (p: PerfilTela): { perfil: Perfil; gestor: boolean } =>
  p === 'admin' ? { perfil: 'admin', gestor: false } : p === 'ti' ? { perfil: 'atendente', gestor: false } : { perfil: 'colaborador', gestor: p === 'gestor' };

export default function Pessoas() {
  const [pessoas, setPessoas] = useState<Usuario[] | null>(null);
  const [setores, setSetores] = useState<Setor[]>([]);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const aviso = useAviso();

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

  const q = busca.toLowerCase();
  const lista = (pessoas ?? []).filter((p) => `${p.nome} ${p.email} ${p.setor_nome ?? ''}`.toLowerCase().includes(q));

  return (
    <Layout largo>
      <h1 className="text-3xl font-bold tracking-tight">Pessoas</h1>
      <p className="mb-6 mt-1 texto-suave texto-corrido">Cada pessoa aparece aqui depois do primeiro acesso, já com os dados da planilha. Ajuste setor, ramal, equipamento e perfil quando precisar. Perfis: Admin tem acesso total; Diretoria e gestores publicam no #avisos; T.I. atende os chamados; Colaborador abre chamados e usa o chat.</p>
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" aria-hidden />
        <label htmlFor="busca-pessoas" className="sr-only">Buscar pessoa</label>
        <input id="busca-pessoas" className="campo pl-10" placeholder="Buscar por nome, e-mail ou setor" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
      {!pessoas && !erro && <Carregando />}
      {pessoas && (
        <div className="cartao overflow-x-auto p-2">
          <table className="w-full min-w-[1000px] text-left text-[15px]">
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
                      aria-label={`${u.nome} é moderador do chat`} title={u.perfil === 'admin' ? 'Administradores já moderam o chat' : undefined}
                      onChange={(e) => salvar(u, { pode_moderar: e.target.checked }, e.target.checked ? 'Agora pode moderar o chat.' : 'Não modera mais o chat.')} />
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={!!u.trocar_senha} aria-label={`${u.nome} precisa criar senha nova`}
                      onChange={(e) => salvar(u, { trocar_senha: e.target.checked }, e.target.checked ? 'No próximo acesso, a pessoa vai criar uma senha nova.' : 'Pedido de senha nova cancelado.')} />
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={u.ativo} aria-label={`${u.nome} ativo`} onChange={(e) => salvar(u, { ativo: e.target.checked }, e.target.checked ? 'Pessoa reativada.' : 'Pessoa desativada.')} />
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
