// 한 번 연 페이지·사진을 휴대폰에 저장해 두고, 인터넷이 끊기면 저장본을 보여 준다.
// 페이지는 인터넷을 먼저(새 내용 우선), 사진·글꼴은 저장본을 먼저 쓴다.
// '이 코스 미리 저장'으로 담은 것은 guide-saved에 따로 있고, 새 판이 올라와도 지우지 않는다.
const CACHE = 'guide-mxhd3tkw';
const SAVED = 'guide-saved';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== SAVED) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isPage = req.mode === 'navigate' || /\.(html|js|css)$/.test(url.pathname) || url.pathname.endsWith('/');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (isPage) {
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        return (await cache.match(req, { ignoreSearch: true })) || (await caches.match(req, { ignoreSearch: true })) || Response.error();
      }
    }
    const hit = (await cache.match(req)) || (await caches.match(req));
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  })());
});
