// El juego se guarda entero en el teléfono: abre al momento, también sin señal o con el servidor dormido.
const CACHE = 'sabichoso-2';
const PAGE = '/';
const LIST = '/piezas';
/** Con el servidor dormido, el alojamiento contesta con una pantalla suya. Solo vale la del juego, que trae esta marca. */
const ours = (r) => r.ok && r.headers.has('x-sabichoso');

/** Una versión se guarda cuando ya están todas sus piezas. Las de la anterior se sueltan la próxima vez: puede que se estén usando. */
async function keep(r) {
  const c = await caches.open(CACHE);
  const text = await r.clone().text();
  const was = await c.match(PAGE);
  if (was && (await was.text()) === text) {
    const list = await (await c.match(LIST)).json();
    const old = (await c.keys()).filter((k) => ![PAGE, LIST, ...list].includes(new URL(k.url).pathname));
    await Promise.all(old.map((k) => c.delete(k)));
    return;
  }
  const list = await fetch(LIST).then((x) => x.json());
  // Si justo ahora se publicó otra, estas piezas no son las suyas: se guardará la próxima vez.
  if (!(text.match(/\/assets\/[\w.-]+/g) || []).every((u) => list.includes(u))) return;
  const bring = async (u) => (await c.match(u)) || c.add(u);
  const photo = (u) => u.endsWith('.webp');
  await Promise.all(list.filter((u) => !photo(u)).map(bring));
  await c.put(LIST, new Response(JSON.stringify(list)));
  await c.put(PAGE, r);
  // Las fotos de los iconos, después y de pocas en pocas: sin ellas se juega igual, con el dibujo plano.
  const rest = self.navigator.connection && self.navigator.connection.saveData ? [] : list.filter(photo);
  await Promise.all([0, 1, 2, 3].map(async () => { while (rest.length) await bring(rest.shift()).catch(() => {}); }));
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(fetch(PAGE).then((r) => ours(r) && keep(r)).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate' && url.pathname === PAGE) {
    // Primero la red, para tener siempre la última versión. Si tarda, no hay o contesta otro, la guardada.
    let good;
    const net = fetch(e.request).then((r) => { if (ours(r)) good = r.clone(); return r; });
    e.waitUntil(net.then(() => good && keep(good)).catch(() => {}));
    e.respondWith((async () => {
      const saved = await caches.match(PAGE);
      if (!saved) return net;
      const r = await Promise.race([net.catch(() => null), new Promise((ok) => setTimeout(ok, 1500))]);
      return r && ours(r) ? r : saved;
    })());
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
