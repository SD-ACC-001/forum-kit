/* Forum Kit service worker: keeps the app itself available with no signal. Data always comes live from the database. */
const CACHE = "forumkit-v2";
const SHELL = ["./", "index.html", "app.css", "app.js", "config.js", "seed.json", "manifest.webmanifest",
  "icon-192.png", "apple-touch-icon.png", "icon.svg",
  "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js",
  "https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js"];
const LIBS = SHELL.filter(u => u.startsWith("https://"));
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (LIBS.includes(e.request.url)) return e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  if (u.origin !== location.origin) return;  // API, Google sign-in, fonts: straight to network
  // network first, fall back to cache: crew always get the newest app when they have signal
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
