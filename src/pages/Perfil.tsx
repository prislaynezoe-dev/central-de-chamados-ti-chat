import { Camera, KeyRound, Trash2 } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { AVATARES, DesenhoAvatar } from '../components/Avatares';
import { Avatar } from '../components/chat/pecas';
import { Layout } from '../components/Layout';
import { Girando, textoErro } from '../components/ui';
import { api } from '../lib/api';
import { useAviso } from '../lib/aviso';
import { useChatOpcional } from '../lib/chat/contexto';
import { TIPOS_FOTO, validarFoto } from '../lib/fotos';
import { useSessao } from '../lib/sessao';

/** Meu perfil: foto enviada pela pessoa ou um desenho do banco de avatares */
export default function Perfil() {
  const { usuario } = useSessao();
  const chat = useChatOpcional();
  const aviso = useAviso();
  const [salvando, setSalvando] = useState(false);
  const [recortando, setRecortando] = useState<HTMLImageElement | null>(null);
  if (!usuario) return null;
  const atual = chat?.pessoas.get(usuario.id)?.foto ?? null;

  function fecharRecorte() {
    if (recortando) URL.revokeObjectURL(recortando.src);
    setRecortando(null);
  }

  async function salvar(foto: Blob | string | null, msg: string) {
    if (salvando) return;
    setSalvando(true);
    try {
      await api.definirFoto(foto);
      await chat?.recarregarPessoas();
      fecharRecorte();
      aviso(msg);
    } catch (e) {
      aviso(textoErro(e), 'erro');
    } finally {
      setSalvando(false);
    }
  }

  function escolherFoto(f: File | undefined) {
    if (!f) return;
    const problema = validarFoto(f);
    if (problema) return aviso(problema, 'erro');
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { setRecortando(img); };
    img.onerror = () => { URL.revokeObjectURL(url); aviso('Não conseguimos abrir essa foto. Tente outra.', 'erro'); };
    img.src = url;
  }

  const grupo = (g: 'pessoas' | 'bichos', titulo: string) => (
    <div>
      <h3 className="mb-2 text-[15px] font-semibold texto-suave">{titulo}</h3>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-3">
        {AVATARES.filter((a) => a.grupo === g).map((a) => {
          const usado = atual === `avatar:${a.id}`;
          return (
            <button key={a.id} type="button" onClick={() => salvar(`avatar:${a.id}`, 'Avatar trocado!')} disabled={salvando} aria-pressed={usado} aria-label={`Usar o avatar ${a.nome}`} title={a.nome}
              className={`justify-self-center rounded-full ring-offset-2 transition hover:scale-105 dark:ring-offset-slate-800 ${usado ? 'ring-4 ring-brand-600 dark:ring-brand-400' : 'hover:ring-2 hover:ring-slate-300'}`}>
              <DesenhoAvatar id={a.id} className="h-16 w-16 rounded-full" />
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <Layout>
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Meu perfil</h1>
      <section className="cartao mb-6 flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:text-left">
        {recortando ? (
          <Recorte img={recortando} salvando={salvando} aoCancelar={fecharRecorte} aoSalvar={(b) => salvar(b, 'Foto trocada!')} />
        ) : (
          <>
            <Avatar id={usuario.id} nome={usuario.nome} tamanho="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xl font-semibold">{usuario.nome}</p>
              <p className="break-words texto-suave">{[usuario.setor_nome, usuario.ramal && `Ramal ${usuario.ramal}`, usuario.email].filter(Boolean).join(' · ')}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                <input id="foto-perfil" type="file" accept={TIPOS_FOTO} className="peer sr-only" onChange={(e) => { escolherFoto(e.target.files?.[0]); e.target.value = ''; }} />
                <label htmlFor="foto-perfil" className="btn-primario cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-ciano-500 peer-focus-visible:ring-offset-2">
                  <Camera className="h-5 w-5" aria-hidden /> Enviar foto
                </label>
                {atual && (
                  <button type="button" className="btn-secundario" onClick={() => salvar(null, 'Foto removida.')} disabled={salvando}><Trash2 className="h-5 w-5" aria-hidden /> Tirar foto ou avatar</button>
                )}
              </div>
            </div>
          </>
        )}
      </section>
      <section className="cartao mb-6 flex flex-col gap-5 p-6" aria-label="Banco de avatares">
        <div>
          <h2 className="text-xl font-semibold">Ou escolha um avatar</h2>
          <p className="texto-suave">Clique em um desenho para usar. Seus colegas veem nas conversas.</p>
        </div>
        {grupo('pessoas', 'Pessoas')}
        {grupo('bichos', 'Bichos e objetos')}
      </section>
      <Link to="/nova-senha" className="btn-fantasma -ml-3"><KeyRound className="h-5 w-5" aria-hidden /> Trocar minha senha</Link>
    </Layout>
  );
}

const TELA = 224; // tamanho do recorte na página
const FINAL = 320; // tamanho da foto guardada

/** Recorte redondo: arraste para posicionar, use a barra para aproximar */
function Recorte({ img, salvando, aoCancelar, aoSalvar }: { img: HTMLImageElement; salvando: boolean; aoCancelar: () => void; aoSalvar: (b: Blob) => void }) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // deslocamento do centro da foto, em pontos da página
  const arraste = useRef<{ x: number; y: number } | null>(null);

  const base = TELA / Math.min(img.naturalWidth, img.naturalHeight);
  const l = img.naturalWidth * base * zoom;
  const a = img.naturalHeight * base * zoom;
  const limitar = (v: number, lado: number) => Math.min(Math.max(v, -(lado - TELA) / 2), (lado - TELA) / 2);
  const x = limitar(pos.x, l);
  const y = limitar(pos.y, a);

  function mover(e: PointerEvent) {
    if (!arraste.current) return;
    const d = { x: e.clientX - arraste.current.x, y: e.clientY - arraste.current.y };
    arraste.current = { x: e.clientX, y: e.clientY };
    setPos({ x: limitar(x + d.x, l), y: limitar(y + d.y, a) });
  }

  function salvar() {
    const c = document.createElement('canvas');
    c.width = c.height = FINAL;
    const ctx = c.getContext('2d')!;
    const k = FINAL / TELA;
    ctx.fillStyle = '#fff'; // PNG com fundo transparente
    ctx.fillRect(0, 0, FINAL, FINAL);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, ((TELA - l) / 2 + x) * k, ((TELA - a) / 2 + y) * k, l * k, a * k);
    c.toBlob((b) => b && aoSalvar(b), 'image/jpeg', 0.88);
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="relative cursor-grab touch-none overflow-hidden rounded-full bg-slate-200 active:cursor-grabbing" style={{ width: TELA, height: TELA }}
        onPointerDown={(e) => { arraste.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={mover} onPointerUp={() => { arraste.current = null; }} onPointerCancel={() => { arraste.current = null; }}>
        <img src={img.src} alt="Sua foto" draggable={false} className="absolute max-w-none select-none" style={{ width: l, height: a, left: (TELA - l) / 2 + x, top: (TELA - a) / 2 + y }} />
      </div>
      <p className="text-[15px] texto-suave">Arraste a foto para posicionar.</p>
      <label className="flex w-full max-w-xs items-center gap-3 text-[15px] font-semibold">Zoom
        <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-brand-600" />
      </label>
      <div className="flex gap-2">
        <button type="button" className="btn-secundario" onClick={aoCancelar} disabled={salvando}>Cancelar</button>
        <button type="button" className="btn-primario" onClick={salvar} disabled={salvando}>{salvando && <Girando />} Usar esta foto</button>
      </div>
    </div>
  );
}
