import { ArrowLeft, Check, Paperclip, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArtigoAjuda } from '../components/ArtigoAjuda';
import { Layout } from '../components/Layout';
import { Carregando, Girando, IconeCategoria, MensagemErro, textoErro } from '../components/ui';
import { api } from '../lib/api';
import { useAviso } from '../lib/aviso';
import { URGENCIA } from '../lib/formato';
import { sugerirArtigos } from '../lib/sugestoes';
import type { Artigo, Categoria, Chamado, Urgencia } from '../lib/types';

const TIPOS_ACEITOS = 'image/png,image/jpeg,image/webp,image/gif,application/pdf';

export default function NovoChamado() {
  const [categorias, setCategorias] = useState<Categoria[] | null>(null);
  const [artigos, setArtigos] = useState<Artigo[]>([]);
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [descricao, setDescricao] = useState('');
  const [urgencia, setUrgencia] = useState<Urgencia | null>(null);
  const [anexo, setAnexo] = useState<File | null>(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [criado, setCriado] = useState<Chamado | null>(null);
  const textoRef = useRef<HTMLTextAreaElement>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const navegar = useNavigate();
  const aviso = useAviso();

  useEffect(() => {
    Promise.all([api.categorias(), api.artigos()])
      .then(([c, a]) => { setCategorias(c); setArtigos(a); })
      .catch((e) => setErro(textoErro(e)));
  }, []);

  useEffect(() => { if (categoria) textoRef.current?.focus(); }, [categoria]);

  const sugestoes = useMemo(
    () => (categoria ? sugerirArtigos(artigos, `${descricao} ${descricao.length < 4 ? categoria.nome : ''}`, categoria.id, 1) : []),
    [artigos, descricao, categoria],
  );

  function escolherArquivo(f: File | null | undefined) {
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) return setErro('O arquivo é grande demais. Envie uma imagem ou PDF de até 10 MB.');
    if (!TIPOS_ACEITOS.split(',').includes(f.type)) return setErro('Esse tipo de arquivo não é aceito. Envie uma imagem (print/foto) ou PDF.');
    setErro('');
    setAnexo(f);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (descricao.trim().length < 3) {
      setErro('Faltou contar o que aconteceu. Uma frase curta já ajuda!');
      textoRef.current?.focus();
      return;
    }
    if (!urgencia) return setErro('Escolha quão urgente é: assim a T.I. sabe o que atender primeiro.');
    setErro('');
    setEnviando(true);
    try {
      setCriado(await api.abrirChamado({ categoria_id: categoria!.id, descricao, urgencia, anexo }));
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  if (criado) {
    return (
      <Layout>
        <div className="cartao flex flex-col items-center gap-4 px-6 py-12 text-center animate-surgir">
          <span className="flex h-20 w-20 animate-check items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300">
            <Check className="h-10 w-10" strokeWidth={3} aria-hidden />
          </span>
          <h1 className="text-2xl font-bold" role="status">Recebemos seu pedido!</h1>
          <p className="text-lg">Protocolo <strong>#{criado.protocolo}</strong></p>
          <p className="max-w-sm texto-suave texto-corrido-centro">
            {criado.prioridade === 'alta'
              ? 'Como você está parado, seu pedido foi para o topo da fila.'
              : 'A T.I. vai olhar em breve. Você recebe um e-mail a cada novidade.'}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Link to={`/chamados/${criado.id}`} className="btn-primario">Acompanhar chamado</Link>
            <Link to="/" className="btn-secundario">Voltar ao início</Link>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mb-5 flex items-center gap-2">
        <button className="btn-fantasma -ml-3" onClick={() => (categoria ? setCategoria(null) : navegar('/'))}>
          <ArrowLeft className="h-5 w-5" aria-hidden /> Voltar
        </button>
      </div>
      <div className="mb-2 flex gap-1.5" aria-hidden>
        <span className="h-1.5 flex-1 rounded-full bg-brand-600 dark:bg-brand-400" />
        <span className={`h-1.5 flex-1 rounded-full ${categoria ? 'bg-brand-600 dark:bg-brand-400' : 'bg-slate-300 dark:bg-slate-700'}`} />
      </div>
      <p className="mb-1 text-[15px] texto-suave">Passo {categoria ? 2 : 1} de 2</p>

      {!categoria && (
        <section className="animate-surgir">
          <h1 className="mb-5 text-2xl font-bold">O que está acontecendo?</h1>
          {erro && <MensagemErro erro={erro} />}
          {!categorias && !erro && <Carregando />}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {categorias?.map((c) => (
              <button
                key={c.id}
                onClick={() => setCategoria(c)}
                className="group flex min-h-[120px] flex-col items-start gap-3 rounded-2xl border-[1.5px] border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-suave dark:border-slate-700 dark:bg-slate-800 dark:hover:border-brand-400"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-slate-700 dark:text-brand-300">
                  <IconeCategoria nome={c.icone} className="h-6 w-6" />
                </span>
                <span>
                  <span className="block font-semibold leading-tight">{c.nome}</span>
                  <span className="mt-1 hidden text-sm texto-suave sm:block">{c.descricao}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {categoria && (
        <form onSubmit={enviar} className="flex flex-col gap-6 animate-surgir" noValidate>
          <p className="flex items-center gap-2 text-[15px]">
            <IconeCategoria nome={categoria.icone} className="h-5 w-5 text-brand-700 dark:text-brand-300" />
            <span className="font-semibold">{categoria.nome}</span>
            <button type="button" className="link" onClick={() => setCategoria(null)}>trocar</button>
          </p>

          <div>
            <label htmlFor="descricao" className="rotulo text-lg">Descreva em poucas palavras</label>
            <textarea
              id="descricao"
              ref={textoRef}
              rows={3}
              maxLength={4000}
              className="campo resize-y"
              placeholder="Ex.: a impressora do Fiscal não imprime"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              onPaste={(e) => {
                const img = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
                if (img) { escolherArquivo(new File([img], `print-${Date.now()}.png`, { type: img.type })); aviso('Print colado como anexo!'); }
              }}
            />
            <p className="mt-1 text-sm texto-suave">Dica: você pode colar um print aqui com Ctrl+V.</p>
          </div>

          {sugestoes.map((a) => (
            <ArtigoAjuda key={a.id} artigo={a} aoResolver={() => { aviso('Que bom que deu certo!'); navegar('/'); }} />
          ))}

          <div>
            <input ref={arquivoRef} type="file" accept={TIPOS_ACEITOS} className="sr-only" id="anexo" onChange={(e) => escolherArquivo(e.target.files?.[0])} />
            {anexo ? (
              <div className="flex items-center gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                <Paperclip className="h-5 w-5 text-brand-700 dark:text-brand-300" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{anexo.name}</span>
                <button type="button" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => setAnexo(null)} aria-label="Remover anexo">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>
            ) : (
              <label htmlFor="anexo" className="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-dashed border-slate-400 px-4 py-3 font-semibold text-brand-700 transition hover:bg-white dark:border-slate-500 dark:text-brand-300 dark:hover:bg-slate-800">
                <Paperclip className="h-5 w-5" aria-hidden /> Anexar print ou foto (opcional)
              </label>
            )}
          </div>

          <fieldset>
            <legend className="rotulo text-lg">Quão urgente é?</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(URGENCIA) as Urgencia[]).map((u) => (
                <label
                  key={u}
                  className={`flex min-h-[64px] cursor-pointer flex-col justify-center rounded-xl border-2 px-4 py-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600 ${
                    urgencia === u
                      ? u === 'parado'
                        ? 'border-red-600 bg-red-50 dark:bg-red-900/30'
                        : 'border-brand-600 bg-brand-50 dark:border-brand-400 dark:bg-slate-800'
                      : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <input type="radio" name="urgencia" value={u} className="sr-only" checked={urgencia === u} onChange={() => setUrgencia(u)} />
                  <span className="font-semibold">{URGENCIA[u].rotulo}</span>
                  <span className="text-sm texto-suave">{URGENCIA[u].ajuda}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {erro && <MensagemErro erro={erro} />}

          <button type="submit" className="btn-primario min-h-[56px] text-lg" disabled={enviando}>
            {enviando ? <><Girando /> Enviando…</> : 'Enviar chamado'}
          </button>
        </form>
      )}
    </Layout>
  );
}
