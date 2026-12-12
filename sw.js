/* Offline support: the page and its code are fetched fresh when online; fonts, Quran data and azkar pages are kept after the first visit. */
const C = 'khatma-v18';
const SHELL = ['./', 'index.html', 'app.js', 'data/days.json', 'fonts/naskh-regular-2.0.ttf', 'fonts/naskh-bold-2.0.ttf', 'icon-192.png', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin || u.pathname.includes('/api/')) return;
  const fresh = r.mode === 'navigate' || /(\/|index\.html|app\.js|days\.json)$/.test(u.pathname);
  if (fresh) {
    /* newest copy from the network, but never a white page: after 2.5 s use the saved copy */
    const saved = () => caches.match(r, {ignoreSearch: true}).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : undefined));
    e.respondWith(new Promise(res => {
      let done = false; const give = x => { if (!done && x) { done = true; res(x); } };
      fetch(r.url, {cache: 'no-cache'}).then(x => { if (x.ok) { const cp = x.clone(); caches.open(C).then(c => c.put(r, cp)); } give(x); })
        .catch(() => saved().then(m => m ? give(m) : give(Response.error())));
      setTimeout(() => saved().then(give), 2500);
    }));
    return;
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(x => { if (x.ok) { const cp = x.clone(); caches.open(C).then(c => c.put(r, cp)); } return x; })));
});
