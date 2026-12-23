// Offline shell for /journey. API traffic is never cached.
const CACHE = "saathi-shell-v2";
const PAGE = "/journey";
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll([PAGE, "/journey.webmanifest", "/icon.svg"])).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

// Files loaded before this worker took control are sent by the page.
self.addEventListener("message", (e) => {
  if (e.data?.type !== "keep") return;
  const urls = e.data.urls.filter((u) => cacheable(new URL(u)));
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(urls.map(async (u) => { if (!(await c.match(u))) await c.add(u).catch(() => {}); }))).then(() => e.source?.postMessage({ type: "kept" })));
});
const cacheable = (u) => u.origin === self.location.origin && (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/ocr/"));

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (cacheable(u)) {
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })));
  } else if (e.request.mode === "navigate" && u.pathname === PAGE) {
    e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(PAGE, copy)); } return r; }).catch(() => caches.match(PAGE)));
  } else if (["/journey.webmanifest", "/icon.svg"].includes(u.pathname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request)));
  }
});
