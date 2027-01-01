// 인터넷 없이 앱을 여는 서비스 워커. HTML에 적힌 파일과, 그 파일들이 나중에 부르는 파일까지 보관한다.
const CACHE = 'workout'
const FIXED = ['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png']

const load = async (cache, url) => {
  // 이름에 해시가 없는 아이콘과 manifest는 바뀔 수 있어 매번 새로 받는다.
  const hit = url.startsWith('/_next/static/') && (await cache.match(url))
  if (hit) return hit
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} ${response.status}`)
  await cache.put(url, response.clone())
  return response
}

/** 스크립트 안에 적힌 다른 스크립트 주소를 따라가며 모두 받는다. Vercel에서는 chunks 앞에 immutable/이 붙는다. */
async function loadAll(cache, urls) {
  const seen = new Set()
  let batch = urls
  while (batch.length) {
    for (const url of batch) seen.add(url)
    const texts = await Promise.all(batch.map(async (url) => {
      const response = await load(cache, url)
      return url.endsWith('.js') ? response.text() : ''
    }))
    const found = texts.flatMap((text) => text.match(/static\/[\w.~\/-]*chunks\/[\w.~-]+\.(?:js|css)/g) ?? [])
    batch = [...new Set(found.map((path) => `/_next/${path}`))].filter((url) => !seen.has(url))
  }
  return [...seen]
}

async function refresh() {
  const response = await fetch('/', { cache: 'no-store' })
  if (!response.ok) throw new Error(`HTML ${response.status}`)
  const html = await response.clone().text()
  const linked = [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) ?? [])]
  const cache = await caches.open(CACHE)
  // 파일을 모두 받은 뒤에만 HTML을 바꾼다. 중간에 끊기면 예전 버전이 그대로 남는다.
  const assets = await loadAll(cache, [...linked, ...FIXED])
  await cache.put('/', response)
  const keep = new Set([...assets, '/'].map((url) => new URL(url, location.origin).href))
  for (const request of await cache.keys()) if (!keep.has(request.url)) await cache.delete(request)
}

self.addEventListener('install', (event) => {
  event.waitUntil(refresh().then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (request.mode === 'navigate' && url.pathname === '/') {
    event.waitUntil(refresh().catch(() => {}))
    event.respondWith(caches.match('/').then((hit) => hit ?? fetch(request)))
  } else if (url.pathname.startsWith('/_next/static/') || FIXED.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)))
  }
})
