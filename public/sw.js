/* ELO · service worker das notificações push.
   Recebe os avisos do servidor e mostra o banner do Windows/macOS/Android
   mesmo com o ELO fechado. Não guarda nada em cache. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: 'ELO', texto: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Com o ELO aberto e na frente, o próprio app já avisa (som + aviso na tela).
    // Alarme de nota aparece sempre.
    const olhando = janelas.some((c) => c.visibilityState === 'visible' && c.focused);
    if (olhando && d.tipo !== 'nota') return;
    await self.registration.showNotification(d.titulo || 'ELO', {
      body: d.texto || '',
      icon: '/icone-512.png',
      badge: '/favicon.png',
      tag: d.tag || undefined,
      renotify: !!d.tag,              // avisa de novo a cada mensagem, não só na primeira
      requireInteraction: !!d.fixo,   // alarme fica na tela até a pessoa clicar
      vibrate: d.fixo ? [400, 200, 400, 200, 400] : [150],
      data: { url: d.url || '/' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const aberta = janelas.find((c) => new URL(c.url).origin === self.location.origin);
    if (aberta) {
      await aberta.focus();
      aberta.postMessage({ tipo: 'abrir', url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
