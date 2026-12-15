import type { Expediente, Feriado } from './types';

/** Igual ao padrão do banco (supabase/migrations/20261214000012_horario_comercial.sql) */
export const EXPEDIENTE_PADRAO: Expediente = {
  ativo: true,
  fuso: 'America/Sao_Paulo',
  dias: [1, 2, 3, 4, 5],
  inicio: '08:00',
  fim: '18:00',
  almoco_inicio: '12:00',
  almoco_fim: '13:00',
};

export const DIAS_SEMANA: [number, string, string][] = [
  [1, 'Seg', 'segunda'], [2, 'Ter', 'terça'], [3, 'Qua', 'quarta'], [4, 'Qui', 'quinta'],
  [5, 'Sex', 'sexta'], [6, 'Sáb', 'sábado'], [7, 'Dom', 'domingo'],
];

/** '08:00:00' → '08:00' */
export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);

const minutosDe = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Horas de trabalho por dia, já sem o almoço */
export function horasPorDia(e: Expediente) {
  let min = minutosDe(e.fim) - minutosDe(e.inicio);
  if (e.almoco_inicio && e.almoco_fim) min -= minutosDe(e.almoco_fim) - minutosDe(e.almoco_inicio);
  return Math.max(0, min / 60);
}

/** Problema na configuração (ou null se estiver tudo certo) */
export function validarExpediente(e: Expediente): string | null {
  if (!e.inicio || !e.fim) return 'Preencha o início e o fim do expediente.';
  if (minutosDe(e.fim) <= minutosDe(e.inicio)) return 'O fim do expediente precisa ser depois do início.';
  if (!!e.almoco_inicio !== !!e.almoco_fim) return 'Preencha o início e o fim do almoço (ou deixe os dois vazios).';
  if (e.almoco_inicio && e.almoco_fim) {
    const ai = minutosDe(e.almoco_inicio), af = minutosDe(e.almoco_fim);
    if (!(ai > minutosDe(e.inicio) && af > ai && af < minutosDe(e.fim))) return 'O almoço precisa ficar dentro do expediente.';
  }
  if (e.ativo && e.dias.length === 0) return 'Marque pelo menos um dia de trabalho.';
  return null;
}

/* ---- Cálculo no navegador: usado só pelo MODO DEMONSTRAÇÃO (horário local do navegador).
   No Supabase, quem calcula é o banco (somar_minutos_uteis). ---- */

const isoDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isoDow = (d: Date) => ((d.getDay() + 6) % 7) + 1;

function janelas(e: Expediente, feriados: Set<string>, dia: Date): [number, number][] {
  if (!e.dias.includes(isoDow(dia)) || feriados.has(isoDia(dia))) return [];
  const em = (t: string) => { const x = new Date(dia); x.setHours(0, minutosDe(t), 0, 0); return x.getTime(); };
  if (!e.almoco_inicio || !e.almoco_fim) return [[em(e.inicio), em(e.fim)]];
  return [[em(e.inicio), em(e.almoco_inicio)], [em(e.almoco_fim), em(e.fim)]];
}

export function somarMinutosUteis(inicio: Date, minutos: number, e: Expediente, feriados: Feriado[]): Date {
  if (!e.ativo || e.dias.length === 0 || minutos <= 0) return new Date(inicio.getTime() + Math.max(0, minutos) * 60_000);
  const fer = new Set(feriados.map((f) => f.data));
  let resto = minutos * 60_000;
  const dia = new Date(inicio); dia.setHours(0, 0, 0, 0);
  for (let i = 0; i < 3660; i++) {
    for (const [ini, fim] of janelas(e, fer, dia)) {
      const a = Math.max(inicio.getTime(), ini);
      if (fim > a) {
        if (fim - a >= resto) return new Date(a + resto);
        resto -= fim - a;
      }
    }
    dia.setDate(dia.getDate() + 1);
  }
  return new Date(inicio.getTime() + minutos * 60_000);
}

export function minutosUteisEntre(de: Date, ate: Date, e: Expediente, feriados: Feriado[]): number {
  if (ate <= de) return 0;
  if (!e.ativo || e.dias.length === 0) return Math.round((ate.getTime() - de.getTime()) / 60_000);
  const fer = new Set(feriados.map((f) => f.data));
  let ms = 0;
  const dia = new Date(de); dia.setHours(0, 0, 0, 0);
  while (dia <= ate) {
    for (const [ini, fim] of janelas(e, fer, dia)) {
      const a = Math.max(ini, de.getTime()), b = Math.min(fim, ate.getTime());
      if (b > a) ms += b - a;
    }
    dia.setDate(dia.getDate() + 1);
  }
  return Math.round(ms / 60_000);
}
