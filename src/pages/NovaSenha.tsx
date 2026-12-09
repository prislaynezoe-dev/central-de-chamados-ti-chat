import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Girando, MensagemErro, textoErro } from '../components/ui';
import { api } from '../lib/api';
import { useAviso } from '../lib/aviso';

export default function NovaSenha() {
  const [senha, setSenha] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navegar = useNavigate();
  const aviso = useAviso();

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    if (senha.length < 8) return setErro('A senha precisa ter pelo menos 8 caracteres.');
    if (senha !== confirma) return setErro('As duas senhas não estão iguais. Digite de novo.');
    setEnviando(true);
    try {
      await api.definirNovaSenha(senha);
      aviso('Senha nova criada!');
      navegar('/');
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={aoEnviar} className="cartao flex w-full max-w-md flex-col gap-4 p-6" noValidate>
        <h1 className="text-2xl font-bold">Criar senha nova</h1>
        {erro && <MensagemErro erro={erro} />}
        <div>
          <label className="rotulo" htmlFor="s1">Senha nova (mínimo 8 caracteres)</label>
          <input id="s1" type="password" autoComplete="new-password" className="campo" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus />
        </div>
        <div>
          <label className="rotulo" htmlFor="s2">Repita a senha</label>
          <input id="s2" type="password" autoComplete="new-password" className="campo" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
        </div>
        <button className="btn-primario" disabled={enviando}>{enviando && <Girando />}Salvar senha</button>
      </form>
    </div>
  );
}
