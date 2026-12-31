const CACHE_PREFIX = "umbra-ink-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v10`;
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./flip-card.css",
  "./flip-card.js",
  "./qr-flip.css",
  "./qr-flip.js",
  "./celebration.css",
  "./celebration.js",
  "./reward-reveal.css",
  "./audio-manager.js",
  "./reward-reveal.js",
  "./app.js",
  "./sounds/card-open.wav",
  "./sounds/stamp.wav",
  "./sounds/glow.wav",
  "./sounds/progress.wav",
  "./sounds/reward.wav",
  "./sounds/button.wav",
  "./sounds/flip.wav",
  "./manifest.webmanifest",
  "./umbra-card-bg.png",
  "./umbra-ink-logo.webp",
  "./1796765860569.jpg",
  "./1796765905195.jpg"
];
const SHELL_PATHS = new Set(APP_SHELL.map(path => new URL(path, self.registration.scope).pathname));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put("./index.html", response.clone());
        return response;
      } catch {
        return (await cache.match("./index.html")) || Response.error();
      }
    })());
    return;
  }

  if (!SHELL_PATHS.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return (await cache.match(request)) || Response.error();
    }
  })());
});
