import { useEffect, useState } from 'react';
import { Apresentacao } from '../components/Apresentacao';
import { CartaoMaterial } from '../components/CartaoMaterial';
import { Layout } from '../components/Layout';
import { Carregando, EstadoVazio, MensagemErro, textoErro } from '../components/ui';
import { api } from '../lib/api';
import type { Material } from '../lib/types';

/** Conhecimento (colaborador, Diretoria e gestores): manuais e vídeos, só para ver na tela.
 *  A T.I. envia e baixa em /ti/conhecimento. */
export default function Materiais() {
  const [lista, setLista] = useState<Material[] | null>(null);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState<Material | null>(null);

  async function carregar() {
    setErro('');
    try {
      setLista(await api.materiais());
    } catch (e) {
      setErro(textoErro(e));
    }
  }
  useEffect(() => { carregar(); }, []);

  return (
    <Layout>
      <h1 className="text-3xl font-bold tracking-tight">Conhecimento</h1>
      <p className="mb-6 mt-1 texto-suave">Manuais e vídeos da T.I. para você tirar dúvidas na hora. Clique para abrir.</p>
      {erro && <MensagemErro erro={erro} aoTentarDeNovo={carregar} />}
      {!lista && !erro && <Carregando />}
      {lista?.length === 0 && <EstadoVazio titulo="Ainda não há materiais." texto="Quando a T.I. publicar um manual ou vídeo, ele aparece aqui." />}
      {!!lista?.length && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {lista.map((m) => <CartaoMaterial key={m.id} m={m} aoAbrir={() => setAberto(m)} />)}
        </ul>
      )}
      {aberto && <Apresentacao material={aberto} podeBaixar={false} aoFechar={() => setAberto(null)} />}
    </Layout>
  );
}
