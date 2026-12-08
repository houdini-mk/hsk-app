// Service Worker: App-Dateien und Daten zwischenspeichern (offline nutzbar).
const VERSION = 'hsk-web-4';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.svg', 'firebase-config.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return; // Teilabrufe (Audio) direkt ans Netz
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Firebase etc. direkt ans Netz
  // Striche, Aufnahmen und Grunddaten ändern sich selten: zuerst Zwischenspeicher.
  // Programmdateien und Lerninhalte (data/path): zuerst Netz, damit Korrekturen ankommen.
  const isStatic = url.pathname.includes('/data/') && !url.pathname.includes('/data/path/') && !url.pathname.endsWith('audio/index.json');
  e.respondWith(isStatic ? cacheFirst(req) : networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.status === 200) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req)) || (req.mode === 'navigate' && (await cache.match('index.html'))) || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200) cache.put(req, res.clone());
  return res;
}
