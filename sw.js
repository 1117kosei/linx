// Linx: オフラインでも開けるようにアプリ本体をキャッシュする
const CACHE = 'linx-v142';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// 本体はネット優先、つながらなければキャッシュ。
// 画面を開くときは no-cache で必ず新しい版があるか聞く（GitHub Pages は10分間、前の版をブラウザに残すため）。
// フォントなどはキャッシュ優先。
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' || url.origin === location.origin) {
    e.respondWith(fetch(req, req.mode === 'navigate' ? { cache: 'no-cache' } : undefined).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return r; }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  if (url.host.includes('fonts.g')) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res; })));
  }
});

// 通知（supabase/functions/push が送る）。つつかれたとき（アイコンに今日つつかれた人数もつける）と、チャットのメッセージが届いたとき
let shown = Promise.resolve();
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch { /* 中身が読めなくても、通知は必ず出す決まり */ }
  const badge = m.count && self.navigator.setAppBadge ? self.navigator.setAppBadge(m.count).catch(() => {}) : null;
  // 続けて届いたときに前のメッセージが上に残らないように、届いた順に1つずつ出す
  shown = shown.then(() => self.registration.showNotification(m.title || 'Linx', { body: m.body || '', tag: m.tag, renotify: m.kind === 'chat' && !!m.tag, icon: 'icons/icon-192.png', data: { kind: m.kind, id: m.id } })).catch(() => {});
  e.waitUntil(Promise.all([badge, shown]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { kind, id } = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    // デモ版や前の版（v1）の画面ではなく、本物の画面を探す
    const open = cs.find(c => new URL(c.url).pathname.replace(/index\.html$/, '') === new URL(self.registration.scope).pathname);
    if (!open) return self.clients.openWindow(id ? './?chat=' + encodeURIComponent(id) : './');
    if (id) open.postMessage({ kind, id });
    return open.focus();
  }));
});
