// Giữ sẵn các file của trang để mở được khi không có mạng. KHÔNG giữ dữ liệu: mọi yêu cầu tới Google đi thẳng, không qua đây.
// Có mạng thì luôn lấy bản mới nhất; mất mạng mới dùng bản đã giữ.
const TEN = 'theo-doi-v1';
const TEP = ['./', 'index.html', 'app.js', 'style.css', 'config.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(TEN).then(c => c.addAll(TEP)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('theo-doi-') && k !== TEN).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok && !r.redirected) { const b = r.clone(); caches.open(TEN).then(c => c.put(u.origin + u.pathname, b)); }
    return r;
  }).catch(() => caches.match(u.origin + u.pathname)));
});
