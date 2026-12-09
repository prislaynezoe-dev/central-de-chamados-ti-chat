import type { Chamado, Prioridade, Status, Urgencia } from './types';

export const STATUS: Record<Status, { rotulo: string; classe: string; ponto: string }> = {
  aberto: { rotulo: 'Aberto', classe: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-100', ponto: 'bg-slate-500' },
  em_atendimento: { rotulo: 'Em atendimento', classe: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-100', ponto: 'bg-blue-600' },
  aguardando: { rotulo: 'Aguardando você', classe: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-100', ponto: 'bg-amber-600' },
  resolvido: { rotulo: 'Resolvido', classe: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-100', ponto: 'bg-green-600' },
};
/** Na visão da T.I., "Aguardando você" significa aguardando o solicitante */
export const ROTULO_STATUS_TI: Record<Status, string> = {
  aberto: 'Aberto', em_atendimento: 'Em atendimento', aguardando: 'Aguardando solicitante', resolvido: 'Resolvido',
};
export const ORDEM_STATUS: Status[] = ['aberto', 'em_atendimento', 'aguardando', 'resolvido'];

export const URGENCIA: Record<Urgencia, { rotulo: string; ajuda: string }> = {
  consigo: { rotulo: 'Consigo trabalhar', ajuda: 'É chato, mas dá para seguir.' },
  atrapalha: { rotulo: 'Atrapalha meu trabalho', ajuda: 'Estou perdendo tempo por causa disso.' },
  parado: { rotulo: 'Estou parado', ajuda: 'Não consigo trabalhar até resolver.' },
};

export const PRIORIDADE: Record<Prioridade, { rotulo: string; classe: string }> = {
  baixa: { rotulo: 'Baixa', classe: 'text-gray-600 dark:text-slate-300' },
  media: { rotulo: 'Média', classe: 'text-blue-800 dark:text-blue-200' },
  alta: { rotulo: 'Alta', classe: 'text-red-700 font-semibold dark:text-red-300' },
};

export function atrasado(c: Chamado, agora = Date.now()) {
  // enquanto aguarda o solicitante, o relógio do prazo não conta contra a T.I.
  return c.status !== 'resolvido' && c.status !== 'aguardando' && !!c.prazo_em && new Date(c.prazo_em).getTime() < agora;
}

const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

export function relativo(iso: string, agora = Date.now()) {
  const seg = (new Date(iso).getTime() - agora) / 1000;
  const abs = Math.abs(seg);
  if (abs < 60) return 'agora mesmo';
  if (abs < 3600) return rtf.format(Math.round(seg / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seg / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(seg / 86400), 'day');
  return dataCurta(iso);
}

export function dataCurta(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function dataHora(iso: string) {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86400_000);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === hoje.toDateString()) return `Hoje, ${hora}`;
  if (d.toDateString() === ontem.toDateString()) return `Ontem, ${hora}`;
  return `${dataCurta(iso)}, ${hora}`;
}

export function textoPrazo(c: Chamado, agora = Date.now()) {
  if (c.status === 'resolvido') return c.resolvido_em ? `Resolvido ${relativo(c.resolvido_em, agora)}` : 'Resolvido';
  if (!c.prazo_em) return '—';
  if (c.status === 'aguardando') return 'Pausado (aguardando)';
  const p = new Date(c.prazo_em).getTime();
  if (p < agora) return `Venceu ${relativo(c.prazo_em, agora)}`;
  return `Vence ${relativo(c.prazo_em, agora)}`;
}

export function titulo(c: Pick<Chamado, 'descricao'>) {
  const linha = c.descricao.split('\n')[0];
  return linha.length > 90 ? `${linha.slice(0, 87)}…` : linha;
}

export function primeiroNome(nome: string) {
  return nome.split(' ')[0];
}

export function saudacao(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export function minutosParaTexto(min: number | null) {
  if (min == null) return '—';
  if (min < 60) return `${Math.round(min)} min`;
  if (min < 60 * 24) return `${(min / 60).toFixed(1).replace('.', ',')} h`;
  return `${(min / 1440).toFixed(1).replace('.', ',')} dias`;
}

/** Frase de "próximo passo" para o colaborador nunca ficar sem saber o que acontece */
export function proximoPasso(c: Chamado) {
  switch (c.status) {
    case 'aberto':
      return c.prioridade === 'alta'
        ? 'Seu pedido está no topo da fila. A T.I. vai falar com você o quanto antes.'
        : 'Seu pedido está na fila. Você recebe um e-mail assim que alguém começar o atendimento.';
    case 'em_atendimento':
      return c.responsavel_nome
        ? `${primeiroNome(c.responsavel_nome)} está cuidando disso. Qualquer novidade aparece aqui e no seu e-mail.`
        : 'A T.I. está cuidando disso. Qualquer novidade aparece aqui e no seu e-mail.';
    case 'aguardando':
      return 'A T.I. precisa de uma resposta sua para continuar. Escreva logo abaixo.';
    case 'resolvido':
      return c.avaliacao ? 'Obrigado pela avaliação! Se o problema voltar, é só reabrir.' : 'Deu certo? Conte para a gente como foi.';
  }
}
