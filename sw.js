/* Forum Kit service worker: keeps the app itself available with no signal. Data always comes live from the database. */
const CACHE = "forumkit-v10";
const SHELL = ["./", "index.html", "app.css", "app.js", "config.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "apple-touch-icon.png",
  "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js",
  "https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js"];
const LIBS = SHELL.filter(u => u.startsWith("https://"));
// cache each file on its own so one missing file can never block an update
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, {cache: "reload"})).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (LIBS.includes(e.request.url)) return e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  if (u.origin !== location.origin) return;  // API, Google sign-in: straight to network
  // network first, skipping the browser's own cache, so crew always get the newest app when they have signal
  e.respondWith(fetch(e.request, {cache: "no-cache"}).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, {ignoreSearch:true}).then(r => r || caches.match("index.html"))));
});
