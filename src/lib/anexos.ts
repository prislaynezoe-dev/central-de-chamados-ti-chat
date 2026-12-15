/** Tipos de arquivo aceitos como anexo (Ajuda T.I. e Comunicação). Limite: 10 MB.
 *  Planilhas com macro (.xlsm) ficam de fora por segurança. */
const POR_EXTENSAO: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
};

export const TIPOS_ANEXO = Array.from(new Set(Object.values(POR_EXTENSAO)));
export const LIMITE_ANEXO = 10 * 1024 * 1024;
/** Valor do atributo accept dos campos de arquivo */
export const ACEITA_ANEXO = [...TIPOS_ANEXO, '.xlsx', '.xls', '.csv'].join(',');
export const TEXTO_TIPOS = 'imagem, PDF ou planilha Excel';

const extensao = (nome: string) => nome.split('.').pop()?.toLowerCase() ?? '';

/** Tipo do arquivo pela extensão (o navegador às vezes informa errado ou vazio para .xls/.csv) */
export function tipoDoArquivo(f: File): string | null {
  const pelaExtensao = POR_EXTENSAO[extensao(f.name)];
  if (pelaExtensao) return pelaExtensao;
  return TIPOS_ANEXO.includes(f.type) && f.type.startsWith('image/') ? f.type : null;
}

export function validarArquivo(f: File): string | null {
  if (!tipoDoArquivo(f)) return `Esse tipo de arquivo não é aceito. Envie ${TEXTO_TIPOS}.`;
  if (f.size > LIMITE_ANEXO) return 'O arquivo é grande demais. O limite é 10 MB.';
  return null;
}

export function ehPlanilha(tipoOuNome: string | null | undefined) {
  const t = (tipoOuNome ?? '').toLowerCase();
  return /spreadsheet|ms-excel|text\/csv/.test(t) || /\.(xlsx|xls|csv)$/.test(t);
}

export function rotuloTipo(tipoOuNome: string | null | undefined) {
  if (ehPlanilha(tipoOuNome)) return 'Planilha';
  if ((tipoOuNome ?? '').startsWith('image/')) return 'Imagem';
  return 'PDF';
}
