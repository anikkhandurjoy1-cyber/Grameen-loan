// অ্যাপ সার্ভিস ওয়ার্কার — ইনস্টলযোগ্য অ্যাপ + দ্রুত খোলা
// index: আগে নেট (নতুন ভার্সন সাথে সাথে), না পেলে ক্যাশ; ?v= যুক্ত ফাইল: ক্যাশ থেকে (ভার্সন বদলালে নতুন)
const C = 'gaa-v3';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['/', '/logo.png', '/icon-192.png']).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (/firestore\.googleapis|identitytoolkit|securetoken|googleapis\.com\/(?!css)|imgbb|firebaseinstallations/.test(u.href)) return; // ডাটা/লগইন — সবসময় নেট
  if (r.mode === 'navigate') { e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => { const k = u.pathname.startsWith('/member') ? '/member/' : '/'; const cp = res.clone(); caches.open(C).then(c => c.put(k, cp)); return res; }).catch(() => caches.match(u.pathname.startsWith('/member') ? '/member/' : '/'))); return; }
  const same = u.origin === location.origin, stat = /gstatic\.com|fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com/.test(u.host);
  if ((same && (u.search.includes('v=') || /\.(png|jpg|svg|webmanifest)$/.test(u.pathname))) || stat) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })));
  }
});
