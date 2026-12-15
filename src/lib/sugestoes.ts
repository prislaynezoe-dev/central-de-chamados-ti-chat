import type { Artigo } from './types';

const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const IGNORAR = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'no', 'na', 'em', 'e', 'meu', 'minha', 'nao', 'esta', 'um', 'uma', 'com', 'que', 'para', 'por']);

/** Sugere artigos de ajuda a partir do que a pessoa está digitando.
 *  Usado na abertura de chamado e no "Testar sugestão" da Base de conhecimento. */
export function sugerirArtigos(artigos: Artigo[], texto: string, categoriaId?: number, limite = 2): Artigo[] {
  const palavras = normalizar(texto).split(/[^a-z0-9-]+/).filter((p) => p.length > 2 && !IGNORAR.has(p));
  const pontuados = artigos.map((a) => {
    const base = normalizar(`${a.titulo} ${a.palavras_chave}`);
    const resumo = normalizar(a.resumo ?? '');
    // título e palavras-chave valem 2; se só o resumo tiver a palavra, vale 1
    let pontos = palavras.reduce((t, p) => t + (base.includes(p) ? 2 : resumo.includes(p) ? 1 : 0), 0);
    if (categoriaId && a.categoria_id === categoriaId) pontos += 1;
    return { a, pontos };
  });
  return pontuados.filter((x) => x.pontos >= 2).sort((x, y) => y.pontos - x.pontos).slice(0, limite).map((x) => x.a);
}
