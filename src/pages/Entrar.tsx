import { Headphones } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Girando, MensagemErro, textoErro } from '../components/ui';
import { api } from '../lib/api';
import { USUARIOS } from '../lib/demo-dados';
import { useSessao } from '../lib/sessao';

const SETOR_DEMO: Record<string, string> = {
  'u-mariana': 'Colaboradora do Fiscal',
  'u-carlos': 'Colaborador do Fiscal',
  'u-rafael': 'T.I. interna (administrador)',
  'u-hw': 'Terceirizado de hardware',
};

function IconeMicrosoft() {
  return (
    <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden>
      <rect x="1" y="1" width="9" height="9" fill="#F25022" /><rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" /><rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

/** Botão "Entrar com a conta Microsoft": só aparece quando VITE_LOGIN_MICROSOFT=sim (depois de configurar o Azure) */
const COM_MICROSOFT = import.meta.env.VITE_LOGIN_MICROSOFT === 'sim';
/** "Esqueci minha senha" por e-mail: só quando VITE_RECUPERAR_SENHA_EMAIL=sim (depois de configurar o envio de e-mail).
 *  Sem isso, a tela orienta a pedir uma senha provisória à T.I. */
const RECUPERA_POR_EMAIL = import.meta.env.VITE_RECUPERAR_SENHA_EMAIL === 'sim';

export default function Entrar() {
  const { recarregar } = useSessao();
  const inicial = COM_MICROSOFT ? 'inicio' : 'email';
  const [modo, setModo] = useState<'inicio' | 'email' | 'recuperar' | 'recuperado' | 'pedir-ti'>(inicial);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => setErro(''), [modo]);

  async function executar(acao: () => Promise<void>) {
    setErro('');
    setEnviando(true);
    try {
      await acao();
      await recarregar();
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  async function aoEnviar(ev: FormEvent) {
    ev.preventDefault();
    if (!email.includes('@')) return setErro('Digite seu e-mail completo, por exemplo: nome@empresa.com.br');
    if (modo === 'recuperar') {
      await executar(async () => { await api.recuperarSenha(email); setModo('recuperado'); });
      return;
    }
    if (!senha && api.modo === 'supabase') return setErro('Digite sua senha.');
    await executar(() => api.entrarEmail(email, senha));
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md animate-surgir">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-suave dark:bg-brand-400 dark:text-slate-900">
            <Headphones className="h-7 w-7" aria-hidden />
          </span>
          <h1 className="text-3xl font-bold tracking-tight">Central de Ajuda T.I.</h1>
          <p className="texto-suave">Peça ajuda à T.I. em poucos segundos e acompanhe tudo por aqui.</p>
        </div>

        <div className="cartao flex flex-col gap-4 p-6">
          {erro && <MensagemErro erro={erro} />}

          {modo === 'inicio' && (
            <>
              <button className="btn-primario w-full text-lg" onClick={() => executar(api.entrarMicrosoft)} disabled={enviando}>
                {enviando ? <Girando /> : <span className="rounded bg-white p-0.5"><IconeMicrosoft /></span>}
                Entrar com a conta Microsoft
              </button>
              <button className="btn-fantasma" onClick={() => setModo('email')}>Entrar com e-mail e senha</button>
            </>
          )}

          {modo === 'recuperado' && (
            <>
              <p className="text-lg font-semibold">Pronto! Confira seu e-mail.</p>
              <p className="texto-suave">Se o endereço {email} estiver cadastrado, você vai receber um link para criar uma senha nova. Pode levar alguns minutos.</p>
              <button className="btn-secundario" onClick={() => setModo(inicial)}>Voltar para o início</button>
            </>
          )}

          {modo === 'pedir-ti' && (
            <>
              <p className="text-lg font-semibold">Esqueceu a senha?</p>
              <p className="texto-suave">Fale com a T.I. pelo ramal ou pessoalmente. Eles criam uma senha provisória para você, e no próximo acesso você escolhe uma senha nova.</p>
              <button className="btn-secundario" onClick={() => setModo('email')}>Voltar</button>
            </>
          )}

          {(modo === 'email' || modo === 'recuperar') && (
            <form onSubmit={aoEnviar} className="flex flex-col gap-4" noValidate>
              <div>
                <label className="rotulo" htmlFor="email">E-mail</label>
                <input id="email" type="email" autoComplete="email" className="campo" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com.br" autoFocus={api.modo !== 'demo'} />
              </div>
              {modo === 'email' && (
                <div>
                  <label className="rotulo" htmlFor="senha">Senha</label>
                  <input id="senha" type="password" autoComplete="current-password" className="campo" value={senha} onChange={(e) => setSenha(e.target.value)} />
                </div>
              )}
              <button type="submit" className="btn-primario" disabled={enviando}>
                {enviando && <Girando />}
                {modo === 'email' ? 'Entrar' : 'Enviar link para criar senha nova'}
              </button>
              <div className="flex flex-wrap justify-between gap-2">
                {(COM_MICROSOFT || modo === 'recuperar') && (
                  <button type="button" className="btn-fantasma" onClick={() => setModo(modo === 'recuperar' ? 'email' : 'inicio')}>Voltar</button>
                )}
                {modo === 'email' && (
                  <button type="button" className="btn-fantasma ml-auto" onClick={() => setModo(RECUPERA_POR_EMAIL || api.modo === 'demo' ? 'recuperar' : 'pedir-ti')}>Esqueci minha senha</button>
                )}
              </div>
            </form>
          )}
        </div>

        {api.modo === 'demo' && (
          <div className="cartao mt-6 p-6">
            <p className="font-semibold">Modo demonstração</p>
            <p className="mb-4 text-[15px] texto-suave">Escolha uma pessoa de exemplo para experimentar:</p>
            <div className="grid gap-2">
              {['u-mariana', 'u-carlos', 'u-rafael', 'u-hw'].map((id) => {
                const u = USUARIOS.find((x) => x.id === id)!;
                return (
                  <button key={id} className="btn-secundario justify-between text-left" onClick={() => executar(() => api.entrarEmail(u.email, ''))} disabled={enviando}>
                    <span>{u.nome}</span>
                    <span className="text-sm font-normal texto-suave">{SETOR_DEMO[id]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <p className="mt-6 text-center text-sm texto-suave">Problema para entrar? Ligue no ramal da T.I.</p>
      </div>
    </div>
  );
}
