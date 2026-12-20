// The website keeps the places a visitor opened in the storage of their browser. This answers requests for them as if they lay on the server.
const STORE = 'terrascape-places', OWN = new URL('places/', self.registration.scope).href;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { const url = e.request.url.split(/[?#]/)[0]; if (e.request.method !== 'GET' || !url.startsWith(OWN)) return; e.respondWith(caches.open(STORE).then(c => c.match(url)).then(r => r || new Response('Not here', { status: 404 }))); });
