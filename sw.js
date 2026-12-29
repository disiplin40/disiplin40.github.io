const CACHE = "disiplin-v22";
const SHELL = ["./", "./index.html", "./styles.css", "./app.js", "./backup.js", "./cards.js", "./report.js", "./picker.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./favicon-16.png", "./favicon-32.png", "./logo-1c.svg",
  "./fonts/archivo-narrow.woff2", "./fonts/archivo-poster.woff2", "./fonts/archivo-wide.woff2", "./fonts/besley.woff2", "./fonts/franklin-black.woff2", "./fonts/jost.woff2", "./fonts/martian-mono.woff2", "./fonts/national-park.woff2", "./fonts/newsreader-display.woff2", "./fonts/newsreader-text.woff2", "./fonts/public-sans.woff2"];
// GitHub Pages lets the browser reuse files for 10 minutes, so a plain fetch here could store the previous version.
const fresh = url => new Request(url, {cache: "reload"});
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(fresh)))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k!==CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      // The Google Fonts stylesheet is fetched without CORS, so its response is opaque (status 0) yet still worth keeping.
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match("./index.html")))
  );
});
