/** Notificações push: o servidor do ELO avisa mesmo com o ELO fechado (como o Outlook).
 *  Usa o service worker /sw.js e a chave pública guardada no banco (push_config). */
import { supabase } from './supabase';
import { irPara } from './aviso-tela';

export type EstadoPush = 'ligado' | 'desligado' | 'bloqueado' | 'indisponivel' | 'sem-servidor';

export const suportaPush = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!supabase;

/** true quando este navegador recebe push (então o app não precisa mostrar o aviso do sistema ele mesmo) */
let pushAtivo = false;
export const pushLigadoNesteNavegador = () => pushAtivo;

let registro: Promise<ServiceWorkerRegistration | null> | null = null;
function registrar() {
  registro ??= navigator.serviceWorker.register('/sw.js').catch(() => null);
  return registro;
}

function chaveParaBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function chavePublica(): Promise<string | null> {
  const { data } = await supabase!.rpc('chave_push_publica');
  return (data as string | null) || null;
}

function nomeNavegador() {
  const ua = navigator.userAgent;
  const nav = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const so = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Mac OS/.test(ua) ? 'Mac' : '';
  return `${nav}${so ? ` · ${so}` : ''}`;
}

async function salvar(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await supabase!.rpc('salvar_inscricao_push', {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_navegador: nomeNavegador(),
  });
  if (error) throw new Error('Não conseguimos ativar os avisos agora. Tente de novo em instantes.');
}

/** Estado atual, sem pedir nada à pessoa */
export async function estadoPush(): Promise<EstadoPush> {
  if (!suportaPush()) return 'indisponivel';
  if (Notification.permission === 'denied') return 'bloqueado';
  const reg = await registrar();
  if (!reg) return 'indisponivel';
  const sub = await reg.pushManager.getSubscription();
  pushAtivo = !!sub && Notification.permission === 'granted';
  if (pushAtivo) return 'ligado';
  if (!(await chavePublica())) return 'sem-servidor';
  return 'desligado';
}

/** Pede a permissão (se preciso) e inscreve este navegador */
export async function ativarPush(): Promise<EstadoPush> {
  if (!suportaPush()) return 'indisponivel';
  const permissao = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permissao === 'denied') return 'bloqueado';
  if (permissao !== 'granted') return 'desligado';
  const chave = await chavePublica();
  if (!chave) return 'sem-servidor';
  const reg = await registrar();
  if (!reg) return 'indisponivel';
  let sub = await reg.pushManager.getSubscription();
  // chave do servidor trocou: refaz a inscrição
  if (sub && sub.options.applicationServerKey) {
    const atual = new Uint8Array(sub.options.applicationServerKey);
    const nova = chaveParaBytes(chave);
    if (atual.length !== nova.length || atual.some((b, i) => b !== nova[i])) { await sub.unsubscribe(); sub = null; }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(chave) });
  await salvar(sub);
  pushAtivo = true;
  return 'ligado';
}

/** Ao entrar: se a pessoa já tinha liberado os avisos, deixa este navegador ligado à conta dela */
export async function sincronizarPush() {
  if (!suportaPush()) return;
  try {
    await registrar();
    if (Notification.permission === 'granted') await ativarPush();
  } catch {
    /* sem push: o app continua avisando enquanto estiver aberto */
  }
}

/** Ao sair: este navegador deixa de receber os avisos da conta (computador compartilhado) */
export async function desligarPushNesteNavegador() {
  if (!suportaPush()) return;
  try {
    const reg = await registrar();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await supabase!.rpc('remover_inscricao_push', { p_endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } catch { /* tudo bem */ }
  pushAtivo = false;
}

// Clique no banner com o ELO já aberto: o service worker pede para ir à tela certa
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.tipo === 'abrir' && typeof e.data.url === 'string') {
      const u = new URL(e.data.url, location.origin);
      if (u.origin === location.origin) irPara(u.pathname + u.search);
    }
  });
}
