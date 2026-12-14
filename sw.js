// DueNext offline cache. Version follows the app and both legal pages.
const CACHE = "duenext-b9496e900fcc";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "privacy.html", "terms.html"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("duenext-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.searchParams.has("code") || url.searchParams.has("error")) return;
  // Pages: try the network first so updates arrive, fall back to the saved copy offline.
  if (req.mode === "navigate") {
    const page = ["privacy.html", "terms.html", "index.html", "./"].find(path =>
      url.pathname === new URL(path, self.registration.scope).pathname);
    if (!page || url.origin !== location.origin) return;
    const key = page === "./" ? "index.html" : page;
    event.respondWith(fetch(req).then(async res => {
      if (res.ok) {
        try { await (await caches.open(CACHE)).put(key, res.clone()); } catch (e) { /* Keep the live response. */ }
      }
      return res;
    }).catch(() => caches.match(key, {cacheName: CACHE})));
    return;
  }
  // App files and Google Fonts: serve saved copy, refresh it in the background.
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok || res.type === "opaque") cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    })));
  }
});
