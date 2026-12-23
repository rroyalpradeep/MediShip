// Only exact static URLs in this project's scope are eligible for offline use.
const prefix = "mediship-" + self.registration.scope + "-";
const version = prefix + "v3";
const files = [
  "./",
  "index.html",
  "about.html",
  "contact.html",
  "logo.svg",
  "empty.svg",
  "manifest.webmanifest",
  "style.css",
  "script.js",
  "catalog.js",
  "clinical.js",
  "document.js",
  "ui.js",
  "medicines.js",
  "medicines.json",
  "vendor/coverage.js",
  "vendor/icons.svg",
  "vendor/inter.woff2",
  "vendor/pdfmake.min.js",
  "vendor/vfs_fonts.js",
].map((path) => new URL(path, self.registration.scope).href);
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(files))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== version) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  // SVG symbol fragments identify elements inside the same cached file.
  const url = request.url.split("#")[0];
  if (request.method !== "GET" || !files.includes(url)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(version).catch(() => null);
      if (!cache) return fetch(request);
      if (!navigator.onLine)
        return (await cache.match(url)) || Response.error();
      try {
        const response = await fetch(request);
        if (response.ok && !response.redirected)
          await cache.put(url, response.clone()).catch(() => {});
        if (response.ok) return response;
        return (await cache.match(url)) || response;
      } catch {
        return (await cache.match(url)) || Response.error();
      }
    })(),
  );
});
