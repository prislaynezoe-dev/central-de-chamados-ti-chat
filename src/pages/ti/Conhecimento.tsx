import { BookOpen, Eye, EyeOff, FlaskConical, MessageSquareText, Plus, Presentation, Save, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArtigoAjuda } from '../../components/ArtigoAjuda';
import { Layout } from '../../components/Layout';
import { Carregando, EstadoVazio, Girando, IconeCategoria, MensagemErro, textoErro } from '../../components/ui';
import { api } from '../../lib/api';
import { useAviso } from '../../lib/aviso';
import { dataHora } from '../../lib/formato';
import { sugerirArtigos } from '../../lib/sugestoes';
import { AbaMateriais } from './AbaMateriais';
import type { Artigo, Categoria, Material, NovaRespostaPronta, NovoArtigo, RespostaPronta } from '../../lib/types';

/* Base de conhecimento (só T.I.)
   - Artigos de ajuda: aparecem como sugestão quando o colaborador descreve o problema ao abrir chamado.
   - Materiais: manuais, apresentações e vídeos que todos veem na tela (só a T.I. baixa).
   - Respostas prontas: textos que a T.I. insere na conversa do chamado com um clique. */

type Aba = 'artigos' | 'respostas' | 'materiais';

const ARTIGO_VAZIO: NovoArtigo = { titulo: '', resumo: '', conteudo: '', categoria_id: null, palavras_chave: '', publicado: true };
const RESPOSTA_VAZIA: NovaRespostaPronta = { titulo: '', texto: '', categoria_id: null, ativo: true };

