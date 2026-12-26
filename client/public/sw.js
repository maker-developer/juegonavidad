// La página se pide siempre a la red, para no quedarse en una versión vieja; lo demás lleva su huella en el nombre.
const CACHE = 'sabichoso-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate' && url.pathname === '/') {
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/', copy))); }
      return r;
    }).catch(() => caches.match('/').then((r) => r || Response.error())));
  } else if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
      return r;
    })));
  }
});
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* sin datos */ }
  const badge = d.n && self.navigator.setAppBadge ? self.navigator.setAppBadge(d.n).catch(() => {}) : null;
  // Sin mirar la lista de avisos aquí: Chrome borra los que aún se están mostrando.
  e.waitUntil(Promise.all([badge,
    self.registration.showNotification(d.title || 'Sabichoso', {
      body: d.body || '', tag: d.tag, renotify: !!d.tag, icon: d.icon || '/icono-192.png', badge: '/insignia-96.png', lang: 'es', timestamp: Date.now(),
      vibrate: d.tag === 'turno' ? [120, 60, 120, 60, 200] : [90, 50, 90], data: { url: d.url || '/' }, actions: d.go ? [{ action: 'ir', title: d.go }] : [],
    })]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (all) => {
    // A quien está en una sala no se le cambia de página: la invitación ya le salió dentro.
    if (all[0]) { await all[0].focus(); all[0].postMessage({ url }); } else await self.clients.openWindow(url);
  }));
});
