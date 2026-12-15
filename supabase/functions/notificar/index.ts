// Supabase Edge Function: envia e-mails a cada mudança de chamado.
// É chamada por "Database Webhooks" do Supabase nas tabelas chamado_eventos e comentarios (INSERT).
// Variáveis (supabase secrets set ...): RESEND_API_KEY, EMAIL_REMETENTE, EMAIL_TI, APP_URL, WEBHOOK_SECRET
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const APP_URL = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '');
const REMETENTE = Deno.env.get('EMAIL_REMETENTE') ?? 'ELO <onboarding@resend.dev>';
const EMAIL_TI = Deno.env.get('EMAIL_TI') ?? '';

const STATUS: Record<string, string> = {
  aberto: 'Aberto',
  em_atendimento: 'Em atendimento',
  aguardando: 'Aguardando você',
  resolvido: 'Resolvido',
};
const FRASE_STATUS: Record<string, string> = {
  em_atendimento: 'A equipe de T.I. já está cuidando do seu pedido.',
  aguardando: 'Precisamos de uma informação sua para continuar. É só responder pelo link abaixo.',
  resolvido: 'Seu pedido foi resolvido! Conte para a gente como foi o atendimento, leva 5 segundos.',
  aberto: 'Seu pedido está na fila de atendimento.',
};

type Chamado = {
  id: number; protocolo: string; descricao: string; prioridade: string; status: string;
  solicitante: { nome: string; email: string } | null;
  responsavel: { nome: string; email: string } | null;
};

async function carregar(id: number): Promise<Chamado | null> {
  const { data } = await db
    .from('chamados')
    .select('id, protocolo, descricao, prioridade, status, solicitante:profiles!chamados_solicitante_id_fkey(nome, email), responsavel:profiles!chamados_responsavel_id_fkey(nome, email)')
    .eq('id', id)
    .single();
  return data as unknown as Chamado | null;
}

function html(titulo: string, corpo: string, ch: Chamado) {
  const link = `${APP_URL}/chamados/${ch.id}`;
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F7F8FA;font-family:Inter,Segoe UI,Arial,sans-serif;color:#1F2937">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <p style="margin:0 0 16px;font-weight:700;color:#0A2A66;letter-spacing:.08em">ELO</p>
    <div style="background:#fff;border-radius:16px;padding:24px">
      <h1 style="margin:0 0 8px;font-size:20px">${titulo}</h1>
      <p style="margin:0 0 16px;font-size:16px;line-height:1.5">${corpo}</p>
      <p style="margin:0 0 20px;font-size:14px;color:#4B5563">Protocolo #${ch.protocolo} · ${escapar(ch.descricao.slice(0, 120))}</p>
      <a href="${link}" style="display:inline-block;background:#1D4ED8;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Ver chamado</a>
    </div>
    <p style="margin:16px 0 0;font-size:12px;color:#6B7280">Você recebeu este e-mail porque participa deste chamado.</p>
  </div></body></html>`;
}

/** Compara sem vazar pelo tempo de resposta */
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function escapar(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

async function enviar(para: string | undefined | null, assunto: string, corpoHtml: string) {
  if (!para) return;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: REMETENTE, to: [para], subject: assunto, html: corpoHtml }),
  });
  if (!r.ok) console.error('Falha ao enviar e-mail', r.status, await r.text());
}

Deno.serve(async (req) => {
  // v18: sem WEBHOOK_SECRET configurado a função recusa tudo (antes aceitava qualquer chamada)
  const segredo = Deno.env.get('WEBHOOK_SECRET');
  if (!segredo || !iguais(req.headers.get('x-webhook-secret') ?? '', segredo)) {
    return new Response('não autorizado', { status: 401 });
  }
  if (req.method !== 'POST') return new Response('ignorado', { status: 405 });
  const { table, type, record } = await req.json();
  if (type !== 'INSERT' || !record) return new Response('ignorado');

  const ch = await carregar(record.chamado_id);
  if (!ch) return new Response('chamado não encontrado');
  const prefixo = `[#${ch.protocolo}]`;

  if (table === 'chamado_eventos') {
    if (record.tipo === 'criado') {
      await enviar(ch.solicitante?.email, `${prefixo} Recebemos seu pedido`,
        html('Recebemos seu pedido!', 'A equipe de T.I. vai olhar em breve. Você recebe um e-mail a cada novidade.', ch));
      const urg = ch.prioridade === 'alta' ? ' (URGENTE: pessoa parada)' : '';
      await enviar(EMAIL_TI, `${prefixo} Novo chamado${urg}`,
        html(`Novo chamado de ${escapar(ch.solicitante?.nome ?? '')}${urg}`, 'Um novo chamado entrou na fila.', ch));
    } else if (record.tipo === 'status') {
      await enviar(ch.solicitante?.email, `${prefixo} ${STATUS[record.para] ?? record.para}`,
        html(`Seu chamado agora está: ${STATUS[record.para] ?? record.para}`, FRASE_STATUS[record.para] ?? '', ch));
    } else if (record.tipo === 'responsavel' && record.para) {
      const { data: resp } = await db.from('profiles').select('email').eq('id', record.para).single();
      await enviar(resp?.email, `${prefixo} Chamado atribuído a você`,
        html('Um chamado foi atribuído a você', 'Dê uma olhada assim que puder.', ch));
    }
  }

  if (table === 'comentarios' && !record.interno) {
    const { data: autor } = record.autor_id
      ? await db.from('profiles').select('id, nome, email').eq('id', record.autor_id).single()
      : { data: null };
    const doSolicitante = autor && ch.solicitante && autor.email === ch.solicitante.email;
    const trecho = escapar(String(record.texto).slice(0, 300));
    if (doSolicitante) {
      await enviar(ch.responsavel?.email ?? EMAIL_TI, `${prefixo} Nova resposta de ${ch.solicitante?.nome}`,
        html(`${escapar(ch.solicitante?.nome ?? '')} respondeu`, `“${trecho}”`, ch));
    } else {
      await enviar(ch.solicitante?.email, `${prefixo} Nova mensagem da T.I.`,
        html(`${escapar(autor?.nome ?? 'ELO')} escreveu no seu chamado`, `“${trecho}”`, ch));
    }
  }

  return new Response('ok');
});
