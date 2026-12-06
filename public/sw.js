self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(
      '<body style="background:#09090b;color:#fff;font-family:sans-serif;padding:40px"><h2>No internet</h2><p>Connect to the internet and reload. Your saved records are safe.</p></body>',
      { headers: { 'Content-Type': 'text/html' } })));
  }
});
