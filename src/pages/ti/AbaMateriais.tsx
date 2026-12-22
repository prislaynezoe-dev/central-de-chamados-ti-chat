import { Download, FileUp, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Apresentacao } from '../../components/Apresentacao';
import { CartaoMaterial } from '../../components/CartaoMaterial';
import { EstadoVazio, Girando, MensagemErro, textoErro } from '../../components/ui';
import { api } from '../../lib/api';
import { useAviso } from '../../lib/aviso';
import { ACEITA_MATERIAL, salvarNoComputador, tamanhoTexto, validarMaterial } from '../../lib/materiais';
import type { Material, NovoMaterial } from '../../lib/types';

/* Conhecimento → Materiais (só T.I.): envia, edita, baixa e exclui manuais, apresentações e vídeos.
   Os outros perfis só veem na tela (pages/Materiais.tsx). */

const VAZIO: NovoMaterial = { titulo: '', descricao: '', publico: 'todos', publicado: true };

export function AbaMateriais({ materiais, aoMudar }: { materiais: Material[]; aoMudar: () => Promise<void> }) {
  const [editando, setEditando] = useState<NovoMaterial | Material | null>(null);
  const [aberto, setAberto] = useState<Material | null>(null);
  const [baixando, setBaixando] = useState<number | null>(null);
  const aviso = useAviso();

  async function baixar(m: Material) {
    setBaixando(m.id);
    try {
      salvarNoComputador(await api.arquivoMaterial(m), m.arquivo_nome);
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setBaixando(null);
    }
  }

  async function excluir(m: Material) {
    if (!window.confirm(`Excluir "${m.titulo}"?\n\nO arquivo é apagado de vez. Para só esconder por um tempo, edite e desmarque "Publicado".`)) return;
    try {
      await api.excluirMaterial(m);
      aviso('Material excluído.');
      await aoMudar();
    } catch (e) {
      aviso(textoErro(e), 'erro');
    }
  }

  const acao = 'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[14px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-700';
  return (
    <>
      {editando ? (
        <EditorMaterial key={editando.id ?? 'novo'} inicial={editando} aoFechar={() => setEditando(null)} aoSalvar={async () => { await aoMudar(); setEditando(null); }} />
      ) : (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primario" onClick={() => setEditando({ ...VAZIO })}><Plus className="h-5 w-5" aria-hidden /> Enviar material</button>
          <p className="min-w-[16rem] flex-1 text-[15px] texto-suave">Colaboradores, Diretoria e gestores abrem na tela, sem botão de baixar. Só a T.I. baixa.</p>
        </div>
      )}
      {materiais.length === 0 && !editando && (
        <EstadoVazio titulo="Ainda não há materiais." texto="Comece pelo manual do colaborador em PDF ou por um vídeo curto." />
      )}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {materiais.map((m) => (
          <CartaoMaterial key={m.id} m={m} visaoTI aoAbrir={() => setAberto(m)} acoes={<>
            <button type="button" className={acao} onClick={() => { setEditando(m); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil className="h-4 w-4" aria-hidden /> Editar</button>
            <button type="button" className={acao} onClick={() => baixar(m)} disabled={baixando === m.id} title={`${m.arquivo_nome} (${tamanhoTexto(m.arquivo_tamanho)})`}>
              {baixando === m.id ? <Girando /> : <Download className="h-4 w-4" aria-hidden />} Baixar
            </button>
            <button type="button" className={`${acao} ml-auto text-red-700 dark:text-red-300`} onClick={() => excluir(m)} aria-label={`Excluir ${m.titulo}`} title="Excluir"><Trash2 className="h-4 w-4" aria-hidden /></button>
          </>} />
        ))}
      </ul>
      {aberto && <Apresentacao material={aberto} podeBaixar aoFechar={() => setAberto(null)} />}
    </>
  );
}

function EditorMaterial({ inicial, aoFechar, aoSalvar }: { inicial: NovoMaterial | Material; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  const [m, setM] = useState<NovoMaterial>({ id: inicial.id, titulo: inicial.titulo, descricao: inicial.descricao, publico: inicial.publico, publicado: inicial.publicado });
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const aviso = useAviso();
  const mudar = (d: Partial<NovoMaterial>) => setM((x) => ({ ...x, ...d }));
  const nomeAtual = 'arquivo_nome' in inicial ? inicial.arquivo_nome : null;

  function escolher(f: File | null | undefined) {
    if (!f) return;
    const problema = validarMaterial(f);
    if (problema) return setErro(problema);
    setErro('');
    setArquivo(f);
    if (!m.titulo.trim()) mudar({ titulo: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 120) });
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!m.id && !arquivo) return setErro('Escolha o arquivo do material.');
    if (!m.titulo.trim()) return setErro('Dê um título ao material. Ex.: "Manual do colaborador".');
    setErro('');
    setSalvando(true);
    try {
      await api.salvarMaterial(m, arquivo);
      aviso(m.id ? 'Material salvo.' : m.publicado ? 'Material publicado!' : 'Material guardado como rascunho.');
      await aoSalvar();
    } catch (e) {
      setErro(textoErro(e));
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="cartao mb-6 flex max-w-3xl flex-col gap-4 p-5" noValidate>
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">{m.id ? 'Editar material' : 'Enviar material'}</h2>
        <button type="button" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={aoFechar} disabled={salvando} aria-label="Fechar editor"><X className="h-5 w-5" aria-hidden /></button>
      </div>
      <div>
        <input id="mat-arquivo" type="file" className="peer sr-only" accept={ACEITA_MATERIAL} disabled={salvando} onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ''; }} />
        <label htmlFor="mat-arquivo" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!salvando) escolher(e.dataTransfer.files[0]); }}
          className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-slate-300 px-4 py-6 text-center hover:border-brand-600 peer-focus-visible:border-brand-600 dark:border-slate-600">
          <FileUp className="h-7 w-7 text-brand-700 dark:text-brand-300" aria-hidden />
          <span className="max-w-full break-words font-semibold">{arquivo ? `${arquivo.name} (${tamanhoTexto(arquivo.size)})` : nomeAtual ? `Trocar o arquivo (atual: ${nomeAtual})` : 'Clique para escolher ou arraste o arquivo'}</span>
          <span className="text-sm texto-suave">PDF, imagem ou vídeo MP4/WebM, até 50 MB. PowerPoint e Word: salve como PDF antes.</span>
        </label>
      </div>
      <div>
        <label htmlFor="mat-titulo" className="rotulo">Título</label>
        <input id="mat-titulo" className="campo" maxLength={120} placeholder='Ex.: "Manual do colaborador"' value={m.titulo} onChange={(e) => mudar({ titulo: e.target.value })} />
      </div>
      <div>
        <label htmlFor="mat-desc" className="rotulo">Descrição <span className="font-normal texto-suave">(opcional)</span></label>
        <textarea id="mat-desc" rows={2} className="campo resize-y" maxLength={500} placeholder="Ex.: Como abrir chamados e usar o chat, passo a passo." value={m.descricao} onChange={(e) => mudar({ descricao: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="mat-publico" className="rotulo">Quem vê</label>
          <select id="mat-publico" className="campo" value={m.publico} onChange={(e) => mudar({ publico: e.target.value as Material['publico'] })}>
            <option value="todos">Todo mundo</option>
            <option value="gestores">Só Diretoria e gestores</option>
          </select>
        </div>
        <label className="flex items-center gap-3 self-end rounded-xl px-1 py-3">
          <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={m.publicado} onChange={(e) => mudar({ publicado: e.target.checked })} />
          <span><span className="font-semibold">Publicado</span><span className="block text-sm texto-suave">Desmarcado = rascunho, só a T.I. vê</span></span>
        </label>
      </div>
      {erro && <MensagemErro erro={erro} />}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {salvando && arquivo && <span className="text-[15px] texto-suave" role="status">Enviando… vídeos podem levar alguns minutos. Não feche esta página.</span>}
        <button type="submit" className="btn-primario" disabled={salvando}>{salvando ? <Girando /> : <Save className="h-5 w-5" aria-hidden />} {m.id ? 'Salvar' : 'Enviar'}</button>
      </div>
    </form>
  );
}
