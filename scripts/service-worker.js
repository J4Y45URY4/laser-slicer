/* ASSETS_AND_VERSION */

const scope = new URL(self.registration.scope)
const cachePrefix = 'laserslicer:' + scope.pathname + ':'
const cacheName = cachePrefix + VERSION
const shell = new URL('index.html', scope).href
const knownFiles = new Set(ASSETS.map((file) => new URL(file, scope).href))

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...knownFiles])))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  if (
    request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === new URL(shell).pathname)
  ) {
    // A controlled navigation uses the index corresponding to the cached assets.
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(shell)) ?? fetch(request)),
    )
    return
  }
  if (knownFiles.has(url.href)) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request)),
    )
  }
})
