import type { SupabaseClient } from '@supabase/supabase-js';

/* Foto de perfil. O banco guarda em profiles.foto:
     null              → iniciais do nome
     'avatar:<nome>'   → desenho do banco de avatares (components/Avatares.tsx)
     'foto:<caminho>'  → foto enviada (pasta privada "perfis" do Storage) */

const UM_DIA = 86400;
const cache = new Map<string, { url: string; expira: number }>();

/** Troca 'foto:<caminho>' por um endereço temporário (24 h); o resto passa como está */
export async function resolverFotos(sb: SupabaseClient, fotos: (string | null | undefined)[]): Promise<(string | null)[]> {
  const agora = Date.now();
  const faltam = [...new Set(fotos.filter((f): f is string => !!f?.startsWith('foto:')).map((f) => f.slice(5)))]
    .filter((p) => (cache.get(p)?.expira ?? 0) < agora);
  if (faltam.length) {
    const { data } = await sb.storage.from('perfis').createSignedUrls(faltam, UM_DIA);
    data?.forEach((d) => { if (d.path && d.signedUrl) cache.set(d.path, { url: d.signedUrl, expira: agora + (UM_DIA / 2) * 1000 }); });
  }
  return fotos.map((f) => (!f ? null : f.startsWith('foto:') ? cache.get(f.slice(5))?.url ?? null : f));
}

export const TIPOS_FOTO = 'image/png,image/jpeg,image/webp';

export function validarFoto(f: File): string | null {
  if (!TIPOS_FOTO.split(',').includes(f.type)) return 'Envie uma foto em JPG, PNG ou WebP.';
  if (f.size > 15 * 1024 * 1024) return 'A foto é grande demais. O limite é 15 MB.';
  return null;
}
