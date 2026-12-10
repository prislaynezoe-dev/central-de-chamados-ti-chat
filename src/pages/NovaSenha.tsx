import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Girando, MensagemErro, textoErro } from '../components/ui';
import { api } from '../lib/api';
import { useAviso } from '../lib/aviso';
import { useSessao } from '../lib/sessao';

export default function NovaSenha({ obrigatoria = false }: { obrigatoria?: boolean }) {
  const { usuario, recarregar } = useSessao();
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
      await recarregar();
      aviso('Senha nova salva! Use ela da próxima vez que entrar.');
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
        <h1 className="text-2xl font-bold">{obrigatoria ? 'Crie a sua senha' : usuario ? 'Trocar minha senha' : 'Criar senha nova'}</h1>
        {obrigatoria && (
          <p className="texto-suave texto-corrido">
            Olá{usuario ? `, ${usuario.nome.split(' ')[0]}` : ''}! Você entrou com uma senha provisória. Crie agora uma senha só sua para continuar.
          </p>
        )}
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
        {obrigatoria ? (
          <button type="button" className="btn-fantasma" onClick={async () => { await api.sair(); navegar('/'); }}>Sair</button>
        ) : usuario && (
          <button type="button" className="btn-fantasma" onClick={() => navegar(-1)}>Voltar</button>
        )}
      </form>
    </div>
  );
}
