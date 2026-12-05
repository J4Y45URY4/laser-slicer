import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

const target = process.argv[2] ?? process.env.PAGES_URL
assert(target, 'Pass the site URL or set PAGES_URL.')
const base = new URL(target.endsWith('/') ? target : target + '/')

async function asset(path, mime) {
  const url = new URL(path, base)
  assert(
    url.origin === base.origin && url.pathname.startsWith(base.pathname),
    'Asset is outside the site: ' + url,
  )
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) })
  assert(response.ok, 'Could not fetch ' + url + ' (HTTP ' + response.status + ')')
  const contentType = response.headers.get('content-type') ?? ''
  if (mime)
    assert(mime.test(contentType), 'Unexpected content type for ' + url + ': ' + contentType)
  return response
}

async function verify() {
  const html = await (await asset('', /text\/html/)).text()
  assert(html.includes('id="root"'), 'The hosted page is missing the app root.')
  const entry = /<script\b[^>]*\bsrc="([^"]+)"/.exec(html)?.[1]
  const css = /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/.exec(html)?.[1]
  const manifestPath = /<link\b[^>]*rel="manifest"[^>]*href="([^"]+)"/.exec(html)?.[1]
  assert(
    entry && css && manifestPath,
    'The hosted page is missing the compiled app, CSS, or install manifest.',
  )
  const manifest = await (await asset(manifestPath, /(?:json|manifest)/)).json()
  const manifestBase = new URL(manifestPath, base)
  assert.equal(new URL(manifest.start_url, manifestBase).href, base.href)
  assert.equal(new URL(manifest.scope, manifestBase).href, base.href)
  assert(manifest.icons.some(({ sizes }) => sizes === '192x192'))
  assert(manifest.icons.some(({ sizes }) => sizes === '512x512'))

  const worker = await (await asset('sw.js', /javascript/)).text()
  const workerAssets = /^const ASSETS = (.+)$/m.exec(worker)?.[1]
  assert(workerAssets, 'The service worker has no precache list.')
  const cached = JSON.parse(workerAssets)
  assert(cached.includes('index.html'), 'The service worker does not cache index.html.')
  const slicerWorker = cached.find((path) => /slicer\.worker-.*\.js$/.test(path))
  assert(slicerWorker, 'The slicer worker is missing from the offline cache.')
  for (const path of [entry, css, manifestPath]) {
    assert(
      cached.some((cachedPath) => new URL(cachedPath, base).href === new URL(path, base).href),
      'Required asset is missing from the cache: ' + path,
    )
  }
  await Promise.all([
    asset(entry, /javascript/),
    asset(css, /text\/css/),
    asset(slicerWorker, /javascript/),
    ...manifest.icons.map(({ src }) => asset(new URL(src, manifestBase), /image\/png/)),
  ])
  console.log(
    'Verified hosted app, CSS, slicer worker, manifest, icons, and offline asset list at ' + base,
  )
}

for (let attempt = 1; ; attempt++) {
  try {
    await verify()
    break
  } catch (error) {
    if (attempt === 6) throw error
    console.log('Hosted verification attempt ' + attempt + ': ' + error.message)
    await delay(3000)
  }
}
