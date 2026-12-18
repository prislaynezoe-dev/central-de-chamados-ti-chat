// Supabase Edge Function "push": envia as notificações push do ELO (aparecem mesmo com o ELO fechado).
// É chamada pelo próprio banco (pg_net) a cada mensagem do chat, a cada aviso de chamado e quando
// o alarme de uma nota chega na hora. Veja docs/ATUALIZACAO-V19.md.
// Segredos (Edge Functions → Secrets): PUSH_SEGREDO, VAPID_CHAVES e, opcional, APP_URL.
// IMPORTANTE: desligue "Verify JWT" nesta função (quem protege é o PUSH_SEGREDO).
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const SEGREDO = Deno.env.get('PUSH_SEGREDO') ?? '';
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://central-de-chamados-ti-chat.vercel.app').replace(/\/$/, '');

let servidor: webpush.ApplicationServer | null = null;
async function appServer() {
  if (!servidor) {
    const chaves = await webpush.importVapidKeys(JSON.parse(Deno.env.get('VAPID_CHAVES') ?? 'null'));
    servidor = await webpush.ApplicationServer.new({ contactInformation: APP_URL, vapidKeys: chaves });
  }
  return servidor;
}

type Aviso = {
  tipo: 'mensagem' | 'notificacao' | 'nota';
  titulo: string;
  texto: string;
  url: string;
  tag: string;
  fixo?: boolean; // fica na tela até a pessoa clicar (alarme)
};

const corta = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const primeiroNome = (n?: string | null) => (n ?? 'Alguém').split(' ')[0];

async function montar(tipo: string, id: number): Promise<{ para: string[]; aviso: Aviso } | null> {
  if (tipo === 'mensagem') {
    const { data: m } = await db.from('mensagens').select('id, canal_id, autor_id, texto, anexo_nome, removida').eq('id', id).single();
    if (!m || m.removida) return null;
    const [{ data: canal }, { data: autor }, { data: membros }] = await Promise.all([
      db.from('canais').select('id, nome, tipo, arquivado').eq('id', m.canal_id).single(),
      db.from('profiles').select('nome').eq('id', m.autor_id).maybeSingle(),
      db.from('canal_membros').select('usuario_id, silenciado, profiles!inner(ativo)').eq('canal_id', m.canal_id),
    ]);
    if (!canal || canal.arquivado) return null;
    // deno-lint-ignore no-explicit-any
    const para = (membros ?? []).filter((x: any) => x.usuario_id !== m.autor_id && !x.silenciado && x.profiles?.ativo).map((x: any) => x.usuario_id);
    const onde = canal.tipo === 'direto' ? '' : canal.tipo === 'grupo' ? ` em ${canal.nome}` : ` em #${canal.nome}`;
    return {
      para,
      aviso: {
        tipo: 'mensagem',
        titulo: `${canal.tipo === 'direto' ? autor?.nome ?? 'Mensagem nova' : primeiroNome(autor?.nome)}${onde}`,
        texto: m.texto ? corta(m.texto, 180) : `📎 ${m.anexo_nome ?? 'Anexo'}`,
        url: `/chat/${m.canal_id}`,
        tag: `chat-${m.canal_id}`,
      },
    };
  }
  if (tipo === 'notificacao') {
    const { data: n } = await db.from('notificacoes').select('id, usuario_id, titulo, texto, link, chamado_id').eq('id', id).single();
    if (!n) return null;
    return {
      para: [n.usuario_id],
      aviso: { tipo: 'notificacao', titulo: n.titulo, texto: corta(n.texto ?? '', 180), url: n.link ?? '/', tag: `chamado-${n.chamado_id ?? n.id}` },
    };
  }
  if (tipo === 'nota') {
    const { data: n } = await db.from('notas_chat').select('id, canal_id, autor_id, texto, concluida, alarme_visto_em').eq('id', id).single();
    if (!n || n.concluida || n.alarme_visto_em) return null;
    return {
      para: [n.autor_id],
      aviso: { tipo: 'nota', titulo: '⏰ Lembrete do ELO', texto: corta(n.texto, 220), url: `/chat/${n.canal_id}?nota=${n.id}`, tag: `nota-${n.id}`, fixo: true },
    };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  if (!SEGREDO || req.headers.get('x-elo-segredo') !== SEGREDO) return new Response('não autorizado', { status: 401 });

  let corpo: { tipo?: string; id?: number };
  try { corpo = await req.json(); } catch { return new Response('corpo inválido', { status: 400 }); }
  if (!corpo.tipo || !Number.isInteger(corpo.id)) return new Response('corpo inválido', { status: 400 });

  const r = await montar(corpo.tipo, corpo.id!);
  if (!r || r.para.length === 0) return Response.json({ enviados: 0 });

  const { data: inscricoes } = await db.from('push_inscricoes').select('id, endpoint, p256dh, auth').in('usuario_id', r.para);
  if (!inscricoes?.length) return Response.json({ enviados: 0 });

  const as = await appServer();
  const texto = JSON.stringify(r.aviso);
  let enviados = 0;
  const vencidas: number[] = [];
  await Promise.all(inscricoes.map(async (i) => {
    try {
      await as.subscribe({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } })
        .pushTextMessage(texto, { urgency: webpush.Urgency.High, ttl: r.aviso.tipo === 'nota' ? 86400 : 43200 });
      enviados++;
    } catch (e) {
      // navegador desinstalado, avisos desligados ou inscrição trocada: apaga
      if (e instanceof webpush.PushMessageError && [404, 410].includes(e.response.status)) vencidas.push(i.id);
      else console.error('push falhou', String(e));
    }
  }));
  if (vencidas.length) await db.from('push_inscricoes').delete().in('id', vencidas);
  return Response.json({ enviados, removidas: vencidas.length });
});
