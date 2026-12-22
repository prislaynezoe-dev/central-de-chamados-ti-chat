import type { Material } from './types';

/* Materiais do Conhecimento: manuais e apresentações (PDF), imagens e vídeos.
   PowerPoint e Word não abrem dentro do navegador: salve como PDF antes de enviar. */
const POR_EXTENSAO: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm',
};
/** Limite por arquivo. 50 MB é o máximo do plano gratuito do Supabase (o banco tem o mesmo limite, na pasta "materiais"). */
export const LIMITE_MATERIAL = 50 * 1024 * 1024;
export const ACEITA_MATERIAL = Object.keys(POR_EXTENSAO).map((e) => `.${e}`).join(',');

const extensao = (nome: string) => nome.split('.').pop()?.toLowerCase() ?? '';
export const tipoMaterial = (f: File): string | null => POR_EXTENSAO[extensao(f.name)] ?? null;

export function validarMaterial(f: File): string | null {
  if (/^(pptx?|ppsx?|docx?|odp|odt)$/.test(extensao(f.name))) return 'PowerPoint e Word não abrem dentro do ELO. No programa, use Arquivo > Salvar como > PDF e envie o PDF.';
  if (/^(mov|avi|mkv|wmv|m4v)$/.test(extensao(f.name))) return 'Esse formato de vídeo não toca em todos os navegadores. Converta para MP4 e envie de novo.';
  if (!tipoMaterial(f)) return 'Esse tipo de arquivo não é aceito. Envie PDF, imagem (PNG, JPG, WebP) ou vídeo (MP4, WebM).';
  if (f.size === 0) return 'O arquivo está vazio.';
  if (f.size > LIMITE_MATERIAL) return `O arquivo tem ${tamanhoTexto(f.size)} e o limite é 50 MB. Se for vídeo, exporte em 720p ou divida em partes.`;
  return null;
}

export const ehVideo = (m: Pick<Material, 'arquivo_tipo'>) => m.arquivo_tipo.startsWith('video/');
export const ehPdf = (m: Pick<Material, 'arquivo_tipo'>) => m.arquivo_tipo === 'application/pdf';
export const rotuloMaterial = (m: Pick<Material, 'arquivo_tipo'>) => (ehVideo(m) ? 'Vídeo' : ehPdf(m) ? 'Apresentação' : 'Imagem');

export function tamanhoTexto(b: number) {
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** Salva um arquivo no computador (botão "Baixar", só da T.I.) */
export function salvarNoComputador(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
