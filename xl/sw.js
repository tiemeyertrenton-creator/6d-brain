// Lets the 6D Brain app open with no internet: keeps a copy of the app's own files and the libraries it uses.
// AI model downloads are NOT handled here (the AI keeps those in its own storage).
const CACHE = 'sw6d-app-v2';   // own name, so the brain helper's cache clean-up never deletes it
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if ((k.startsWith('xl-app-') || k.startsWith('sw6d-app-')) && k !== CACHE) await caches.delete(k);
  await self.clients.claim(); })()));
const LIBS = /^(https:\/\/(cdn\.jsdelivr\.net|esm\.run|fonts\.googleapis\.com|fonts\.gstatic\.com)\/)/;
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range')) return;
  const mine = u.origin === location.origin && u.pathname.startsWith(new URL('./', location).pathname);
  if (!mine && !LIBS.test(r.url)) return;
  if (/\.(gguf|wasm)$/i.test(u.pathname) && !mine) return;              // big AI files: leave to the AI's own storage
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = mine ? u.origin + u.pathname : r.url;
    try {                                                                 // newest version when online
      const res = await fetch(r); if (res.ok && (res.type === 'basic' || res.type === 'cors')) c.put(key, res.clone()); return res;
    } catch (err) { const hit = await c.match(key); if (hit) return hit; throw err; }
  })());
});
