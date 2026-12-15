import { useEffect, useState, type FormEvent } from 'react';
import { LifeBuoy, Megaphone, MessagesSquare } from 'lucide-react';
import { MarcaComNome } from '../components/Marca';
import { SaudacaoLogin } from '../components/SaudacaoLogin';
import { Girando, MensagemErro, textoErro } from '../components/ui';
import { api } from '../lib/api';
import { USUARIOS } from '../lib/demo-dados';
import { useSessao } from '../lib/sessao';

const SETOR_DEMO: Record<string, string> = {
  'u-mariana': 'Colaboradora do Fiscal',
  'u-carlos': 'Colaborador do Fiscal',
  'u-rafael': 'T.I. (acesso total)',
  'u-hw': 'T.I. (acesso total)',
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
/** Subtítulo que muda com o período do dia (manhã, tarde, noite). Para o fixo, troque para false. */
const SUBTITULO_DINAMICO = true;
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

  // Volta do login Microsoft com erro (ex.: acesso bloqueado ou aguardando liberação)
  useEffect(() => {
    const p = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
    const desc = p.get('error_description');
    if (!desc) return;
    setErro(/banned/i.test(desc) ? 'Seu acesso ao ELO está desativado ou aguardando liberação. Fale com a T.I.' : desc);
    history.replaceState(null, '', location.pathname);
  }, []);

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
    <div className="grid min-h-screen bg-white dark:bg-slate-900 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      {/* Faixa da marca: no computador ocupa a lateral; no celular vira um cabeçalho */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-marinho px-7 py-8 text-white md:px-14 md:py-12">
        {/* Elos grandes ao fundo, como textura da marca */}
        {/* Marca d'água animada: os dois elos começam separados, se aproximam, se unem formando o elo e se separam de novo (loop) */}
        <svg className="pointer-events-none absolute -bottom-20 -right-56 h-[360px] w-[830px] opacity-[0.12] md:-bottom-16 md:-right-44 md:h-[500px] md:w-[1150px]" viewBox="-22 0 120 52" aria-hidden>
          <polygon className="elo-esquerdo" points="12,12 34,12 43,21 43,31 34,40 12,40 3,31 3,21" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinejoin="round" />
          <polygon className="elo-direito" points="42,12 64,12 73,21 73,31 64,40 42,40 33,31 33,21" fill="none" stroke="#22D3EE" strokeWidth="3.5" strokeLinejoin="round" />
        </svg>
        <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-brand-600/40 blur-3xl" aria-hidden />

        <div className="relative">
          <MarcaComNome negativo altura={56} className="-ml-2" />
        </div>

        <div className="relative mt-10 max-w-lg md:mt-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.22em] text-ciano-400">Central de Ajuda • Comunicação</p>
          <p role="heading" aria-level={2} className="mt-3 text-[30px] font-bold lowercase leading-[1.1] tracking-tight md:text-[46px]">
            Tudo o que conecta a equipe, <span className="text-ciano-400">num só lugar.</span>
          </p>
          <ul className="mt-7 flex flex-wrap gap-2.5" aria-label="O que o ELO faz">
            {[['SUPORTE DE T.I.', LifeBuoy], ['AVISOS', Megaphone], ['CHAT', MessagesSquare]].map(([t, I]) => {
              const Icone = I as typeof LifeBuoy;
              return (
                <li key={t as string} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-2 pl-3 pr-4 text-[13px] font-semibold tracking-[0.12em] md:text-[14px]">
                  <Icone className="h-4 w-4 text-ciano-400" aria-hidden />
                  {t as string}
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative mt-8 hidden text-[13px] text-white/50 md:block">Uso interno · acesso restrito aos colaboradores</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 md:px-10">
      <div className="w-full max-w-md animate-surgir">
        <SaudacaoLogin subtituloDinamico={SUBTITULO_DINAMICO} />
        <div className="mb-7" />

        <div className="flex flex-col gap-4">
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
              <p className="texto-suave texto-corrido">Se o endereço {email} estiver cadastrado, você vai receber um link para criar uma senha nova. Pode levar alguns minutos.</p>
              <button className="btn-secundario" onClick={() => setModo(inicial)}>Voltar para o início</button>
            </>
          )}

          {modo === 'pedir-ti' && (
            <>
              <p className="text-lg font-semibold">Esqueceu a senha?</p>
              <p className="texto-suave texto-corrido">Fale com a T.I. pelos ramais <strong className="text-tinta dark:text-slate-100">7704</strong> ou <strong className="text-tinta dark:text-slate-100">7710</strong>. Eles criam uma senha provisória e, no próximo acesso, você escolhe a sua.</p>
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
        <p className="mt-6 border-t border-slate-200 pt-4 text-[15px] texto-suave dark:border-slate-700">
          Problema para entrar? Ligue para a T.I. nos ramais <strong className="text-tinta dark:text-slate-100">7704</strong> ou <strong className="text-tinta dark:text-slate-100">7710</strong>.
        </p>
      </div>
      </main>
    </div>
  );
}
