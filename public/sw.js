/* Zhina Math offline application shell. Mathematical work stays on-device. */
const CACHE_PREFIX = "zhina-math-";
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const APP_SHELL = "/";
const NEVER_CACHE = ["/api/", "/auth/", "/__gate/", "/__grok/"];

function isSameOriginGet(request, url) {
  return request.method === "GET" && url.origin === self.location.origin;
}

function isPrivateOrDynamicPath(pathname) {
  return NEVER_CACHE.some((prefix) => pathname.startsWith(prefix));
}

async function cacheSuccessful(cache, request, response) {
  if (response && response.ok && (response.type === "basic" || response.type === "default")) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(APP_SHELL, { cache: "reload" });
      await cacheSuccessful(cache, APP_SHELL, response);
    } catch {
      // First installation needs a connection; keep installation non-fatal.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

// The page sends its already-loaded same-origin resources after registration.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "PRECACHE_URLS" || !Array.isArray(event.data.urls)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(event.data.urls.slice(0, 150).map(async (value) => {
      try {
        const url = new URL(value, self.location.origin);
        if (url.origin !== self.location.origin || isPrivateOrDynamicPath(url.pathname)) return;
        const request = new Request(url.href, { credentials: "same-origin" });
        const response = await fetch(request);
        await cacheSuccessful(cache, request, response);
      } catch {
        // An optional asset failing to cache must not break the app.
      }
    }));
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (!isSameOriginGet(request, url) || isPrivateOrDynamicPath(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        await cacheSuccessful(cache, APP_SHELL, response.clone());
        return response;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request)) || (await cache.match(APP_SHELL)) || Response.error();
      }
    })());
    return;
  }

  // Cache-first for versioned build assets; newly encountered assets are cached.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      return await cacheSuccessful(cache, request, response);
    } catch {
      return Response.error();
    }
  })());
});
