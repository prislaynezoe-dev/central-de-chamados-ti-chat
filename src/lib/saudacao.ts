/* Saudação da tela de login do ELO.
   Tudo é calculado no horário de Brasília (America/Sao_Paulo),
   não importa o fuso do computador ou do celular de quem acessa. */

export interface Saudacao {
  titulo: string;
  subtitulo: string;
}

/** Texto neutro: usado antes de o componente montar (evita diferença entre servidor e navegador) */
export const SAUDACAO_NEUTRA: Saudacao = {
  titulo: 'Entre, a equipe já está por aqui.',
  subtitulo: 'Peça ajuda da T.I. ou converse com os setores.',
};

const SUBTITULO_PADRAO = 'Peça ajuda da T.I. ou converse com os setores.';
const SUB_MANHA = 'Hoje vai fluir. Qualquer coisa, é só chamar.';
const SUB_TARDE = 'Falta pouco para o fim do dia. Precisando, é só chamar.';
const SUB_NOITE = 'Deixe seu pedido registrado, a T.I. responde assim que puder.';

const formatador = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const DIAS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Dia da semana (0 = domingo) e minutos desde a meia-noite, no horário de Brasília */
export function horarioBrasilia(data: Date): { dia: number; minutos: number } {
  const partes = Object.fromEntries(formatador.formatToParts(data).map((p) => [p.type, p.value]));
  const hora = Number(partes.hour) % 24; // alguns navegadores devolvem "24" à meia-noite
  return { dia: DIAS[partes.weekday] ?? 0, minutos: hora * 60 + Number(partes.minute) };
}

const hm = (h: number, m = 0) => h * 60 + m;
const entre = (min: number, ini: number, fim: number) => min >= ini && min <= fim;

/** Título pelo horário. Os intervalos que a tabela não cobre
 *  (08:01–08:29 e 12:00–13:14) usam a frase mais próxima do momento. */
function tituloPorHorario(min: number): string {
  if (entre(min, hm(5), hm(8, 29))) return 'Bom dia! Entre, a equipe já está chegando.';
  if (entre(min, hm(8, 30), hm(11, 59))) return 'Bom dia! Entre, a equipe já está por aqui.';
  if (entre(min, hm(12), hm(13, 14))) return 'Boa tarde! Entre, a equipe já está por aqui.';
  if (entre(min, hm(13, 15), hm(13, 59))) return 'Boa tarde! Entre, a equipe já voltou do almoço.';
  if (entre(min, hm(14), hm(16, 59))) return 'Boa tarde! Entre, a equipe já está por aqui.';
  if (entre(min, hm(17), hm(17, 40))) return 'Oi! Entre, a equipe ainda está por aqui.';
  return 'Virando a noite? Entre, seu lugar está guardado.'; // 17:41 às 04:59
}

/**
 * Função pura: recebe uma data e devolve o título e o subtítulo.
 * Prioridade: fim de semana > segunda/sexta > horário.
 */
export function obterSaudacao(data: Date, subtituloDinamico = false): Saudacao {
  const { dia, minutos } = horarioBrasilia(data);
  const fimDeSemana = dia === 0 || dia === 6;

  let titulo: string;
  if (fimDeSemana) titulo = 'Por aqui no fim de semana? Entre, a equipe volta na segunda.';
  else if (dia === 1 && entre(minutos, hm(5), hm(11, 59))) titulo = 'Segundou! Entre, a equipe já está por aqui, e o café também.';
  else if (dia === 5 && entre(minutos, hm(5), hm(17, 59))) titulo = 'Sextou! Mas entre, que a equipe já está por aqui.';
  else titulo = tituloPorHorario(minutos);

  let subtitulo = SUBTITULO_PADRAO;
  if (subtituloDinamico) {
    if (fimDeSemana || !entre(minutos, hm(5), hm(17, 59))) subtitulo = SUB_NOITE;
    else if (minutos <= hm(11, 59)) subtitulo = SUB_MANHA;
    else subtitulo = SUB_TARDE;
  }
  return { titulo, subtitulo };
}
