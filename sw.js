// Service Worker: macht die App offline nutzbar. Bei Änderungen an der Dateiliste CACHE hochzählen.
const CACHE = "ipad-wartung-v3";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "ipads.xlsx",
  "css/app.css",
  "js/main.js", "js/model.js", "js/views.js", "js/excel.js", "js/report.js", "js/util.js",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
  "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Immer zuerst das Netz (neueste Version), ohne Netz die gespeicherte Kopie.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const key = url.origin + url.pathname;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
        return res;
      })
      .catch(() => caches.match(key).then((hit) => hit || caches.match(e.request, { ignoreSearch: true })))
  );
});