const sem = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function Conhecimento() {
  const [aba, setAba] = useState<Aba>('artigos');
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [artigos, setArtigos] = useState<Artigo[] | null>(null);
  const [respostas, setRespostas] = useState<RespostaPronta[] | null>(null);
  const [materiais, setMateriais] = useState<Material[] | null>(null);
  const [erro, setErro] = useState('');

  async function carregar() {
    setErro('');
    try {
      const [c, a, r, m] = await Promise.all([api.categorias(), api.todosArtigos(), api.respostasProntas(), api.materiais()]);
      setCategorias(c);
      setArtigos(a);
      setRespostas(r);
      setMateriais(m);
    } catch (e) {
      setErro(textoErro(e));
    }
  }
  useEffect(() => { carregar(); }, []);

  const nomeCategoria = (id: number | null) => (id ? categorias.find((c) => c.id === id)?.nome ?? '—' : 'Qualquer categoria');

  const abaBotao = (a: Aba, rotulo: string, n: number | undefined, Icone: typeof BookOpen) => (
    <button type="button" role="tab" aria-selected={aba === a} onClick={() => setAba(a)}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition ${
        aba === a ? 'bg-brand-600 text-white dark:bg-brand-400 dark:text-slate-900' : 'texto-suave hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
      <Icone className="h-5 w-5" aria-hidden /> {rotulo}{n !== undefined && <span className="opacity-80">({n})</span>}
    </button>
  );

  return (
    <Layout largo>
      <h1 className="text-3xl font-bold tracking-tight">Base de conhecimento</h1>
      <p className="mb-5 mt-1 max-w-3xl texto-suave texto-corrido">
        Os <strong>artigos de ajuda</strong> aparecem sozinhos para o colaborador enquanto ele descreve o problema ao abrir um chamado.
        Se o artigo resolver, o chamado nem chega a ser aberto. As <strong>respostas prontas</strong> ficam disponíveis na conversa de cada chamado.
        Os <strong>materiais</strong> são manuais e vídeos que todos abrem na tela.
      </p>
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="O que editar">
        {abaBotao('artigos', 'Artigos de ajuda', artigos?.length, BookOpen)}
        {abaBotao('respostas', 'Respostas prontas', respostas?.length, MessageSquareText)}
        {abaBotao('materiais', 'Materiais', materiais?.length, Presentation)}
      </div>
      {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
      {!erro && (!artigos || !respostas || !materiais) && <Carregando />}
      {artigos && respostas && aba === 'artigos' && (
        <AbaArtigos artigos={artigos} categorias={categorias} nomeCategoria={nomeCategoria} aoMudar={carregar} />
      )}
      {artigos && respostas && aba === 'respostas' && (
        <AbaRespostas respostas={respostas} categorias={categorias} nomeCategoria={nomeCategoria} aoMudar={carregar} />
      )}
      {materiais && aba === 'materiais' && <AbaMateriais materiais={materiais} aoMudar={carregar} />}
    </Layout>
  );
}

/* ------------------------------------------------------------------ */
/* Artigos                                                             */
/* ------------------------------------------------------------------ */

interface PropsAba {
  categorias: Categoria[];
  nomeCategoria: (id: number | null) => string;
  aoMudar: () => Promise<void>;
}

function AbaArtigos({ artigos, categorias, nomeCategoria, aoMudar }: PropsAba & { artigos: Artigo[] }) {
  const [busca, setBusca] = useState('');
  const [fCat, setFCat] = useState('');
  const [editando, setEditando] = useState<NovoArtigo | null>(null);

  const q = sem(busca);
  const lista = artigos
    .filter((a) => (!fCat || String(a.categoria_id ?? '') === fCat) && sem(`${a.titulo} ${a.resumo} ${a.palavras_chave}`).includes(q))
    .sort((x, y) => Number(y.publicado !== false) - Number(x.publicado !== false) || x.titulo.localeCompare(y.titulo));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <section aria-label="Lista de artigos" className={editando ? 'hidden lg:block' : ''}>
        <div className="mb-3 flex flex-wrap gap-2 [&>select]:min-w-0 [&>select]:flex-1 sm:[&>select]:flex-none">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" aria-hidden />
            <label htmlFor="busca-artigo" className="sr-only">Buscar artigo</label>
            <input id="busca-artigo" className="campo pl-10" placeholder="Buscar artigo" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <label htmlFor="filtro-cat-artigo" className="sr-only">Categoria</label>
          <select id="filtro-cat-artigo" className="campo w-auto" value={fCat} onChange={(e) => setFCat(e.target.value)}>
            <option value="">Toda categoria</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <button type="button" className="btn-primario" onClick={() => setEditando({ ...ARTIGO_VAZIO })}>
            <Plus className="h-5 w-5" aria-hidden /> Novo artigo
          </button>
        </div>
        {lista.length === 0 ? (
          <EstadoVazio titulo={artigos.length ? 'Nenhum artigo encontrado.' : 'Ainda não há artigos.'}
            texto={artigos.length ? 'Tente outra busca ou outra categoria.' : 'Comece pelos problemas que mais viram chamado: Wi-Fi, impressora, senha.'} />
        ) : (
          <ul className="flex flex-col gap-2">
            {lista.map((a) => {
              const cat = categorias.find((c) => c.id === a.categoria_id);
              const ativo = editando?.id === a.id;
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => setEditando({ ...a })} aria-current={ativo || undefined}
                    className={`cartao flex w-full items-start gap-3 p-4 text-left transition hover:border-brand-600 ${ativo ? 'ring-2 ring-brand-600' : ''} ${a.publicado === false ? 'opacity-70' : ''}`}>
                    <span className="mt-0.5 text-brand-700 dark:text-brand-300"><IconeCategoria nome={cat?.icone ?? 'circle-help'} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{a.titulo}</span>
                      <span className="block truncate text-sm texto-suave">{a.resumo}</span>
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] texto-suave">
                        <span>{nomeCategoria(a.categoria_id)}</span>
                        {a.publicado === false
                          ? <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-200"><EyeOff className="h-3.5 w-3.5" aria-hidden /> Rascunho</span>
                          : <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden /> Publicado</span>}
                        {!!a.resolveu && <span title="Vezes em que o colaborador clicou em &quot;Resolveu!&quot; e não abriu chamado">Evitou {a.resolveu} chamado{a.resolveu > 1 ? 's' : ''}</span>}
                        {!a.palavras_chave.trim() && <span className="font-semibold text-amber-800 dark:text-amber-200">Sem palavras-chave</span>}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Editar artigo">
        {editando ? (
          <EditorArtigo key={editando.id ?? 'novo'} inicial={editando} artigos={artigos} categorias={categorias}
            aoFechar={() => setEditando(null)}
            aoSalvar={async (a) => { await aoMudar(); setEditando(a); }}
            aoExcluir={async () => { await aoMudar(); setEditando(null); }} />
        ) : (
          <div className="cartao hidden flex-col items-center gap-2 px-6 py-12 text-center lg:flex">
            <BookOpen className="h-8 w-8 text-brand-700 dark:text-brand-300" aria-hidden />
            <p className="text-lg font-semibold">Escolha um artigo para editar</p>
            <p className="max-w-sm texto-suave">ou clique em <strong>Novo artigo</strong>. Você vê como ele aparece para o colaborador e pode testar se ele é sugerido.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function EditorArtigo({ inicial, artigos, categorias, aoFechar, aoSalvar, aoExcluir }: {
  inicial: NovoArtigo; artigos: Artigo[]; categorias: Categoria[];
  aoFechar: () => void; aoSalvar: (a: Artigo) => Promise<void>; aoExcluir: () => Promise<void>;
}) {
  const [a, setA] = useState<NovoArtigo>(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const aviso = useAviso();
  const mudar = (d: Partial<NovoArtigo>) => setA((x) => ({ ...x, ...d }));
  const alterado = JSON.stringify(a) !== JSON.stringify(inicial);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!a.titulo.trim()) return setErro('Dê um título ao artigo. Ex.: "Impressora não imprime".');
    if (!a.resumo.trim()) return setErro('Escreva um resumo de uma linha: é o que o colaborador lê primeiro.');
    if (!a.conteudo.trim()) return setErro('Escreva pelo menos um passo.');
    setErro('');
    setSalvando(true);
    try {
      const salvo = await api.salvarArtigo(a);
      aviso(a.id ? 'Artigo salvo.' : 'Artigo criado!');
      await aoSalvar(salvo);
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!a.id) return aoFechar();
    if (!window.confirm(`Excluir o artigo "${inicial.titulo}"?\n\nSe quiser só tirar das sugestões por um tempo, desmarque "Publicado".`)) return;
    try {
      await api.excluirArtigo(a.id);
      aviso('Artigo excluído.');
      await aoExcluir();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  function fechar() {
    if (alterado && !window.confirm('Sair sem salvar as alterações?')) return;
    aoFechar();
  }

  const passos = a.conteudo.split('\n').filter((l) => l.trim()).length;

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={salvar} className="cartao flex flex-col gap-4 p-5" noValidate>
        <div className="flex items-center gap-2">
          <h2 className="mr-auto text-xl font-semibold">{a.id ? 'Editar artigo' : 'Novo artigo'}</h2>
          <button type="button" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={fechar} aria-label="Fechar editor"><X className="h-5 w-5" aria-hidden /></button>
        </div>
        <div>
          <label htmlFor="art-titulo" className="rotulo">Título</label>
          <input id="art-titulo" className="campo" maxLength={120} placeholder='Ex.: "Wi-Fi caiu? Tente isto antes"' value={a.titulo} onChange={(e) => mudar({ titulo: e.target.value })} autoFocus={!a.id} />
        </div>
        <div>
          <label htmlFor="art-resumo" className="rotulo">Resumo (uma linha)</label>
          <input id="art-resumo" className="campo" maxLength={200} placeholder="Ex.: Desligue e ligue o Wi-Fi do computador. Leva 1 minuto." value={a.resumo} onChange={(e) => mudar({ resumo: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="art-cat" className="rotulo">Categoria</label>
            <select id="art-cat" className="campo" value={a.categoria_id ?? ''} onChange={(e) => mudar({ categoria_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Nenhuma (qualquer categoria)</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-3 self-end rounded-xl px-1 py-3">
            <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={a.publicado !== false} onChange={(e) => mudar({ publicado: e.target.checked })} />
            <span><span className="font-semibold">Publicado</span><span className="block text-sm texto-suave">Desmarcado = rascunho, não é sugerido</span></span>
          </label>
        </div>
        <div>
          <label htmlFor="art-passos" className="rotulo">Passo a passo <span className="font-normal texto-suave">(um passo por linha{passos ? ` · ${passos} passo${passos > 1 ? 's' : ''}` : ''})</span></label>
          <textarea id="art-passos" rows={7} className="campo resize-y" maxLength={4000}
            placeholder={'Clique no ícone de Wi-Fi no canto da tela.\nDesligue e espere 10 segundos.\nLigue de novo.'}
            value={a.conteudo} onChange={(e) => mudar({ conteudo: e.target.value })} />
        </div>
        <div>
          <label htmlFor="art-chaves" className="rotulo">Palavras-chave</label>
          <input id="art-chaves" className="campo" maxLength={400} placeholder="wifi wi-fi internet rede caiu sem conexão" value={a.palavras_chave} onChange={(e) => mudar({ palavras_chave: e.target.value })} />
          <p className="mt-1 text-sm texto-suave">Escreva as palavras que as pessoas usam de verdade ("travou", "não liga", "caiu"), separadas por espaço. É por elas (e pelo título) que o artigo é sugerido.</p>
        </div>
        {erro && <MensagemErro erro={erro} />}
        <div className="flex flex-wrap items-center gap-2">
          {a.id && (
            <button type="button" onClick={excluir}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-[15px] font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40">
              <Trash2 className="h-4 w-4" aria-hidden /> Excluir
            </button>
          )}
          {(inicial as Partial<Artigo>).atualizado_em && <span className="text-sm texto-suave">Atualizado {dataHora((inicial as Artigo).atualizado_em!).toLowerCase()}</span>}
          <button type="submit" className="btn-primario ml-auto" disabled={salvando || (!!a.id && !alterado)}>
            {salvando ? <Girando /> : <Save className="h-5 w-5" aria-hidden />} {a.id ? 'Salvar' : 'Criar artigo'}
          </button>
        </div>
      </form>

      <div>
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide texto-suave">Como o colaborador vê</p>
        {a.titulo.trim() || a.resumo.trim()
          ? <ArtigoAjuda artigo={{ ...a, id: a.id ?? 0, titulo: a.titulo || 'Título do artigo', resumo: a.resumo || 'Resumo do artigo' }} aoResolver={() => {}} />
          : <p className="texto-suave">Preencha o título e o resumo para ver a prévia.</p>}
      </div>

      <TesteSugestao rascunho={a} artigos={artigos} categorias={categorias} />
    </div>
  );
}

/** Simula a tela "Abrir chamado": escreve uma frase e vê qual artigo seria sugerido (com o rascunho atual) */
function TesteSugestao({ rascunho, artigos, categorias }: { rascunho: NovoArtigo; artigos: Artigo[]; categorias: Categoria[] }) {
  const [frase, setFrase] = useState('');
  const [catId, setCatId] = useState<string>(rascunho.categoria_id ? String(rascunho.categoria_id) : '');

  const resultado = useMemo(() => {
    if (!frase.trim()) return null;
    const idRascunho = rascunho.id ?? -1;
    const base = artigos.filter((x) => x.publicado !== false && x.id !== idRascunho);
    // o rascunho entra no teste mesmo se ainda não estiver publicado, para a T.I. ver o efeito antes de publicar
    const lista: Artigo[] = [...base, { ...rascunho, id: idRascunho }];
    const cat = catId ? Number(catId) : undefined;
    // igual à tela de abrir chamado: só 1 sugestão
    return sugerirArtigos(lista, frase, cat, 1)[0] ?? null;
  }, [frase, catId, rascunho, artigos]);

  const ehEste = resultado && resultado.id === (rascunho.id ?? -1);

  return (
    <div className="cartao p-5">
      <p className="mb-1 flex items-center gap-2 font-semibold"><FlaskConical className="h-5 w-5 text-brand-700 dark:text-brand-300" aria-hidden /> Testar sugestão</p>
      <p className="mb-3 text-sm texto-suave">Escreva como um colaborador escreveria ao abrir o chamado e veja qual artigo apareceria para ele.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="teste-cat" className="sr-only">Categoria escolhida</label>
        <select id="teste-cat" className="campo sm:w-52" value={catId} onChange={(e) => setCatId(e.target.value)}>
          <option value="">Sem categoria</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <label htmlFor="teste-frase" className="sr-only">Frase de teste</label>
        <input id="teste-frase" className="campo" placeholder='Ex.: "a internet caiu aqui no fiscal"' value={frase} onChange={(e) => setFrase(e.target.value)} />
      </div>
      {resultado === null && frase.trim() && (
        <p className="mt-3 aviso-erro">Nenhum artigo seria sugerido. Acrescente palavras-chave parecidas com o que você escreveu.</p>
      )}
      {resultado && (
        <p className={`mt-3 rounded-xl px-4 py-3 text-[15px] ${ehEste ? 'bg-green-50 text-green-900 dark:bg-green-900/30 dark:text-green-100' : 'aviso-erro'}`}>
          {ehEste ? <>Este artigo seria sugerido.{rascunho.publicado === false && ' (Lembre de marcar "Publicado".)'}</> : <>Seria sugerido outro artigo: <strong>{resultado.titulo}</strong>.</>}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Respostas prontas                                                   */
/* ------------------------------------------------------------------ */

function AbaRespostas({ respostas, categorias, nomeCategoria, aoMudar }: PropsAba & { respostas: RespostaPronta[] }) {
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<NovaRespostaPronta | null>(null);
  const q = sem(busca);
  const lista = respostas
    .filter((r) => sem(`${r.titulo} ${r.texto}`).includes(q))
    .sort((x, y) => Number(y.ativo) - Number(x.ativo) || y.usos - x.usos || x.titulo.localeCompare(y.titulo));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <section aria-label="Lista de respostas prontas" className={editando ? 'hidden lg:block' : ''}>
        <div className="mb-3 flex flex-wrap gap-2 [&>select]:min-w-0 [&>select]:flex-1 sm:[&>select]:flex-none">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" aria-hidden />
            <label htmlFor="busca-resp" className="sr-only">Buscar resposta pronta</label>
            <input id="busca-resp" className="campo pl-10" placeholder="Buscar resposta" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <button type="button" className="btn-primario" onClick={() => setEditando({ ...RESPOSTA_VAZIA })}>
            <Plus className="h-5 w-5" aria-hidden /> Nova resposta
          </button>
        </div>
        {lista.length === 0 ? (
          <EstadoVazio titulo={respostas.length ? 'Nenhuma resposta encontrada.' : 'Ainda não há respostas prontas.'}
            texto={respostas.length ? 'Tente outra busca.' : 'Crie as frases que você mais digita: "Pode reiniciar e me dizer se resolveu?"'} />
        ) : (
          <ul className="flex flex-col gap-2">
            {lista.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setEditando({ ...r })} aria-current={editando?.id === r.id || undefined}
                  className={`cartao w-full p-4 text-left transition hover:border-brand-600 ${editando?.id === r.id ? 'ring-2 ring-brand-600' : ''} ${r.ativo ? '' : 'opacity-60'}`}>
                  <span className="block font-semibold">{r.titulo}</span>
                  <span className="line-clamp-2 block text-sm texto-suave">{r.texto}</span>
                  <span className="mt-1 flex flex-wrap gap-x-3 text-[13px] texto-suave">
                    <span>{nomeCategoria(r.categoria_id)}</span>
                    {!r.ativo && <span className="font-semibold text-amber-800 dark:text-amber-200">Desativada</span>}
                    {r.usos > 0 && <span>Usada {r.usos}×</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="Editar resposta pronta">
        {editando ? (
          <EditorResposta key={editando.id ?? 'nova'} inicial={editando} categorias={categorias}
            aoFechar={() => setEditando(null)}
            aoSalvar={async (r) => { await aoMudar(); setEditando(r); }}
            aoExcluir={async () => { await aoMudar(); setEditando(null); }} />
        ) : (
          <div className="cartao hidden flex-col items-center gap-2 px-6 py-12 text-center lg:flex">
            <MessageSquareText className="h-8 w-8 text-brand-700 dark:text-brand-300" aria-hidden />
            <p className="text-lg font-semibold">Escolha uma resposta para editar</p>
            <p className="max-w-sm texto-suave">Elas aparecem no botão <strong>Respostas prontas</strong> da conversa de cada chamado. As da mesma categoria do chamado vêm primeiro.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function EditorResposta({ inicial, categorias, aoFechar, aoSalvar, aoExcluir }: {
  inicial: NovaRespostaPronta; categorias: Categoria[];
  aoFechar: () => void; aoSalvar: (r: RespostaPronta) => Promise<void>; aoExcluir: () => Promise<void>;
}) {
  const [r, setR] = useState<NovaRespostaPronta>(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const aviso = useAviso();
  const mudar = (d: Partial<NovaRespostaPronta>) => setR((x) => ({ ...x, ...d }));
  const alterado = JSON.stringify(r) !== JSON.stringify(inicial);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!r.titulo.trim()) return setErro('Dê um nome curto para achar a resposta na lista. Ex.: "Reiniciar e testar".');
    if (!r.texto.trim()) return setErro('Escreva o texto da resposta.');
    setErro('');
    setSalvando(true);
    try {
      const salva = await api.salvarRespostaPronta(r);
      aviso(r.id ? 'Resposta salva.' : 'Resposta criada!');
      await aoSalvar(salva);
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!r.id) return aoFechar();
    if (!window.confirm(`Excluir a resposta "${inicial.titulo}"?`)) return;
    try {
      await api.excluirRespostaPronta(r.id);
      aviso('Resposta excluída.');
      await aoExcluir();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  function fechar() {
    if (alterado && !window.confirm('Sair sem salvar as alterações?')) return;
    aoFechar();
  }

  return (
    <form onSubmit={salvar} className="cartao flex flex-col gap-4 p-5" noValidate>
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">{r.id ? 'Editar resposta pronta' : 'Nova resposta pronta'}</h2>
        <button type="button" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={fechar} aria-label="Fechar editor"><X className="h-5 w-5" aria-hidden /></button>
      </div>
      <div>
        <label htmlFor="resp-titulo" className="rotulo">Nome</label>
        <input id="resp-titulo" className="campo" maxLength={80} placeholder='Ex.: "Pedir um print"' value={r.titulo} onChange={(e) => mudar({ titulo: e.target.value })} autoFocus={!r.id} />
      </div>
      <div>
        <label htmlFor="resp-texto" className="rotulo">Texto</label>
        <textarea id="resp-texto" rows={5} className="campo resize-y" maxLength={2000}
          placeholder="Oi, {nome}! Pode reiniciar o computador e me dizer se resolveu?" value={r.texto} onChange={(e) => mudar({ texto: e.target.value })} />
        <p className="mt-1 text-sm texto-suave">Use <code className="rounded bg-slate-100 px-1 dark:bg-slate-700">{'{nome}'}</code> para colocar o primeiro nome de quem abriu o chamado. Antes de enviar, você ainda pode ajustar o texto.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="resp-cat" className="rotulo">Categoria</label>
          <select id="resp-cat" className="campo" value={r.categoria_id ?? ''} onChange={(e) => mudar({ categoria_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Todas as categorias</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-3 self-end rounded-xl px-1 py-3">
          <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={r.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} />
          <span><span className="font-semibold">Ativa</span><span className="block text-sm texto-suave">Desmarcada = some da conversa</span></span>
        </label>
      </div>
      {erro && <MensagemErro erro={erro} />}
      <div className="flex flex-wrap items-center gap-2">
        {r.id && (
          <button type="button" onClick={excluir}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-[15px] font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40">
            <Trash2 className="h-4 w-4" aria-hidden /> Excluir
          </button>
        )}
        <button type="submit" className="btn-primario ml-auto" disabled={salvando || (!!r.id && !alterado)}>
          {salvando ? <Girando /> : <Save className="h-5 w-5" aria-hidden />} {r.id ? 'Salvar' : 'Criar resposta'}
        </button>
      </div>
    </form>
  );
}
