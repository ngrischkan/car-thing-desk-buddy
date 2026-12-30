// Lets the app open without a connection. Always tries the network first, so updates show up right away.
const CACHE = "desk-buddy-1";
const SHELL = ["./", "style.css", "app.js", "buddy.js", "espn.js", "track.js", "teams.js", "manifest.webmanifest",
  "fonts/roboto-condensed.woff2", "fonts/silkscreen-400.woff2", "fonts/silkscreen-700.woff2", "icons/icon-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // scores always come live
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? caches.match("./") : Response.error())));
});
