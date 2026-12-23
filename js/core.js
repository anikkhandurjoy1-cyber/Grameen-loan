// ═══════════════════════════════════════════════════════════════
// CORE — Firebase, ইউটিলিটি, ক্যাশ/ইনডেক্স, রাউটার, UI হেল্পার
// ═══════════════════════════════════════════════════════════════
const firebaseConfig = {
  apiKey: "AIzaSyAHDYMgL9vHRTaer60qXRD8UuoVWn06Ip8",
  authDomain: "grameen-52d86.firebaseapp.com",
  projectId: "grameen-52d86",
  storageBucket: "grameen-52d86.firebasestorage.app",
  messagingSenderId: "1016084099405",
  appId: "1:1016084099405:web:5b98a4673c6631d9ae0704"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();
try { db.settings({ cacheSizeBytes: firebase.firestore.CACHE_SIZE_UNLIMITED, merge: true }); } catch (e) {} // পিসিতে জমা ডেটা নিজে থেকে মুছবে না
try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}
// লাইভ আপডেট: অন্য কেউ (অন্য ফোন/কম্পিউটার) কিছু সেভ করলে এই ডিভাইসের ক্যাশ সাথে সাথে মুছে নতুন ডেটা দেখায় — একটি ছোট ডক শোনা (খুব কম রিড)
const LiveRev = {
  // meta/rev: যেকোনো লেখায় বাড়ে। সার্ভারের rev না বদলালে ফোন/পিসিতে জমা ডেটাই সঠিক — নেটে যেতে হয় না
  n: null, d: {}, ok: false, started: false, _w: [],
  // শাখা+তারিখ ভিত্তিক স্বাক্ষর: এই সময়ের কোনো দিনের হিসাব না বদলালে আগের আনা ভাউচার/লেজার ঠিক আছে
  sig(branches, from, upto) { const bs = new Set(branches); return Object.keys(LiveRev.d).filter(k => { const i = k.indexOf('_'); const b = k.slice(0, i), dt = k.slice(i + 1); return k === '_x' || (bs.has(b) && dt >= from && dt <= upto); }).sort().map(k => k + ':' + LiveRev.d[k]).join(',') + '#' + branches.join(','); },
  ready(ms = 1500) { if (LiveRev.ok) return Promise.resolve(true); return new Promise(r => { const t = setTimeout(() => r(false), ms); LiveRev._w.push(() => { clearTimeout(t); r(true); }); }); },
  start() {
    if (LiveRev.started) return; LiveRev.started = true;
    try {
      db.collection('meta').doc('rev').onSnapshot({ includeMetadataChanges: true }, d => {
        if (d.metadata.fromCache) return; // লোকাল কপি না — সার্ভারের নিশ্চিত মান লাগবে
        const n = d.exists ? d.data().n : 0;
        if (LiveRev.n !== null && n !== LiveRev.n && !d.metadata.hasPendingWrites) {
          // অন্য পিসি/ফোনে লেখা হয়েছে → সব ডেটা 'পুরনো' চিহ্নিত: তালিকা/নাম সাথে সাথে দেখায় আর পেছনে নতুন আনে; ব্যালেন্স (strict) নতুন করে আনে
          try { Cache.stale(); } catch (e) {}
          try { if (location.hash.replace('#', '').split('?')[0] === 'dashboard' && typeof Dash !== 'undefined') Dash.load(null, true); } catch (e) {}
        }
        LiveRev.d = (d.exists && d.data().d) || {};
        LiveRev.n = n; LiveRev.ok = true; const w = LiveRev._w; LiveRev._w = []; w.forEach(f => f());
      }, () => { LiveRev.started = false; setTimeout(() => { if (auth.currentUser) LiveRev.start(); }, 800); }); // লগইনের আগে শুরু হলে — পরে আবার
    } catch (e) {}
  },
};
// যেকোনো লেখার পর (batch/set/update) স্ন্যাপশট ও ড্যাশবোর্ড ক্যাশ পরিষ্কার — দ্রুত ক্যাশ কিন্তু সবসময় সঠিক
try { const _b = db.batch.bind(db); db.batch = () => { const b = _b(); const c = b.commit.bind(b); b.commit = async () => { const r = await c(); try { const dd = {}; (b._bd ? [...b._bd] : ['_x']).forEach(k => dd[k] = firebase.firestore.FieldValue.increment(1)); db.collection('meta').doc('rev').set({ n: firebase.firestore.FieldValue.increment(1), at: firebase.firestore.FieldValue.serverTimestamp(), ...(Object.keys(dd).length ? { d: dd } : {}) }, { merge: true }).catch(() => {}); } catch (e) {} try { ['snapd_', 'dash_', 'gl_', 'tx_'].forEach(k => Cache.drop(k)); } catch (e) {} return r; }; return b; }; } catch (e) {}
// সরাসরি set/update/delete/add লেখাতেও rev বাড়ানো — যাতে অন্য পিসি/ফোনের জমা ডেটা পুরনো না থাকে
try {
  const bump = () => { try { db.collection('meta').doc('rev').set({ n: firebase.firestore.FieldValue.increment(1), at: firebase.firestore.FieldValue.serverTimestamp(), d: { _x: firebase.firestore.FieldValue.increment(1) } }, { merge: true }).catch(() => {}); } catch (e) {} try { ['snapd_', 'dash_', 'gl_', 'tx_', 'midx_', 'aidx_', 'sam_', 'emp_', 'branches'].forEach(k => Cache.drop(k)); } catch (e) {} };
  const DR = firebase.firestore.DocumentReference.prototype;
  ['set', 'update', 'delete'].forEach(m => { const o = DR[m]; DR[m] = function (...a) { const p = o.apply(this, a); if (!/^(meta|users|sessions|logs)\//.test(this.path)) p.then(bump, () => {}); return p; }; });
  const CR = firebase.firestore.CollectionReference.prototype; const oa = CR.add; CR.add = function (...a) { const p = oa.apply(this, a); if (!/^(meta|users|sessions|logs)$/.test(this.path)) p.then(bump, () => {}); return p; };
} catch (e) {}
const FV = firebase.firestore.FieldValue;
const IMGBB_KEY = '3b6c1d56d21a4c3f52beb52c55859a28';
const LOGIN_DOMAIN = '@gaa-somity.app';

// ─────────────── ইউটিলিটি ───────────────
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[,৳\s]/g, '')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
// দ্রুত সংখ্যা ফরম্যাট (toLocaleString অনেক ধীর — বড় রিপোর্টে হাজার হাজার সেল)
const _grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const amt = n => { const v = Math.round((Number(n) || 0) * 100) / 100; const neg = v < 0; const [i, d] = Math.abs(v).toFixed(2).split('.'); return (neg ? '-' : '') + _grp(i) + '.' + d; }; // eKisti এর মত 1,288,726.43
const tk = n => { const v = Math.round((Number(n) || 0) * 100) / 100; const s = amt(v); return '৳' + (s.endsWith('.00') ? s.slice(0, -3) : s.replace(/0$/, '')); };
const pad = (n, l) => String(n).padStart(l, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (s, n) => { const d = parseD(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return ymd(d); };
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 86400000);
const fmtD = s => { if (!s) return ''; const [y, m, d] = String(s).split('-'); return d + '-' + m + '-' + y; };
const fmtDT = d => { if (!d) return ''; const p = n => String(n).padStart(2, '0'); return p(d.getDate()) + '-' + p(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
const tsStr = t => { if (!t) return ''; const d = t.toDate ? t.toDate() : t.seconds ? new Date(t.seconds * 1000) : new Date(t); return isNaN(d) ? '' : fmtD(ymd(d)) + ' ' + pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2); };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_BN = { Sunday: 'রবিবার', Monday: 'সোমবার', Tuesday: 'মঙ্গলবার', Wednesday: 'বুধবার', Thursday: 'বৃহস্পতিবার', Friday: 'শুক্রবার', Saturday: 'শনিবার' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f ? f(x) : x) || 0), 0);
const groupBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
const uid8 = () => Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();

function toast(msg, type = 'success') {
  const t = document.createElement('div');
  t.className = 'toast toast-' + type;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), type === 'error' ? 5000 : 3000);
}
function busy(on, msg) {
  let el = $('#busyOverlay');
  if (!el) { el = document.createElement('div'); el.id = 'busyOverlay'; el.innerHTML = '<div class="busy-box"><div class="spinner"></div><div class="busy-msg"></div></div>'; document.body.appendChild(el); }
  el.querySelector('.busy-msg').textContent = msg || 'অপেক্ষা করুন...';
  el.style.display = on ? 'flex' : 'none';
}
// বাটন double-click গার্ড + এরর হ্যান্ডলিং
async function guard(btn, fn) {
  if (btn && btn.dataset.busy === '1') return;
  if (btn) { btn.dataset.busy = '1'; btn.disabled = true; }
  try { return await fn(); }
  catch (e) { console.error(e); toast(e.userMsg || ('সমস্যা: ' + (e.message || e)), 'error'); }
  finally { if (btn) { btn.dataset.busy = ''; btn.disabled = false; } }
}
class UserError extends Error { constructor(m) { super(m); this.userMsg = m; } }
const fail = m => { throw new UserError(m); };

async function uploadImage(file) {
  if (!file) return '';
  // ফোনের বড় ছবি ছোট করে (সর্বোচ্চ ১২০০px, JPEG) — আপলোড অনেক দ্রুত, নেট কম লাগে
  try {
    if (/^image\//.test(file.type) && file.size > 300 * 1024) {
      const bmp = await createImageBitmap(file); const sc = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82)); if (b && b.size < file.size) file = new File([b], (file.name || 'img').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    }
  } catch (e) {}
  const fd = new FormData(); fd.append('image', file);
  const r = await fetch('https://api.imgbb.com/1/upload?key=' + IMGBB_KEY, { method: 'POST', body: fd });
  const j = await r.json();
  if (!j.success) throw new Error('ছবি আপলোড ব্যর্থ');
  return j.data.display_url || j.data.url;
}

// ─────────────── অ্যাপ স্টেট ───────────────
const App = {
  user: null,          // users/{uid} ডক + uid
  branch: '',          // বর্তমান কাজের শাখা কোড
  pages: {},           // রেজিস্টারকৃত পেজ
  current: null,
  org: { name: 'গ্রামীন আশার আলো কৃষি সমবায় সমিতি লিঃ', reg: '২০২৫.১.০১.৭২৪০.০২১৩', address: 'চানপুর রোড়,এতিমখানা বাজার,কলমাকান্দা,নেত্রকোনা ।', mobile: '01716532508' },
};
const isAdmin = () => App.user && (App.user.group === 'Super Admin');
const isBM = () => App.user && (isAdmin() || App.user.group === 'Branch Manager' || (App.user.flags || {}).bm);
const canBackDate = () => App.user && (isAdmin() || (App.user.flags || {}).backDate);
const allowedBranches = () => {
  if (!App.user) return [];
  if (isAdmin()) return null; // শুধু Super Admin সব শাখা — বাকিরা শুধু Admin যে শাখা দিয়েছে (নিজের শাখা + Branch Permissions)
  return [...new Set([App.user.branch, ...(App.user.branches || [])].filter(Boolean))];
};

// ─────────────── ক্যাশ ───────────────
const Cache = {
  _m: {},
  // stale-while-revalidate + কম্পিউটারে/ফোনে জমা (localStorage)। প্রতিটি ডেটার সাথে তখনকার সার্ভার rev রাখা হয় —
  // rev না বদলালে জমা ডেটাই সাথে সাথে দেখায় (ট্যাপ করলেই), নেটে যাওয়ার দরকার নেই
  _P: { dash_: 600, ledgers: 1440, holidays: 1440, purposes: 1440, instset: 1440, emp_: 1440, sam_: 1440, midx_: 1440, aidx_: 1440, snapd_: 1440, tx_d_: 1440, branches: 1440 },
  _pt(key) { for (const k in this._P) if (key === k || (k.endsWith('_') && key.startsWith(k))) return this._P[k] * 60000; return 0; },
  _fresh(e, ttl) { return e && (Date.now() - e.t < ttl || (e.r != null && LiveRev.ok && e.r === LiveRev.n)); },
  async get(key, loader, ttl = 5 * 60000, strict) {
    let e = this._m[key];
    const pt = this._pt(key);
    if (!e && pt) { try { const j = JSON.parse(localStorage.getItem('gc:' + key) || 'null'); if (j && Date.now() - j.t < pt) { e = this._m[key] = { t: j.t, r: j.r, p: Promise.resolve(j.v), ok: true }; } } catch (er) {} }
    const ld0 = loader;
    loader = async () => { const r0 = LiveRev.ok ? LiveRev.n : null; const v = await ld0(); if (pt) { try { localStorage.setItem('gc:' + key, JSON.stringify({ t: Date.now(), r: r0, v })); } catch (er) {} } return { v, r: r0 }; };
    if (this._fresh(e, ttl)) return e.p;
    // জমা কপি আছে কিন্তু rev এখনো জানা নেই → rev আসা পর্যন্ত একটু অপেক্ষা (এক রিডে সব ডেটা যাচাই)
    if (e && e.ok && e.r != null && !LiveRev.ok) { await LiveRev.ready(1500); if (this._fresh(e, ttl)) return e.p; }
    if (e && e.ok && !strict) { // পুরনো কপি সাথে সাথে, নতুনটা পেছনে (একবারই)
      if (!e.busy) { e.busy = true; loader().then(({ v, r }) => { this._m[key] = { t: Date.now(), r, p: Promise.resolve(v), ok: true }; }).catch(() => { e.busy = false; }); }
      return e.p;
    }
    const lp = loader();
    const p = lp.then(x => x.v).catch(err => { delete this._m[key]; throw err; });
    const ent = { t: Date.now(), p }; this._m[key] = ent;
    lp.then(x => { ent.ok = true; ent.r = x.r; }, () => {});
    return p;
  },
  stale(prefix) { Object.keys(this._m).forEach(k => { if (!prefix || k.startsWith(prefix)) { const e = this._m[k]; e.t = 0; e.r = null; } }); },
  drop(prefix) { Object.keys(this._m).forEach(k => { if (!prefix || k.startsWith(prefix)) delete this._m[k]; }); try { Object.keys(localStorage).forEach(k => { if (k.startsWith('gc:' + (prefix || ''))) localStorage.removeItem(k); }); } catch (e) {} try { if (typeof DCache !== 'undefined' && (!prefix || 'gl_'.startsWith(prefix) || 'tx_v_'.startsWith(prefix) || 'snapd_'.startsWith(prefix) || prefix.startsWith('gl_') || prefix.startsWith('tx_v_') || prefix.startsWith('snapd_'))) DCache.drop(prefix); } catch (e) {} },
};
// দিন-ভিত্তিক ক্যাশ (ভাউচার, লেজার): অন্য কেউ লিখলেও সব মুছে না — শুধু যেই দিনের হিসাব বদলেছে সেই সময়ের ডেটা নতুন আনে
const DCache = {
  _m: {},
  async get(key, sigArgs, loader) {
    const ok = LiveRev.ok || await LiveRev.ready(1200); const sig = ok ? LiveRev.sig(...sigArgs) : null;
    const e = this._m[key];
    if (e && sig && e.sig === sig && Date.now() - e.t < 30 * 60000) return e.p;
    // আগে এই পিসিতে আনা হয়েছিল আর হিসাব বদলায়নি → Firestore এর লোকাল কপি (প্রায় সাথে সাথে)
    let src = 'default';
    try { const j = JSON.parse(localStorage.getItem('vs:' + key) || 'null'); if (j && sig && j.sig === sig && Date.now() - j.t < 30 * 60000) src = 'cache'; } catch (er) {}
    const run = async s => { const v = await loader(s); return v; };
    const p = run(src).catch(er => src === 'cache' ? run('default') : Promise.reject(er));
    const ent = { sig, t: Date.now(), p }; this._m[key] = ent;
    p.then(() => { if (sig && src !== 'cache') { try { localStorage.setItem('vs:' + key, JSON.stringify({ sig, t: Date.now() })); } catch (er) {} } }, () => { delete this._m[key]; });
    return p;
  },
  drop(prefix) { Object.keys(this._m).forEach(k => { if (!prefix || k.startsWith(prefix)) delete this._m[k]; }); try { Object.keys(localStorage).forEach(k => { if (k.startsWith('vs:' + (prefix || ''))) localStorage.removeItem(k); }); } catch (e) {} },
};
const Data = {
  branches: () => Cache.get('branches', async () => (await db.collection('branches').get()).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.code).localeCompare(String(b.code)))),
  async branch(code) { return (await Data.branches()).find(b => b.code === code || b.id === code); },
  samities: (branch) => Cache.get('sam_' + branch, async () => (await db.collection('samities').where('branch', '==', branch).get()).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.code).localeCompare(String(b.code)))),
  async samity(code) { if (!code) return null; return Data.doc1('samities', code); },
  employees: (branch) => Cache.get('emp_' + (branch || '*'), async () => {
    const q = branch ? db.collection('employees').where('branch', '==', branch) : db.collection('employees');
    return (await q.get()).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.empId).localeCompare(String(b.empId)));
  }),
  ledgers: () => Cache.get('ledgers', async () => {
    const s = await db.collection('ledgers').get();
    return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.code.localeCompare(b.code));
  }, 30 * 60000),
  async ledgerMap() { const m = {}; (await Data.ledgers()).forEach(l => m[l.code] = l); return m; },
  purposes: () => Cache.get('purposes', async () => (await db.collection('loanPurposes').get()).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.code.localeCompare(b.code))),
  instSettings: () => Cache.get('instset', async () => (await db.collection('emiInstSettings').get()).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id))),
  holidays: () => Cache.get('holidays', async () => (await db.collection('holidays').get()).docs.map(d => ({ id: d.id, ...d.data() }))),
  // সদস্য ইনডেক্স: idx/mem_{branch} → {rows:{memberId:[name,samity,mobile,status,father,nid]}}
  memberIdx: (branch) => Cache.get('midx_' + branch, async () => { const d = await db.collection('idx').doc('mem_' + branch).get(); return Idx.dec((d.exists && d.data().rows) || {}); }, 60000),
  // একাউন্ট ইনডেক্স: idx/acc_{branch} → {rows:{accNo:[memberId,kind,type,status,samity,title]}}
  accIdx: (branch) => Cache.get('aidx_' + branch, async () => { const d = await db.collection('idx').doc('acc_' + branch).get(); return Idx.dec((d.exists && d.data().rows) || {}); }, 60000),
  async members(branch, samity) {
    const rows = await Data.memberIdx(branch);
    return Object.entries(rows).map(([id, r]) => ({ id, name: r[0], samity: r[1], mobile: r[2], status: r[3], father: r[4], nid: r[5] }))
      .filter(m => !samity || m.samity === samity).sort((a, b) => a.id.localeCompare(b.id));
  },
  async accountsOf(branch, memberId, kind, type) {
    const rows = await Data.accIdx(branch);
    return Object.entries(rows).map(([accNo, r]) => ({ accNo, memberId: r[0], kind: r[1], type: r[2], status: r[3], samity: r[4], title: r[5] }))
      .filter(a => (!memberId || a.memberId === memberId) && (!kind || (Array.isArray(kind) ? kind.includes(a.kind) : a.kind === kind)) && (!type || (Array.isArray(type) ? type.includes(a.type) : a.type === type)))
      .sort((a, b) => a.accNo.localeCompare(b.accNo));
  },
  async account(accNo) { const d = await db.collection('accounts').doc(accNo).get(); return d.exists ? { id: d.id, ...d.data() } : null; },
  async member(id) { if (!id) return null; return Data.doc1('members', id); },
  // লেনদেন/একাউন্ট খোলার সময় — সার্ভার থেকে তাজা (অন্য পিসিতে অনুমোদন/ক্লোজ হলে পুরনো কপি নয়)
  async memberFresh(id) { if (!id) return null; const d = await db.collection('members').doc(String(id)).get({ source: 'server' }).catch(() => db.collection('members').doc(String(id)).get()); const v = d.exists ? { id: d.id, ...d.data() } : null; Cache._m['tx_d_members/' + id] = { t: Date.now(), r: LiveRev.ok ? LiveRev.n : null, p: Promise.resolve(v), ok: true }; return v; },
  memberNotActive(m) { return !m ? 'সদস্য পাওয়া যায়নি' : m.status === 'pending' ? 'সদস্যের ভর্তি এখনো অনুমোদন হয়নি — আগে "অনুমোদন তালিকা" থেকে ভর্তি অনুমোদন দিন (' + m.memberId + ')' : m.status === 'closed' ? 'এই সদস্য ক্লোজ করা হয়েছে (' + m.memberId + ')' : 'সদস্য সক্রিয় নয় (' + (m.status || '?') + ')'; },
  // শাখার সমিতি snapshot (ব্যালেন্স রিপোর্টের জন্য — প্রতি সমিতি ১ রিড)
  // ভাউচার (তারিখ সীমা) — ৬০ সেকেন্ড ক্যাশ, যেকোনো লেখার পর মুছে যায়
  async vouchers(b, from, upto) { return DCache.get('tx_v_' + b + '|' + from + '|' + upto, [[b], from, upto], async src => (await db.collection('vouchers').where('bd', '>=', b + '_' + from).where('bd', '<=', b + '_' + upto).get({ source: src })).docs.map(d => d.data())); },
  // একক ডক ক্যাশ (সদস্য/একাউন্ট/সমিতি) — ৬০ সেকেন্ড
  doc1(coll, id) { return Cache.get('tx_d_' + coll + '/' + id, async () => { const d = await db.collection(coll).doc(String(id)).get(); return d.exists ? { id: d.id, ...d.data() } : null; }, 5 * 60000); }, // নাম/ঠিকানা — পুরনো থাকলেও সাথে সাথে দেখায়, পেছনে নতুন আনে
  async snaps(branch, samity) {
    const sams = samity ? [{ code: samity }] : await Data.samities(branch);
    // প্রতি সমিতির স্ন্যাপশট ক্যাশ (২ মিনিট, পেছনে রিফ্রেশ) — বারবার নেটওয়ার্ক না
    // শাখার কোনো লেনদেন না বদলালে আগের আনা ব্যালেন্সই সঠিক — সাথে সাথে
    const docs = await Promise.all(sams.map(s => DCache.get('snapd_' + s.code, [[branch], '0000-00-00', '9999-12-31'], async src => { const d = await db.collection('snap').doc(s.code).get({ source: src }); return (d.exists && d.data().a) || {}; })));
    const out = [];
    docs.forEach((a, i) => { a = a || {}; Object.entries(a).forEach(([accNo, v]) => out.push({ accNo, samity: sams[i].code, ...v })); });
    return out;
  },
};
const Idx = {
  // প্রতিটি সারি একটি স্ট্রিং (Firestore এ ১ ইনডেক্স এন্ট্রি) — বড় শাখায় 'too many index entries' এড়াতে
  enc: a => a.map(x => String(x == null ? '' : x).replace(/\u0001/g, ' ')).join('\u0001'),
  dec: rows => { const o = {}; for (const [k, v] of Object.entries(rows)) o[k] = typeof v === 'string' ? v.split('\u0001') : v; return o; },
  memberRow: m => [m.name || '', m.samity || '', m.mobile || '', m.status || 'active', m.father || '', m.nid || '', m.presentAddr || ''],
  accRow: a => [a.memberId || '', a.kind, a.type, a.status || 'active', a.samity || '', a.title || ''],
  setMember(batch, branch, m) { batch.set(db.collection('idx').doc('mem_' + branch), { rows: { [m.memberId]: Idx.enc(Idx.memberRow(m)) } }, { merge: true }); Cache.drop('midx_' + branch); },
  setAccount(batch, branch, a) { batch.set(db.collection('idx').doc('acc_' + branch), { rows: { [a.accNo]: Idx.enc(Idx.accRow(a)) } }, { merge: true }); Cache.drop('aidx_' + branch); },
  delMember(batch, branch, id) { batch.update(db.collection('idx').doc('mem_' + branch), { ['rows.' + id]: FV.delete() }); Cache.drop('midx_' + branch); },
  delAccount(batch, branch, accNo) { batch.update(db.collection('idx').doc('acc_' + branch), { ['rows.' + accNo]: FV.delete() }); Cache.drop('aidx_' + branch); },
};
// ক্রমিক আইডি — counters/{name}
async function nextSeq(name, start = 1) {
  const ref = db.collection('counters').doc(name);
  return db.runTransaction(async tx => {
    const d = await tx.get(ref);
    const v = d.exists ? (d.data().v || 0) + 1 : start;
    tx.set(ref, { v }, { merge: true });
    return v;
  });
}
async function businessDate(branch) {
  const b = await Data.branch(branch || App.branch);
  return (b && b.businessDate) || today();
}
// শুক্রবার = সাপ্তাহিক ছুটি (eKisti এর মতো)
const isFriday = d => !!d && new Date(d + 'T00:00:00Z').getUTCDay() === 5;
async function isHoliday(date, branch, samity) {
  const hs = await Data.holidays();
  return hs.some(h => h.date === date && (!h.branches || !h.branches.length || h.branches.includes(branch)) && (!h.samities || !h.samities.length || !samity || h.samities.includes(samity)));
}

// ─────────────── UI হেল্পার ───────────────
const isPickInp = e => !!(e && (e.list || (e.parentElement && e.parentElement.classList.contains("mpick"))));
// ছবি ফিল্ড — ফোনের ক্যামেরা দিয়ে সরাসরি ছবি তোলা / গ্যালারি থেকে বাছাই + প্রিভিউ
// "Set Map Location" — কার্ডের lat/lng ফিল্ডে বর্তমান লোকেশন
function GeoSet(btn) {
  const root = btn.closest('.card') || btn.closest('.page'); if (!navigator.geolocation) return toast('লোকেশন সাপোর্ট নেই', 'error');
  navigator.geolocation.getCurrentPosition(p => { const a = UI.el(root, 'lat'), b = UI.el(root, 'lng'); if (a) a.value = p.coords.latitude.toFixed(6); if (b) b.value = p.coords.longitude.toFixed(6); toast('📍 লোকেশন সেট হয়েছে'); }, e => toast('লোকেশন পাওয়া যায়নি: ' + e.message, 'error'), { enableHighAccuracy: true, timeout: 15000 });
}
const CamF = {
  pick(b, mode) { const w = b.closest('.camf'), i = w.querySelector('input[type=file]'); if (mode) i.setAttribute('capture', mode); else i.removeAttribute('capture'); i.click(); },
  prev(i) { const f = i.files && i.files[0]; if (!f) return; const w = i.closest('.camf'); CamF.show(w, URL.createObjectURL(f)); w.classList.add('camf-new'); },
  show(w, url) { const pv = w && w.querySelector('.camf-pv'); if (!pv || !url) return; pv.innerHTML = `<img src="${esc(url)}" alt="">`; w.classList.add('has'); },
  set(root, k, url) { const e = UI.el(root, k); e && CamF.show(e.closest('.camf'), url); },
};
const UI = {
  // field spec: {k, l(label), t(type), req, ro, opts:[[v,t]], v(value), ph, span, attrs, hint}
  field(f) {
    if (f.t === 'hr') return `<div class="form-sep" style="grid-column:1/-1">${esc(f.l || '')}</div>`;
    if (f.t === 'html') return `<div style="grid-column:${f.span ? 'span ' + f.span : 'auto'}">${f.html}</div>`;
    const id = 'f_' + f.k + '_' + Math.random().toString(36).slice(2, 7);
    const req = f.req ? ' <span class="req">*</span>' : '';
    const common = `id="${id}" data-k="${f.k}" ${f.ro ? 'readonly tabindex="-1"' : ''} ${f.req ? 'data-req="1"' : ''} ${f.attrs || ''}`;
    let inp;
    switch (f.t) {
      case 'select': inp = `<select ${common} ${f.ro ? 'disabled' : ''}>${(f.opts || []).map(o => Array.isArray(o) ? `<option value="${esc(o[0])}">${esc(o[1])}</option>` : `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select>`; break;
      case 'textarea': inp = `<textarea ${common} rows="${f.rows || 2}" placeholder="${esc(f.ph || '')}">${esc(f.v || '')}</textarea>`; break;
      case 'checkbox': return `<div class="form-group check" style="${f.span ? 'grid-column:span ' + f.span : ''}"><label><input type="checkbox" ${common} ${f.v ? 'checked' : ''}> ${esc(f.l)}</label></div>`;
      case 'file': inp = (f.accept && !/image/.test(f.accept)) ? `<input type="file" ${common} accept="${f.accept}">`
        : `<div class="camf"><div class="camf-pv" onclick="CamF.pick(this,'')"><span>🖼️</span></div><input type="file" ${common} accept="image/*" onchange="CamF.prev(this)" hidden><div class="camf-btns"><button type="button" class="btn btn-sm camf-cam" onclick="CamF.pick(this,'environment')">📷 ছবি তুলুন</button><button type="button" class="btn btn-sm camf-gal" onclick="CamF.pick(this,'')">🖼️ গ্যালারি</button></div></div>`; break;
      case 'member': inp = `<div class="mpick"><input type="search" ${common} placeholder="${esc(f.ph || 'আইডি / নাম / মোবাইল লিখুন')}" autocomplete="off"><div class="mpick-list" hidden></div></div>`; break;
      default: inp = `<input type="${f.t || 'text'}" ${common} value="${esc(f.v == null ? '' : f.v)}" placeholder="${esc(f.ph || '')}" ${f.t === 'number' ? 'step="any"' : ''}>`;
    }
    return `<div class="form-group" style="${f.span ? 'grid-column:span ' + f.span : ''}${f.hide ? ';display:none' : ''}"><label for="${id}">${esc(f.l)}${req}</label>${inp}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</div>`;
  },
  grid(fields, cols = 3) { return `<div class="fgrid c${cols}">${fields.filter(Boolean).map(UI.field).join('')}</div>`; },
  el(root, k) { return root.querySelector(`[data-k="${k}"]`); },
  get(root) {
    const o = {};
    $$('[data-k]', root).forEach(e => {
      const k = e.dataset.k;
      if (e.type === 'checkbox') o[k] = e.checked;
      else if (e.type === 'number') o[k] = e.value === '' ? '' : num(e.value);
      else if (e.type === 'file') o[k] = e.files && e.files[0];
      else if (isPickInp(e)) o[k] = (e.dataset.val || '').trim();
      else o[k] = (e.value || '').trim();
    });
    return o;
  },
  set(root, obj) {
    Object.entries(obj).forEach(([k, v]) => {
      const e = UI.el(root, k); if (!e) return;
      if (e.type === 'checkbox') e.checked = !!v;
      else if (isPickInp(e)) { e.dataset.val = v || ''; e.value = v || ''; }
      else e.value = v == null ? '' : v;
    });
  },
  validate(root) {
    for (const e of $$('[data-req="1"]', root)) {
      const v = isPickInp(e) ? e.dataset.val : e.value;
      if (e.offsetParent !== null && (v == null || String(v).trim() === '' || (e.type === 'number' && num(v) <= 0 && !e.readOnly))) {
        const lab = e.closest('.form-group')?.querySelector('label')?.textContent.replace('*', '').trim();
        e.focus(); fail(`"${lab}" দিন!`);
      }
    }
  },
  reset(root, keep = []) {
    $$('[data-k]', root).forEach(e => {
      if (keep.includes(e.dataset.k)) return;
      if (e.type === 'checkbox') e.checked = false;
      else if (e.tagName === 'SELECT') { if (!e.disabled) e.selectedIndex = 0; }
      else if (e.type === 'date') { /* তারিখ রেখে দাও */ }
      else { e.value = ''; if (isPickInp(e)) e.dataset.val = ''; }
    });
  },
  opts(list, vf, tf, blank = '------------') { return (blank !== null ? `<option value="">${blank}</option>` : '') + list.map(x => `<option value="${esc(vf(x))}">${esc(tf(x))}</option>`).join(''); },
  fill(sel, list, vf, tf, blank) { if (!sel) return; const cur = sel.value; sel.innerHTML = UI.opts(list, vf, tf, blank); if ([...sel.options].some(o => o.value === cur)) sel.value = cur; },
  table(cols, rows, opts = {}) {
    // cols: [{h, f:(row)=>html, r(right align), sum:true, v, g:'গ্রুপ' | ['গ্রুপ','সাব-গ্রুপ']}]  — g থাকলে eKisti এর মতো মাল্টি-রো হেডার
    cols = cols.filter(Boolean);
    const path = c => [...(Array.isArray(c.g) ? c.g : c.g ? [c.g] : []), c.h];
    const depth = Math.max(1, ...cols.map(c => path(c).length));
    let thead = '';
    for (let L = 0; L < depth; L++) {
      let row = '';
      for (let i = 0; i < cols.length; i++) {
        const p = path(cols[i]); if (p.length <= L) continue;
        if (L < p.length - 1) {
          // গ্রুপ সেল: একই prefix এর পরপর কলাম একত্র
          if (i > 0) { const q = path(cols[i - 1]); if (q.length > L + 1 && q.slice(0, L + 1).join('\u0001') === p.slice(0, L + 1).join('\u0001')) continue; }
          let span = 1; while (i + span < cols.length) { const q = path(cols[i + span]); if (q.length > L + 1 && q.slice(0, L + 1).join('\u0001') === p.slice(0, L + 1).join('\u0001')) span++; else break; }
          row += `<th class="c" colspan="${span}">${esc(p[L])}</th>`;
        } else if (L === p.length - 1) row += `<th class="${cols[i].r ? 'r' : 'c'}"${depth - L > 1 ? ` rowspan="${depth - L}"` : ''}>${esc(p[L])}</th>`;
      }
      thead += `<tr>${row}</tr>`;
    }
    let foot = '';
    if (cols.some(c => c.sum)) {
      let lead = 0; while (lead < cols.length && !cols[lead].sum) lead++;
      foot = `<tfoot><tr>${lead ? `<td colspan="${lead}" class="r"><b>${opts.totalLabel || 'Total :'}</b></td>` : ''}${cols.slice(lead, opts.fullFoot ? cols.length : Math.max(lead + 1, cols.map((c, ci) => c.sum || c.tot ? ci + 1 : 0).reduce((m, x) => Math.max(m, x), 0))).map(c => `<td class="${c.r ? 'r' : ''}"><b>${c.tot ? c.tot(rows) : c.sum ? (c.int ? sum(rows, r => num(c.v ? c.v(r) : c.f(r))) : amt(sum(rows, r => num(c.v ? c.v(r) : c.f(r))))) : ''}</b></td>`).join('')}</tr></tfoot>`;
    }
    // সব রিপোর্টে: বকেয়া/Overdue লাল, আদায়/Receive সবুজ (শূন্য হলে সাধারণ)
    const tone = cols.map(c => { if (!c.r || opts.noTone) return ''; const t = path(c).join(' ');
      const rc = /receive|recover|collection|আদায়|সংগ্রহ|paid|deposit amount|\bgot\b/i.test(t) && !/receivable|আদায়যোগ্য|target|লক্ষ্য/i.test(t);
      const od = /overdue|over due|বকেয়া|মেয়াদ ?উত্তীর্ণ|todays due|today'?s due|total due|due amount|penalty due|^od$|\bOD\b/i.test(t);
      return rc ? 't-rc' : od ? 't-od' : ''; });
    const nz = v => { const x = String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/[,\s()]/g, ''); return x !== '' && !/^-?0*(\.0+)?$/.test(x) && !isNaN(parseFloat(x)); };
    return `<div class="table-wrap"><table class="${opts.cls || ''}"><thead>${thead}</thead><tbody>${rows.length ? rows.map((r, ri) => `<tr${opts.rowCls ? ` class="${opts.rowCls(r) || ''}"` : ''}>${cols.map((c, ci) => { const v = c.sl ? ri + 1 : c.f(r); return `<td class="${c.r ? 'r' : c.sl ? 'c' : ''}${tone[ci] && nz(v) ? ' ' + tone[ci] : ''}">${v == null ? '' : v}</td>`; }).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="empty">${opts.empty || 'কোনো তথ্য নেই'}</td></tr>`}</tbody>${foot}</table></div>`;
  },
  btn(label, onclick, cls = 'btn-primary', attrs = '') { return `<button class="btn ${cls}" ${attrs} onclick="${onclick}">${label}</button>`; },
  card(title, body, extra = '') { return `<div class="card">${title ? `<div class="card-title">${title}${extra}</div>` : ''}${body}</div>`; },
  info(pairs) { return `<div class="info-grid">${pairs.map(([l, v]) => `<div class="info-item"><label>${esc(l)}</label><p>${v}</p></div>`).join('')}</div>`; },
  modal(title, body, footer = '') {
    const m = document.createElement('div'); m.className = 'modal open';
    m.innerHTML = `<div class="modal-box wide"><div class="modal-header"><h3>${title}</h3><button class="modal-close">×</button></div><div class="modal-body">${body}</div>${footer ? `<div class="modal-footer">${footer}</div>` : ''}</div>`;
    m.querySelector('.modal-close').onclick = () => m.remove();
    m.addEventListener('click', e => { if (e.target === m) m.remove(); });
    document.body.appendChild(m); return m;
  },
};

// ─────────────── পিকার বাইন্ডিং (শাখা → সমিতি → কর্মী → সদস্য → একাউন্ট) ───────────────
// সিলেক্টের উপরে খোঁজার ঘর — নাম/কোড লিখলে মিলে যাওয়া অপশনগুলোই দেখাবে, ১টি মিললে নিজে বাছাই
UI.selSearch = (sel, ph) => {
  if (!sel || sel._srch) return;
  const inp = document.createElement('input'); inp.type = 'search'; inp.className = 'sel-search'; inp.placeholder = ph || 'খুঁজুন...'; inp.autocomplete = 'off';
  sel.parentNode.insertBefore(inp, sel); sel._srch = inp;
  inp.addEventListener('input', () => {
    const q = inp.value.trim().toLowerCase(); let hit = [];
    [...sel.options].forEach(o => { const ok = !o.value || !q || o.text.toLowerCase().includes(q); o.hidden = !ok; if (ok && o.value) hit.push(o); });
    if (q && hit.length === 1 && sel.value !== hit[0].value) { sel.value = hit[0].value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    if (q && hit.length > 1 && hit.every(o => o.value !== sel.value)) { sel.value = ''; }
  });
};
// ── সদস্য তথ্য কার্ড (eKisti লোন ফর্মের মতো): ছবি, নাম, মোবাইল, ঠিকানা, সঞ্চয় ও ঋণ হিসাব ──
const MemberCard = {
  html: () => '<div class="mcard" hidden></div>',
  async show(card, mid, branch) {
    if (!mid) { card.hidden = true; card.innerHTML = ''; return; }
    card.hidden = false; card.innerHTML = '<div class="mini">লোড হচ্ছে...</div>';
    const m = await Data.member(mid); if (!m) { card.hidden = true; return; }
    const sam = m.samity ? await Data.samity(m.samity) : null;
    const snaps = (await Data.snaps(branch || m.branch, m.samity)).filter(s => s.m === mid);
    const dep = snaps.filter(s => s.k !== 'loan' && !(s.k === 'share' && !num(s.b) && s.st !== 'closed')), ln = snaps.filter(s => s.k === 'loan');
    const on = l => l.filter(s => s.st !== 'closed').length, off = l => l.filter(s => s.st === 'closed').length;
    const accRow = s => { let extra = ''; if (s.k === 'loan' && s.st !== 'closed') { try { const l = Loan.fromSnap(s); l.base = num(s.bs); const st = Loan.status(l, today()); extra = ` <small>কিস্তি ${amt(s.ia)} • বকেয়া ${amt(st.overdue)}</small>`; } catch (e) {} } return `<div class="mc-acc${s.st === 'closed' ? ' off' : ''}"><span>${esc(typeName(s.k, s.t))} <b>${esc(s.accNo)}</b>${extra}</span><b>${amt(s.b)}</b></div>`; };
    card.innerHTML = `<div class="mc-top">${m.photoUrl ? `<img src="${esc(m.photoUrl)}">` : '<span class="mc-ph">👤</span>'}<div><div class="mc-name">${esc(m.name)} <small>(${esc(mid)})</small></div>
      <div>📞 ${esc(m.mobile || '-')}</div><div>📍 ${esc(m.presentAddr || '-')}</div><div class="mini">পিতা/স্বামী: ${esc(m.father || m.spouse || '-')} • সমিতি: ${esc(sam ? sam.code + ' - ' + sam.name : m.samity || '')}</div></div>${m.signatureUrl ? `<img class="mc-sig" src="${esc(m.signatureUrl)}">` : ''}</div>
      <div class="mc-badges"><span>Savings AC <i class="on">Active ${on(dep)}</i><i class="off">Close ${off(dep)}</i></span><span>Loan AC <i class="on">Active ${on(ln)}</i><i class="off">Close ${off(ln)}</i></span></div>
      <div class="mc-sec">🐷 সঞ্চয় হিসাব</div>${dep.filter(x => x.st !== 'closed').map(accRow).join('') || '<div class="mini">নেই</div>'}<div class="mc-sec">💳 ঋণ হিসাব</div>${ln.filter(x => x.st !== 'closed').map(accRow).join('') || '<div class="mini">নেই</div>'}`;   // ক্লোজড হিসাব শুধু গণনায় (Close n), তালিকায় নয়
  },
};
const Pick = {
  async branch(root, k = 'branch', opts = {}) {
    const sel = UI.el(root, k); if (!sel) return;
    const allowed = allowedBranches();
    let list = await Data.branches();
    if (allowed) list = list.filter(b => allowed.includes(b.code));
    if (opts.leafOnly) list = list.filter(b => b.type !== 'Head Office' || list.length === 1);
    UI.fill(sel, list, b => b.code, b => b.code + ' - ' + b.name, opts.all ? '— সব শাখা —' : '------------');
    if (!opts.all || allowed) sel.value = list.some(b => b.code === App.branch) ? App.branch : (list[0] ? list[0].code : '');
    if (allowed && allowed.length === 1) sel.disabled = true;
    sel.dispatchEvent(new Event('change'));
  },
  async samity(root, k = 'samity', bk = 'branch', opts = {}) {
    const sel = UI.el(root, k), bsel = UI.el(root, bk); if (!sel || !bsel) return;
    const load = async () => {
      const list = bsel.value ? await Data.samities(bsel.value) : [];
      UI.fill(sel, list.filter(s => opts.closed || s.status !== 'closed'), s => s.code, s => s.code + ' - ' + s.name, opts.all === false ? '------------' : '— সব সমিতি —');
      if (sel._srch) sel._srch.value = '';
      sel.dispatchEvent(new Event('change'));
    };
    bsel.addEventListener('change', load); await load(); UI.selSearch(sel, 'সমিতির নাম/কোড লিখে খুঁজুন');
  },
  async employee(root, k = 'employee', bk = 'branch', opts = {}) {
    const sel = UI.el(root, k), bsel = UI.el(root, bk); if (!sel) return;
    const load = async () => {
      const list = await Data.employees(bsel && bsel.value ? bsel.value : (opts.allBranch ? '' : App.branch));
      UI.fill(sel, list.filter(e => e.status !== 'inactive'), e => e.empId, e => e.empId + '-' + e.name, opts.blank || '------------');
    };
    if (bsel) bsel.addEventListener('change', load); await load();
  },
  // সদস্য পিকার: ট্যাপ করলে সব সদস্যের তালিকা; আইডি লিখলে ঠিক ১টি; নাম/মোবাইল দিয়ে খোঁজা
  async member(root, k = 'member', bk = 'branch', opts = {}) {
    const inp = UI.el(root, k), bsel = UI.el(root, bk), ssel = opts.samityKey ? UI.el(root, opts.samityKey) : null; if (!inp) return;
    const box = inp.parentElement.querySelector('.mpick-list');
    let members = [];
    const load = async () => {
      members = bsel && bsel.value ? await Data.members(bsel.value, ssel && ssel.value) : [];
      if (!opts.closed) members = members.filter(m => m.status !== 'closed');
      members.sort((a, b) => a.id.localeCompare(b.id));
      inp.value = ''; inp.dataset.val = ''; if (box) box.hidden = true;
    };
    const br = () => (bsel && bsel.value) || '';
    const search = v => {
      v = String(v || '').trim(); if (!v) return members;
      const q = v.split(' - ')[0].trim();
      if (/^\d+$/.test(q)) {
        const ex = members.filter(m => m.id === q || (q.length < m.id.length && m.id.startsWith(br()) && Number(m.id.slice(br().length)) === Number(q)));
        if (ex.length) return ex;
        const mob = members.filter(m => m.mobile && m.mobile.includes(q)); if (q.length >= 5 && mob.length) return mob;
        return members.filter(m => m.id.startsWith(q) || m.id.endsWith(q));
      }
      const lq = v.toLowerCase();
      return members.filter(m => (m.name || '').toLowerCase().includes(lq) || (m.father || '').toLowerCase().includes(lq));
    };
    const pick = m => {
      const prev = inp.dataset.val;
      inp.dataset.val = m ? m.id : '';
      if (m) inp.value = `${m.id} - ${m.name}`;
      if (box) box.hidden = true;
      if (prev !== inp.dataset.val) { inp.dispatchEvent(new CustomEvent('picked', { detail: m || null })); const card = root.querySelector('.mcard') || (root.closest && root.closest('.page') && root.closest('.page').querySelector('.mcard')); if (card) MemberCard.show(card, m ? m.id : '', br()); }
    };
    const draw = () => {
      if (!box) return;
      const q = inp.value.trim();
      if (!q || (inp.dataset.val && q.startsWith(inp.dataset.val + ' - '))) { box.hidden = true; box._list = []; return; } // খালি থাকলে তালিকা দেখাবে না
      const list = search(q);
      box.innerHTML = list.length ? list.slice(0, 30).map((m, i) => `<div class="mpick-it" data-i="${i}"><b>${esc(m.id)}</b> ${esc(m.name)}${m.mobile ? ' <small>' + esc(m.mobile) + '</small>' : ''}</div>`).join('') + (list.length > 30 ? `<div class="mpick-more">আরো ${list.length - 30} জন — আরো লিখে খুঁজুন</div>` : '') : '<div class="mpick-more">কোন সদস্য পাওয়া যায়নি</div>';
      box._list = list; box.hidden = false;
    };
    let tmr = null; const drawSoon = () => { clearTimeout(tmr); tmr = setTimeout(draw, 80); };
    const resolve = () => {
      const v = inp.value.trim(); if (!v) { pick(null); return; }
      if (inp.dataset.val && v === `${inp.dataset.val} - ${(members.find(m => m.id === inp.dataset.val) || {}).name}`) return;
      const list = search(v);
      pick(list.length === 1 ? list[0] : members.find(x => x.id === v.split(' - ')[0].trim()) || null);
    };
    if (box) {
      box.addEventListener('pointerdown', e => { const it = e.target.closest('.mpick-it'); if (!it) return; e.preventDefault(); pick(box._list[Number(it.dataset.i)]); });
      inp.addEventListener('focus', () => { if (inp.dataset.val) inp.select(); });
      inp.addEventListener('input', drawSoon);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const l = box._list || []; if (l.length) pick(l[0]); } if (e.key === 'Escape') box.hidden = true; });
      inp.addEventListener('blur', () => setTimeout(() => { box.hidden = true; resolve(); }, 150));
    } else inp.addEventListener('blur', resolve);
    inp.addEventListener('change', resolve);
    if (bsel) bsel.addEventListener('change', load);
    if (ssel) ssel.addEventListener('change', load);
    await load();
    inp._members = () => members;
  },
  // একাউন্ট পিকার: সদস্য বাছাই হলে তার একাউন্টগুলো
  async account(root, k = 'account', mk = 'member', bk = 'branch', filter = {}) {
    const sel = UI.el(root, k), minp = UI.el(root, mk), bsel = UI.el(root, bk); if (!sel) return;
    const load = async () => {
      const mid = minp ? (minp.dataset.val || minp.value) : '';
      let list = (bsel && bsel.value && (mid || filter.noMember)) ? await Data.accountsOf(bsel.value, mid, filter.kind, filter.type) : [];
      if (!filter.closed) list = list.filter(a => a.status !== 'closed');
      UI.fill(sel, list, a => a.accNo, a => `${a.accNo} - ${a.title || ''} [${typeName(a.kind, a.type)}]`);
      if (list.length === 1) sel.value = list[0].accNo;
      sel.dispatchEvent(new Event('change'));
    };
    if (minp) minp.addEventListener('picked', load);
    if (bsel) bsel.addEventListener('change', load);
    await load();
  },
  ledger(sel, filter, blank = '------------') {
    return Data.ledgers().then(ls => UI.fill(sel, ls.filter(filter || (l => l.leaf)), l => l.code, l => l.code + ' - ' + l.name, blank));
  },
  dates(root, keys, val) { keys.forEach(k => { const e = UI.el(root, k); if (e && !e.value) e.value = val; }); },
};
function typeName(kind, type) {
  if (kind === 'dep') return (REF.DEP[type] || {}).short || type;
  if (kind === 'loan') return (REF.LOAN[type] || {}).short || type;
  if (kind === 'share') return 'Share';
  if (kind === 'other') return (REF.OTHER[type] || {}).name || type;
  return type;
}
function typeFull(kind, type) {
  if (kind === 'dep') return type + ' - ' + ((REF.DEP[type] || {}).name || '');
  if (kind === 'loan') return type + ' - ' + ((REF.LOAN[type] || {}).name || '');
  if (kind === 'other') return type + ' - ' + ((REF.OTHER[type] || {}).name || '');
  return kind;
}

// ─────────────── প্রিন্ট ───────────────
// eKisti এর রিপোর্ট প্রিন্ট ভিউ: লোগো + প্রতিষ্ঠানের নাম + রিপোর্টের নাম + তথ্য গ্রিড + টেবিল + স্বাক্ষর
// opts: {landscape, sub, branchName, branchAddr, info:[[label,value]], noSig, addr(true হলে ঠিকানা লাইন), sigs:[...], auto(সাথে সাথে প্রিন্ট)}
// ঠিকানার বিস্তারিত (eKisti: Country / Division / District / Police Station / Word/Union / Village)
const LOC = [['country', 'Country'], ['division', 'Division'], ['district', 'District'], ['upazila', 'Police Station'], ['union', 'Word/Union'], ['village', 'Village']];
const LOC_F = LOC.map(([k, l]) => ({ k: 'loc_' + k, l }));
const locActive = f => LOC.some(([k]) => (f['loc_' + k] || '').trim());
// সদস্যের ঠিকানা ফিল্টারে মেলে কিনা (ঘর খালি থাকলে বর্তমান/স্থায়ী ঠিকানায় খোঁজে)
function locMatch(f, m) {
  if (!m) return false;
  return LOC.every(([k]) => { const q = (f['loc_' + k] || '').trim().toLowerCase(); if (!q) return true; const v = String(m[k] || (k === 'country' ? 'Bangladesh' : '')).toLowerCase(); return v ? v.includes(q) : (String(m.presentAddr || '') + ' ' + String(m.permAddr || '')).toLowerCase().includes(q); });
}
// ফিল্টার থাকলে শাখার সদস্য ডক থেকে মেলা সদস্যদের সেট (না থাকলে null)
async function locMembers(f) {
  if (!locActive(f)) return null;
  const ms = await Cache.get('tx_mb_' + f.branch, async () => (await db.collection('members').where('branch', '==', f.branch).get()).docs.map(d => ({ id: d.id, ...d.data() })), 10 * 60000, true);
  return new Set(ms.filter(m => locMatch(f, m)).map(m => m.memberId || m.id));
}
const PRINT_CSS = `td .btn,td button{display:none!important}a.cb-l{color:#3f2929;font-weight:500;text-decoration:none}a.cb-l:hover{text-decoration:underline}
body{font-family:'Hind Siliguri',Arial,sans-serif;color:#000;margin:0;background:#fff}
  #wrap{max-width:96%;margin:0 auto;padding-top:10px}
  .tb{text-align:right;padding:8px}.tb button{background:#333;color:#fff;border:0;padding:6px 12px;font-size:14px;cursor:pointer;margin-left:2px}
  .ph{display:flex;align-items:center;border-bottom:1px solid #2E71B8;padding-bottom:6px;margin-bottom:8px}
  .ph img{width:120px;height:100px;object-fit:contain}.ph .t{flex:1;text-align:center;padding-right:120px}
  .ph h2{margin:0;font-size:30px;font-weight:600}.ph h4{margin:4px 0 0;font-size:19px;font-weight:400}.ph .ad{font-size:16px;margin-top:4px}
  .ig{display:flex;flex-wrap:wrap;margin-bottom:6px}.ig p{margin:3px 0;font-size:14px;width:33%}.ig p:nth-child(3n){text-align:right}.ig p:nth-child(3n+2){width:34%}
  table{width:100%;border-collapse:collapse;border:solid #000;border-width:1px 0 0 1px;margin-top:4px}
  th,td{border:solid #000;border-width:0 1px 1px 0;font-size:12px;padding:3px 4px;vertical-align:middle}
  html,body{background:#fff!important}th{background:#fff;font-size:12px;font-weight:700;text-align:center}td.r,th.r{text-align:right}td.c,th.c{text-align:center}
  tfoot td{font-weight:700}.empty{text-align:center;color:#666}.grp td{background:#fff;font-weight:700}
  .sig{display:flex;justify-content:space-between;margin-top:40px;font-size:13px}.sig div{width:32%}.sig div:nth-child(2){text-align:center}.sig div:nth-child(3){text-align:right}.sig p{margin:4px 0}
  .pb-sec{--c:#0f766e;--l:#f0fdfa;border:1.5px solid var(--c);border-radius:10px;margin:14px 0;overflow:hidden;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;break-inside:auto}
  .pb-sec .info-grid{padding:4px 12px 0;margin:8px 0 10px}.pb-sec .info-item label{color:var(--c)}.pb-sec .info-item p{font-weight:600;color:#111}
  .pb-bar{display:flex;justify-content:space-between;gap:10px;align-items:center;background:var(--c);color:#fff;padding:7px 12px;font-weight:700;font-size:15px}
  .pb-sub{background:var(--l);color:var(--c);font-weight:700;text-align:center;padding:5px;border-top:1px solid var(--c)}
  .pb-sec table.pb-t{margin:0;border-left:0;border-right:0}.pb-t th{background:var(--l)!important;color:var(--c)!important;border-color:color-mix(in srgb,var(--c) 35%,#fff)!important}.pb-t tbody tr:nth-child(even) td{background:#fafafa}
  .pb-mem{--c:#0f766e;--l:#ecfdf5}.pb-sav{--c:#15803d;--l:#f0fdf4}.pb-dps{--c:#7c3aed;--l:#f5f3ff}.pb-fdr{--c:#b45309;--l:#fffbeb}.pb-share{--c:#0369a1;--l:#f0f9ff}.pb-loan{--c:#c2410c;--l:#fff7ed}
  .pb-ok{color:#15803d}.pb-bad{color:#dc2626}.pb-bal{color:#1d4ed8}
  td.t-od,td.t-od b{color:#dc2626!important;font-weight:700}td.t-rc,td.t-rc b{color:#15803d!important;font-weight:600}
  .info-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px 10px;margin:10px 0 14px}.info-item label{font-weight:700;font-size:15px;display:block}.info-item label:after{content:' :'}.info-item p{margin:2px 0 0;font-size:15px}.pb-h{text-align:center;font-size:17px;margin:10px 0 4px}
  .pf{font-size:10px;color:#555;margin-top:10px}.btnp{display:block;width:100%;background:#337ab7;color:#fff;border:0;padding:10px;font-size:15px;margin-top:14px;cursor:pointer;text-transform:uppercase}
  .ig5 p,.ig5 p:nth-child(3n),.ig5 p:nth-child(3n+2){width:20%!important;text-align:left!important}
  .sheetp .ig p,.sheetp .ig p:nth-child(3n),.sheetp .ig p:nth-child(3n+2){width:20%;text-align:left;font-size:14px}
  .sheetp .ph h4.ad{font-size:18px;font-weight:500;margin-top:4px}
  table.sheet th{background:transparent;font-size:9px;font-weight:700;padding:5px}table.sheet td{font-size:12px;height:40px;padding:5px}table.sheet td.r,table.sheet .nw{white-space:nowrap}
  @media print{table.sheet th{font-size:8px!important}table.sheet td{font-size:10px!important;height:34px}}
  @media print{.no-print{display:none!important}#wrap{max-width:100%}th{background:transparent!important;font-size:10px}td{font-size:10px}}`;
// পেজের ভেতরে ফুল-স্ক্রিন রিপোর্ট ভিউ (পপ-আপ লাগে না)
function printOverlay(title, landscape) {
  let ov = document.getElementById('print-ov'); if (ov) { if (ov._close) ov._close(); else ov.remove(); }
  ov = document.createElement('div'); ov.id = 'print-ov';
  ov.innerHTML = `<div class="pov-bar"><b>${esc(title)}</b><span><button class="btn btn-sm pov-z" data-z="-1">－</button><button class="btn btn-sm pov-z" data-z="1">＋</button> <button class="btn btn-sm btn-primary" onclick="document.querySelector('#print-ov iframe').contentWindow.print()">🖨️ Print</button> <button class="btn btn-sm btn-danger" onclick="history.back()">✕ বন্ধ</button></span></div><div class="pov-sc"><div class="pov-in"><iframe></iframe></div></div>`;
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  // eKisti এর মত: রিপোর্ট পুরো A4 মাপে তৈরি হয়, মোবাইলে স্ক্রিনে ফিট করে ছোট দেখায় (＋/－ বা পিঞ্চ দিয়ে বড়)
  const fr = ov.querySelector('iframe'), sc = ov.querySelector('.pov-sc'), inn = ov.querySelector('.pov-in');
  const W = landscape ? 1120 : 800; let z = 1;
  fr.style.width = W + 'px';
  const fit = () => { try { const d = fr.contentDocument; const h = Math.max(d.documentElement.scrollHeight, d.body ? d.body.scrollHeight : 0, 400); const base = Math.min(1, (sc.clientWidth - 4) / W); const s = base * z; fr.style.height = h + 'px'; fr.style.transform = `scale(${s})`; inn.style.width = Math.ceil(W * s) + 'px'; inn.style.height = Math.ceil(h * s) + 'px'; } catch (e) {} };
  ov.querySelectorAll('.pov-z').forEach(b => b.onclick = () => { z = Math.min(3, Math.max(.5, z + (+b.dataset.z) * .25)); fit(); });
  const iv = setInterval(fit, 600); window.addEventListener('resize', fit);
  const close = () => { clearInterval(iv); window.removeEventListener('resize', fit); ov.remove(); document.body.style.overflow = ''; window.removeEventListener('popstate', close); };
  ov._close = close;
  history.pushState({ pov: 1 }, ''); window.addEventListener('popstate', close);
  const fw = fr.contentWindow; fw.document.open(); setTimeout(fit, 50); return fw;
}
function printHTML(title, body, opts = {}) {
  // মোবাইলে/পপ-আপ ব্লক হলে পেজের ভেতরেই রিপোর্ট দেখাবে (eKisti এর মতো নতুন ট্যাব না লাগে)
  let w = opts.win || (window.innerWidth < 800 ? null : window.open('', '_blank'));
  if (!w) w = printOverlay(title, opts.landscape);
  const info = opts.info || [];
  if (!opts.info && opts.sub) info.push(['', opts.sub]);
  const sigs = opts.sigs || ['Prepared By', 'Verified By', 'Approved By'];
  const logo = App.logoData || new URL('logo.png', location.href).href;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${PRINT_CSS}@page{size:${opts.landscape ? 'A4 landscape' : 'A4'};margin:8mm}</style></head><body>
  <div class="tb no-print"><button onclick="fz(1)">A+</button><button onclick="fz(-1)">A-</button></div>
  <div id="wrap"${opts.sheet ? ' class="sheetp"' : ''}><div class="ph"><img src="${logo}" alt=""><div class="t"><h2>${esc(App.org.name)}</h2>${opts.sheet ? `<h4>${esc(title)}</h4><h4 class="ad">${esc(App.org.address)}</h4>` : `${opts.addr ? `<div class="ad">${esc(App.org.address)}</div>` : ''}<h4>${esc(title)}</h4>`}</div></div>
  ${info.length ? `<div class="ig">${info.map(([l, v]) => `<p>${l ? `<b>${esc(l)} : </b>` : ''}${v == null ? '' : v}</p>`).join('')}</div>` : ''}
  ${body}
  ${opts.noSig ? '' : `<div class="sig">${sigs.map(s => `<div><p>${esc(s)} :</p><p>Signature :</p><p>Designation :</p></div>`).join('')}</div>`}
  <div class="pf">Print: ${new Date().toLocaleString('en-GB')} — ${esc(App.user ? App.user.userId || App.user.email : '')}</div>
  <button class="btnp no-print" onclick="window.print()">Print Report</button></div>
  <script>let z=0;function fz(d){z+=d;document.querySelectorAll('td,th,p').forEach(e=>{const b=parseFloat(e.dataset.f||getComputedStyle(e).fontSize);e.dataset.f=b;e.style.fontSize=(b+z)+'px'})}${opts.auto ? 'setTimeout(()=>window.print(),700)' : ''}<\/script></body></html>`);
  w.document.close();
}
function downloadExcel(filename, html) {
  const blob = new Blob(['﻿<html><head><meta charset="utf-8"></head><body>' + html + '</body></html>'], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename + '.xls'; a.click();
}

// ─────────────── পেজ রেজিস্ট্রি ও রাউটার ───────────────
// App.page(id, {title, render(): html, init(el), perm?})
App.page = function (id, def) { App.pages[id] = { id, ...def }; };
App.go = function (id, params) {
  if (location.hash.slice(1) !== id) { App._params = params; location.hash = id; }
  else App.render(id, params);
};
App.canSee = function (id) {
  if (!App.user) return false;
  if (isAdmin()) return true;
  // কর্মচারী পেমেন্ট: Super Admin সবসময়; অন্য কেউ শুধু Admin টিক দিলে (গ্রুপ/ইউজার পারমিশনে) — আপনাআপনি কেউ পায় না
  const p = App.pages[id]; if (p && p.always) return true;
  const pages = App.user._pages; // গ্রুপ + ইউজার পারমিশন মিলিয়ে
  return !pages || pages.includes(id);
};
App.render = async function (id, params) {
  const pg = App.pages[id] || App.pages.dashboard || Object.values(App.pages)[0];
  const main = $('#mainContent');
  if (!pg) { main.innerHTML = '<div class="card">পেজ নেই</div>'; return; }
  if (!App.canSee(pg.id)) { main.innerHTML = '<div class="card"><div class="alert alert-danger">এই পেজ দেখার অনুমতি নেই।</div></div>'; return; }
  App.current = pg.id;
  try { document.body.dataset.page = pg.id; $$('#bnav a').forEach(a => a.classList.toggle('on', a.dataset.p === pg.id)); } catch (e) {}
  $$('.sub-item.active,.nav-item.active').forEach(e => e.classList.remove('active'));
  const si = $(`.sub-item[data-page="${pg.id}"]`) || $(`.nav-item[data-page="${pg.id}"]`);
  if (si) { si.classList.add('active'); const sm = si.closest('.submenu'); if (sm && !sm.classList.contains('open')) { sm.classList.add('open'); sm.previousElementSibling.classList.add('open'); } }
  main.innerHTML = `<div class="page" id="page-${pg.id}"><div class="page-title">${pg.icon || ''} ${esc(pg.title)}</div><div class="page-body">${pg.render ? pg.render(params || App._params || {}) : ''}</div></div>`;
  window.scrollTo(0, 0);
  if (window.innerWidth < 768) closeSidebar();
  const el = $('#page-' + pg.id);
  if (pg.init) { try { await pg.init(el, params || App._params || {}); } catch (e) { console.error(e); toast('পেজ লোডে সমস্যা: ' + e.message, 'error'); } }
  App._params = null;
};
window.addEventListener('hashchange', () => { if (App.user) App.render(location.hash.slice(1) || 'dashboard'); });

// ─────────────── সাইডবার ───────────────
function buildSidebar() {
  const sb = $('#sidebarNav');
  sb.innerHTML = MENU.map(sec => {
    if (sec.page) return App.canSee(sec.page) ? `<div class="nav-section"><div class="nav-item" data-page="${sec.page}" onclick="App.go('${sec.page}')"><span><span class="nav-icon">${sec.icon}</span>${esc(sec.t)}</span></div></div>` : '';
    const items = sec.items.filter(([, p]) => App.pages[p] && App.canSee(p));
    if (!items.length) return '';
    return `<div class="nav-section"><div class="nav-item" onclick="toggleMenu(this)"><span><span class="nav-icon">${sec.icon}</span>${esc(sec.t)}</span><span class="arrow">▶</span></div>
      <div class="submenu">${items.map(([t, p]) => `<div class="sub-item" data-page="${p}" onclick="App.go('${p}')">${esc(t)}</div>`).join('')}</div></div>`;
  }).join('');
  const s = $('#menuSearch'); if (s) s.value = '';
}
function toggleMenu(el) {
  const sub = el.nextElementSibling, open = sub.classList.contains('open');
  $$('.submenu.open').forEach(s => s.classList.remove('open')); $$('.nav-item.open').forEach(n => n.classList.remove('open'));
  if (!open) { sub.classList.add('open'); el.classList.add('open'); }
}
function filterMenu(q) {
  q = q.trim().toLowerCase();
  $$('#sidebarNav .nav-section').forEach(sec => {
    const subs = $$('.sub-item', sec); let any = false;
    subs.forEach(s => { const hit = !q || s.textContent.toLowerCase().includes(q); s.style.display = hit ? '' : 'none'; any = any || hit; });
    sec.style.display = (!q || any || (!subs.length && sec.textContent.toLowerCase().includes(q))) ? '' : 'none';
    const sm = $('.submenu', sec); if (sm) sm.classList.toggle('open', !!q && any);
  });
}
let sidebarOpen = false;
function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  $('#sidebar').classList.toggle('closed', !sidebarOpen); $('#sidebar').classList.toggle('open', sidebarOpen);
  if (window.innerWidth >= 768) $('#mainContent').classList.toggle('shifted', sidebarOpen);
  else $('#sidebarOverlay').classList.toggle('show', sidebarOpen);
}
function closeSidebar() { sidebarOpen = false; $('#sidebar').classList.add('closed'); $('#sidebar').classList.remove('open'); $('#mainContent').classList.remove('shifted'); $('#sidebarOverlay').classList.remove('show'); }

// ─────────────── লগইন / সেশন ───────────────
async function doLogin() {
  const u = $('#loginUser').value.trim(), p = $('#loginPass').value;
  const err = $('#loginError'); err.style.display = 'none';
  if (!u || !p) { err.textContent = 'ইউজার আইডি ও পাসওয়ার্ড দিন'; err.style.display = 'block'; return; }
  let email = u.includes('@') ? u : u.toLowerCase() + LOGIN_DOMAIN;
  const btn = $('.btn-login'); btn.disabled = true; btn.textContent = 'লগইন হচ্ছে...';
  // পাসওয়ার্ড রিসেট হলে নতুন লগইন ইমেইল loginMap এ থাকে
  if (!u.includes('@')) { try { const m = await db.collection('loginMap').doc(u.toLowerCase()).get(); if (m.exists && m.data().email) email = m.data().email; } catch (e) {} }
  try {
    try { const k = document.getElementById('loginKeep'); await auth.setPersistence(k && !k.checked ? firebase.auth.Auth.Persistence.SESSION : firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
    // ফোনের কিবোর্ড অনেক সময় পাসওয়ার্ডের শেষে স্পেস/বড় হাতের অক্ষর দেয় — বিকল্পগুলোও চেষ্টা
    const def = u.includes('@') ? email : u.toLowerCase() + LOGIN_DOMAIN;
    const tries = [[email, p], [email, p.trim()], [def, p], [def, p.trim()]].filter((t, i, a) => t[1] && a.findIndex(x => x[0] === t[0] && x[1] === t[1]) === i);
    let last;
    for (const [em, pw] of tries) { try { await auth.signInWithEmailAndPassword(em, pw); last = null; break; } catch (e) { last = e; if (!/wrong-password|invalid-credential|invalid-login|user-not-found|INVALID_LOGIN/i.test(e.code + ' ' + e.message)) break; } }
    if (last) throw last;
  }
  catch (e) {
    const c = String(e.code || '') + ' ' + String(e.message || '');
    err.textContent = /too-many-requests/i.test(c) ? 'অনেকবার ভুল চেষ্টা হয়েছে — এই ফোন থেকে কিছুক্ষণ (১০-১৫ মিনিট) পর আবার চেষ্টা করুন'
      : /network-request-failed|offline/i.test(c) ? 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না — নেট চালু করে আবার চেষ্টা করুন'
      : /user-disabled/i.test(c) ? 'এই ইউজার বন্ধ (Disabled) করা আছে — এডমিনের সাথে যোগাযোগ করুন'
      : /wrong-password|invalid-credential|invalid-login|user-not-found|INVALID_LOGIN/i.test(c) ? 'ইউজার আইডি বা পাসওয়ার্ড ভুল (👁️ চেপে পাসওয়ার্ড দেখে মিলিয়ে নিন)'
      : 'লগইন হয়নি: ' + (e.code || e.message || 'অজানা সমস্যা');
    err.style.display = 'block';
  }
  finally { btn.disabled = false; btn.textContent = 'লগইন করুন →'; }
}
async function doLogout() { try { localStorage.removeItem('gaaBoot'); } catch (e) {} try { await auth.signOut(); } catch (e) {} location.hash = ''; location.reload(); }
async function loadPermissions() {
  if (isAdmin()) { App.user._pages = null; return; }
  let pages = [];
  if (App.user.group) { const g = await db.collection('permGroups').doc(App.user.group).get(); if (g.exists) pages = g.data().pages || []; }
  if (Array.isArray(App.user.pages) && App.user.pages.length) pages = App.user.pages; // ইউজার-ভিত্তিক ওভাররাইড
  // শুধু যেটুকু পারমিশন দেওয়া (গ্রুপ বা ইউজার) — রিপোর্টও টিক দেওয়া থাকলেই দেখবে, বাড়তি কিছু না
  App.user._pages = [...new Set([...pages, 'dashboard', 'home', 'profile'])];
}
async function onSignedIn(fbUser, refresh) {
  const ud = await db.collection('users').doc(fbUser.uid).get();
  if (!ud.exists) {
    // প্রথম ইউজার → Super Admin হিসেবে বুটস্ট্র্যাপ
    const any = await db.collection('users').limit(1).get();
    if (any.empty) {
      const u = { uid: fbUser.uid, email: fbUser.email, userId: fbUser.email.split('@')[0], name: 'Admin', group: 'Super Admin', branch: '', status: 'active', flags: { bm: true, backDate: true, controlling: true }, createdAt: FV.serverTimestamp() };
      await db.collection('users').doc(fbUser.uid).set(u);
      await db.collection('config').doc('bootstrap').set({ by: fbUser.uid, at: FV.serverTimestamp() }).catch(() => {});
      App.user = u;
    } else { toast('এই ইউজারের প্রোফাইল নেই — Admin এর সাথে যোগাযোগ করুন', 'error'); await auth.signOut(); return; }
  } else App.user = { uid: fbUser.uid, ...ud.data() };
  // পুরোনো (v1) ইউজার ডক: role → group
  if (!App.user.group && App.user.role) App.user.group = App.user.role === 'Admin' ? 'Super Admin' : App.user.role;
  if (!App.user.userId) App.user.userId = String(App.user.email || fbUser.email || App.user.name || fbUser.uid).split('@')[0];
  if (App.user.branch === undefined) App.user.branch = '';
  if (App.user.status === 'inactive') { toast('আপনার ইউজার নিষ্ক্রিয় করা আছে', 'error'); await auth.signOut(); return; }
  await loadPermissions();
  const bl = await Data.branches();
  const saved = localStorage.getItem('gaaBranch');
  const allowed = allowedBranches();
  App.branch = (saved && (!allowed || allowed.includes(saved)) && bl.some(b => b.code === saved)) ? saved : (App.user.branch || (bl[0] && bl[0].code) || '');
  db.collection('users').doc(fbUser.uid).update({ lastActivity: FV.serverTimestamp() }).catch(() => {});
  // eKisti "Users Location": লগইনের সময় লোকেশন (অনুমতি থাকলে, ব্যাকগ্রাউন্ডে)
  try { if (navigator.geolocation && navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') navigator.geolocation.getCurrentPosition(g => db.collection('userLocs').doc(fbUser.uid).set({ uid: fbUser.uid, userId: App.user.userId || '', branch: App.user.branch || '', lat: +g.coords.latitude.toFixed(6), lng: +g.coords.longitude.toFixed(6), acc: Math.round(g.coords.accuracy), at: FV.serverTimestamp() }).catch(() => {}), () => {}, { timeout: 15000 }); }).catch(() => {}); } catch (e) {}
  try { localStorage.setItem('gaaBoot', JSON.stringify({ uid: fbUser.uid, user: App.user, t: Date.now() })); } catch (e) {}
  LiveRev.start();
  if (refresh) { try { buildSidebar(); refreshBranchBadge(); } catch (e) {} return; }
  startApp();
}
// দ্রুত চালু: আগের লগইনের প্রোফাইল এই পিসি/ফোনে জমা থাকলে নেটের অপেক্ষা না করে সাথে সাথে অ্যাপ খোলে, পেছনে যাচাই হয়
function fastBoot() {
  try {
    const j = JSON.parse(localStorage.getItem('gaaBoot') || 'null');
    if (!j || !j.user || Date.now() - j.t > 7 * 86400000 || j.user.status === 'inactive' || j.user.mustChangePass) return null;
    App.user = j.user; const saved = localStorage.getItem('gaaBranch'); const allowed = allowedBranches();
    App.branch = (saved && (!allowed || allowed.includes(saved))) ? saved : (App.user.branch || saved || '');
    $('#loader').style.display = 'none'; startApp(); return j.uid;
  } catch (e) { return null; }
}
// চার্ট লাইব্রেরি দরকার হলে তবেই লোড (লগইন পেজ দ্রুত)
let _apexP = null;
function loadApex() { if (window.ApexCharts) return Promise.resolve(); return _apexP || (_apexP = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/apexcharts/3.45.1/apexcharts.min.js'; sc.async = true; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); })); }
// প্রিন্টে লোগো নিশ্চিত করতে data URL হিসেবে রাখা
function preloadLogo() { fetch('logo.png').then(r => r.blob()).then(b => { const fr = new FileReader(); fr.onload = () => App.logoData = fr.result; fr.readAsDataURL(b); }).catch(() => {}); }
// পাসওয়ার্ড রিসেটে ইউজারের uid বদলায় — পুরোনো uid এর লেনদেনও একই ইউজারের হিসেবে ধরা
App.uidAlias = {};
async function loadUidAlias() { try { const m = {}; (await db.collection('users').get()).docs.forEach(d => { const p = d.data().prevUids || []; m[d.id] = p; p.forEach(x => m[x] = [d.id, ...p.filter(y => y !== x)]); }); App.uidAlias = m; } catch (e) {} }
function sameUser(by, sel) { return by === sel || (!!by && (App.uidAlias[sel] || []).includes(by)); }
async function startApp() {
  preloadLogo();
  loadUidAlias();
  $('#loginScreen').style.display = 'none';
  $('#app').style.display = 'block';
  $('#hdrUser').textContent = (App.user.userId || App.user.email || '') + ' • ' + (App.user.group || '');
  await refreshBranchBadge();
  buildSidebar();
  loadNotice();
  if (window.innerWidth >= 768) { sidebarOpen = false; toggleSidebar(); }
  if (App.user.mustChangePass) { App.render('profile'); toast('🔑 নিরাপত্তার জন্য প্রথমে আপনার পাসওয়ার্ড পরিবর্তন করুন', 'info'); return; }
  App.render(location.hash.slice(1) || 'dashboard');
  setTimeout(prefetchData, 300); LiveRev.start();
}
// লগইনের পর পেছনে প্রয়োজনীয় তালিকা আগেই আনা — পরে পেজ খুললে সাথে সাথে দেখায়
function prefetchData() {
  const b = App.branch, q = [() => Data.branches(), () => Data.ledgers(), () => Data.holidays(), () => Data.purposes(), () => Data.instSettings(), () => Data.employees('')];
  if (b) q.push(() => Data.samities(b), () => Data.employees(b), () => Data.memberIdx(b), () => Data.accIdx(b));
  q.forEach(f => { try { f().catch(() => {}); } catch (e) {} }); // সমান্তরালে
}
async function refreshBranchBadge() {
  const b = await Data.branch(App.branch);
  $('#hdrBranch').textContent = b ? `${b.code} - ${b.name}` : 'শাখা নেই';
  $('#hdrDate').innerHTML = (b ? '<span class="bd-l">Business Date: </span>' : '') + fmtD(b ? (b.businessDate || today()) : today());
}
async function showBranchModal() {
  const allowed = allowedBranches();
  let list = await Data.branches(); if (allowed) list = list.filter(b => allowed.includes(b.code));
  const m = UI.modal('🏢 শাখা পরিবর্তন', `<select id="bmSel" class="full">${UI.opts(list, b => b.code, b => b.code + ' - ' + b.name, null)}</select>`, `<button class="btn btn-primary" id="bmOk">✅ নির্বাচন করুন</button>`);
  $('#bmSel', m).value = App.branch;
  $('#bmOk', m).onclick = async () => { App.branch = $('#bmSel', m).value; localStorage.setItem('gaaBranch', App.branch); m.remove(); await refreshBranchBadge(); App.render(App.current || 'dashboard'); };
}
async function loadNotice() {
  try {
    const s = await db.collection('notices').orderBy('createdAt', 'desc').limit(5).get();
    const n = s.docs.map(d => d.data()).find(x => !x.branch || x.branch === App.branch);
    const bar = $('#noticeBar');
    if (n) { bar.innerHTML = `<marquee style="color:${{ Red: '#c0392b', Green: '#1e8449', Yellow: '#b7950b', Black: '#000' }[n.color] || '#c0392b'}">${esc(n.text)}</marquee>`; bar.style.display = 'block'; }
    else bar.style.display = 'none';
  } catch (e) {}
}
document.addEventListener('DOMContentLoaded', () => {
  const bootUid = fastBoot();
  auth.onAuthStateChanged(async u => {
    $('#loader').style.display = 'none';
    if (u && Portal.isMember(u)) { try { localStorage.removeItem('gaaBoot'); } catch (e) {} Portal.boot(u); return; }
    if (u) { try { await onSignedIn(u, !!bootUid && bootUid === u.uid); } catch (e) { console.error(e); if (!bootUid) toast('লোড সমস্যা: ' + e.message, 'error'); } }
    else { if (bootUid) { try { localStorage.removeItem('gaaBoot'); } catch (e) {} location.reload(); return; } App.user = null; $('#app').style.display = 'none'; $('#loginScreen').style.display = 'flex'; try { if (/member=1/.test(location.search) || localStorage.getItem('gaaLoginTab') === 'member') Portal.tab('member'); } catch (e) {} }
  });
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && $('#loginScreen').style.display === 'flex') ($('#lgMember') && $('#lgMember').style.display !== 'none' ? Portal.login() : doLogin()); });

// ─────────────── জেনেরিক CRUD পেজ ───────────────
/* opts = {id, title, icon, coll, key (doc id field), fields:[spec], cols:2|3,
     list:{cols:[{h,f}], filter:[spec], query:(f)=>Query|Promise<rows>}, autoId:(data)=>Promise<id>,
     before:(data, isEdit, old)=>data, after:(data,isEdit)=>{}, submitLabel, searchLabel, canDelete, extraButtons } */
function CrudPage(o) {
  App.page(o.id, {
    title: o.title, icon: o.icon || '',
    render: () => `
      <div class="card">${o.top || ''}${UI.grid(o.fields, o.cols || 3)}
        <div class="actions">${UI.btn(o.submitLabel || '💾 সংরক্ষণ', `CrudPage.save('${o.id}',this)`, 'btn-success')}
        ${UI.btn('↺ নতুন', `CrudPage.reset('${o.id}')`, 'btn-secondary')}${o.extraButtons || ''}</div></div>
      ${o.list ? `<div class="card"><div class="card-title">${o.searchLabel || 'অনুসন্ধান'}</div>${o.list.filter ? UI.grid(o.list.filter, 4) : ''}
        <div class="actions">${UI.btn(o.searchLabel || 'অনুসন্ধান', `CrudPage.search('${o.id}',this)`, 'btn-info')} ${UI.btn('Print', `CrudPage.print('${o.id}')`, 'btn-outline')}</div>
        <div class="crud-list" style="margin-top:10px"></div></div>` : ''}`,
    init: async (el) => {
      el._edit = null;
      if (o.init) await o.init(el);
      if (o.list && o.list.auto !== false) await CrudPage.search(o.id);
    },
  });
  CrudPage.defs[o.id] = o;
}
CrudPage.defs = {};
CrudPage.root = id => $('#page-' + id);
CrudPage.reset = function (id) {
  const o = CrudPage.defs[id], el = CrudPage.root(id); el._edit = null;
  UI.reset($('.card', el), o.keepOnReset || ['branch']);
  $$('[data-k]', $('.card', el)).forEach(e => { if (e.dataset.lockEdit) e.readOnly = false; });
  if (o.onReset) o.onReset(el);
  if (o.onReset) o.onReset(el);
};
CrudPage.save = function (id, btn) {
  return guard(btn, async () => {
    const o = CrudPage.defs[id], el = CrudPage.root(id), form = $('.card', el);
    UI.validate(form);
    let data = UI.get(form);
    for (const f of o.fields) if (f.t === 'file') { const file = data[f.k]; delete data[f.k]; if (file) { busy(true, 'ছবি আপলোড হচ্ছে...'); try { data[f.k + 'Url'] = await uploadImage(file); } finally { busy(false); } } }
    const isEdit = !!el._edit;
    if (o.before) data = await o.before(data, isEdit, el._edit);
    let docId = isEdit ? el._edit.id : (o.key && data[o.key]) || null;
    if (!isEdit && o.autoId) { docId = await o.autoId(data); if (o.key) data[o.key] = docId; }
    const ref = docId ? db.collection(o.coll).doc(String(docId)) : db.collection(o.coll).doc();
    if (!isEdit) { const ex = await ref.get(); if (ex.exists) fail('এই আইডি আগে থেকেই আছে: ' + docId); data.createdBy = App.user.userId || App.user.uid; data.createdAt = FV.serverTimestamp(); }
    else { data.updatedBy = App.user.userId || App.user.uid; data.updatedAt = FV.serverTimestamp(); }
    await ref.set(data, { merge: true });
    if (o.after) await o.after({ ...data, id: ref.id }, isEdit);
    Cache.drop(o.cacheKey || '');
    toast(isEdit ? '✅ আপডেট হয়েছে' : '✅ সংরক্ষণ হয়েছে' + (docId ? ' — আইডি: ' + docId : ''));
    CrudPage.reset(id);
    if (o.list) CrudPage.search(id);
  });
};
CrudPage.search = async function (id, btn) {
  const o = CrudPage.defs[id], el = CrudPage.root(id); if (!el) return;
  const box = $('.crud-list', el); if (!box) return;
  return guard(btn, async () => {
    box.innerHTML = '<div class="mini">লোড হচ্ছে...</div>';
    const f = o.list.filter ? UI.get($$('.card', el)[1]) : {};
    let rows = o.list.query ? await o.list.query(f) : (await db.collection(o.coll).get()).docs.map(d => ({ id: d.id, ...d.data() }));
    if (rows && rows.docs) rows = rows.docs.map(d => ({ id: d.id, ...d.data() }));
    if (o.list.post) rows = o.list.post(rows, f);
    el._rows = rows;
    const cols = [...o.list.cols];
    if (o.list.actions !== false) cols.push({ h: 'Action', f: r => `<span class="list-actions">${UI.btn('✏️', `CrudPage.edit('${id}','${esc(r.id)}')`, 'btn-outline btn-sm')}${(typeof o.canDelete === 'function' ? o.canDelete(r) : o.canDelete) ? UI.btn('🗑️', `CrudPage.del('${id}','${esc(r.id)}',this)`, 'btn-danger btn-sm') : ''}${o.list.rowActions ? o.list.rowActions(r) : ''}</span>` });
    box.innerHTML = `<div class="mini">মোট: ${rows.length}</div>` + UI.table(cols, rows);
  });
};
CrudPage.edit = async function (id, docId) {
  const o = CrudPage.defs[id], el = CrudPage.root(id);
  const d = await db.collection(o.coll).doc(docId).get(); if (!d.exists) return;
  el._edit = { id: d.id, ...d.data() };
  const form = $('.card', el);
  if (o.beforeEdit) await o.beforeEdit(el, el._edit);
  UI.set(form, el._edit);
  if (o.key) { const k = UI.el(form, o.key); if (k) { k.readOnly = true; k.dataset.lockEdit = '1'; } }
  if (o.onEdit) await o.onEdit(el, el._edit);
  window.scrollTo(0, 0); toast('এডিট মোড — পরিবর্তন করে সংরক্ষণ চাপুন', 'info');
};
CrudPage.del = function (id, docId, btn) {
  const o = CrudPage.defs[id];
  if (!confirm('মুছে ফেলবেন?')) return;
  return guard(btn, async () => { if (o.beforeDelete) await o.beforeDelete(docId); await db.collection(o.coll).doc(docId).delete(); Cache.drop(o.cacheKey || ''); toast('মুছে ফেলা হয়েছে'); CrudPage.search(id); });
};
CrudPage.print = function (id) {
  const o = CrudPage.defs[id], el = CrudPage.root(id);
  printHTML(o.title + ' তালিকা', UI.table(o.list.cols, el._rows || []), { landscape: true, noSig: true });
};

// সাধারণ রিপোর্ট পেজ: ফিল্টার + "Print Report" + স্ক্রিনে প্রিভিউ
/* opts = {id, title, filters:[spec], run:(f)=>Promise<{html, sub, landscape}>, init(el), buttons:[[label, fnName]]} */
function ReportPage(o) {
  App.page(o.id, {
    title: o.title, icon: o.icon || '📄',
    render: () => `<div class="report-filter">${UI.grid(o.filters.filter(x => !x.adv), o.cols || 4)}${o.filters.some(x => x.adv) ? `<details class="adv-f"><summary>Advance Filter</summary>${UI.grid(o.filters.filter(x => x.adv), o.cols || 4)}</details>` : ''}
      <div class="filter-actions">${o.ek ? UI.btn(o.ek, `ReportPage.run('${o.id}',this)`, 'btn-success') : UI.btn(o.printLabel || 'Print Report', `ReportPage.run('${o.id}',this,true)`, 'btn-print') + UI.btn('Excel', `ReportPage.excel('${o.id}')`, 'btn-outline')}${(o.buttons || []).map(([l, m]) => UI.btn(l, `ReportPage.run('${o.id}',this,true,'${m}')`, 'btn-outline')).join('')}</div></div>
      <div class="card rpt-out"${o.ek ? '' : ' hidden'}><div class="mini">${o.ek ? '"' + o.ek + '" চাপুন' : ''}</div></div>`,
    init: async (el) => {
      const f = $('.report-filter', el);
      const keys = o.filters.map(x => x.k);
      if (keys.includes('branch')) await Pick.branch(f, 'branch', { all: o.allBranch });
      if (keys.includes('samity')) await Pick.samity(f, 'samity', 'branch');
      if (keys.includes('employee')) await Pick.employee(f, 'employee', 'branch', { blank: '— সব —' });
      if (keys.includes('member')) await Pick.member(f, 'member', 'branch', { samityKey: keys.includes('samity') ? 'samity' : null, closed: true });
      const bd = await businessDate();
      ['date', 'upto', 'from'].forEach(k => { const e = UI.el(f, k); if (e && !e.value) e.value = k === 'from' ? (o.fromDefault === 'month' ? bd.slice(0, 8) + '01' : bd) : bd; });
      if (o.init) await o.init(el, f);
    },
  });
  ReportPage.defs[o.id] = o;
}
ReportPage.defs = {};
ReportPage.run = function (id, btn, print, mode) {
  const o = ReportPage.defs[id], el = $('#page-' + id);
  return guard(btn, async () => {
    const f = UI.get($('.report-filter', el));
    $$('[data-req="1"]', $('.report-filter', el)).forEach(e => { if (!(isPickInp(e) ? e.dataset.val : e.value)) fail('"' + e.closest('.form-group').querySelector('label').textContent.replace('*', '').trim() + '" দিন'); });
    busy(true, 'রিপোর্ট তৈরি হচ্ছে...');
    let res; try { res = await o.run(f, mode); } finally { busy(false); }
    const b = f.branch ? await Data.branch(f.branch) : null;
    el._last = { ...res, branchName: b ? b.code + ' - ' + b.name : 'সকল শাখা' };
    $('.rpt-out', el).innerHTML = `<div class="mini" style="margin-bottom:6px">${res.sub || ''}</div>` + res.html;
    if (print) printHTML(res.title || o.title, res.html, { info: res.info || await ReportPage.info(o, f, el), landscape: res.landscape != null ? res.landscape : o.landscape, noSig: res.noSig, addr: res.addr, sheet: res.sheet });
  });
};
// eKisti এর মতো রিপোর্ট তথ্য: Reporting Date, Branch Name, Branch Address, Samity, Field Officer, Account Type
ReportPage.info = async function (o, f, el) {
  const fr = $('.report-filter', el); const txt = k => { const e = UI.el(fr, k); return e && e.tagName === 'SELECT' && e.selectedIndex >= 0 ? e.options[e.selectedIndex].text : ''; };
  const b = f.branch ? await Data.branch(f.branch) : null; const out = [];
  out.push(['Reporting Date', f.from && f.upto ? `${fmtD(f.from)} to ${fmtD(f.upto)}` : fmtD(f.date || f.upto || '')]);
  if ('branch' in f) { out.push(['Branch Name', b ? esc(b.name) : 'All Branch']); out.push(['Branch Address', b ? esc(b.address || '') : '']); }
  ['kind', 'ltype', 'dtype'].forEach(k => { if (k in f) out.push(['Account Type', f[k] ? esc(txt(k)) : 'All Account Type']); });
  if ('samity' in f) out.push(['Samity Name', f.samity ? esc(txt('samity')) : 'All']);
  if ('employee' in f) out.push(['Field Officer', f.employee ? esc(txt('employee')) : 'All Officer']);
  if ('member' in f && f.member) out.push(['Member', esc(UI.el(fr, 'member').value)]);
  if ('user' in f) out.push(['User Name', f.user ? esc(txt('user')) : 'All User']);
  if ('loc_country' in f) out.push(['Location Details', locActive(f) ? esc(LOC.map(([k]) => (f['loc_' + k] || '').trim()).filter(Boolean).join(', ')) : 'All Locations']);
  if (o.infoMap) out.forEach(p => { if (o.infoMap[p[0]]) p[0] = o.infoMap[p[0]]; });
  return out;
};
ReportPage.excel = async function (id) { const el = $('#page-' + id); await ReportPage.run(id, null, false); if (el._last) downloadExcel(ReportPage.defs[id].title, el._last.html); };
// Current Balance — একাউন্ট বাছাই করলে ব্যালেন্স দেখায় (eKisti)
const AccBal = {
  bind(root) { const s = UI.el(root, 'account'), o = UI.el(root, 'curBal'); if (!s || !o) return; const go = async () => { o.value = ''; if (!s.value) return; try { Cache.drop('acc_' + s.value); const a = await Data.account(s.value); if (a) o.value = amt(Math.abs(num(a.balance))); } catch (e) {} }; s.addEventListener('change', go); new MutationObserver(go).observe(s, { childList: true }); },
};
const F = { // সাধারণ ফিল্টার স্পেক
  branch: { k: 'branch', l: 'Branch Name', t: 'select' },
  samity: { k: 'samity', l: 'Samity Name', t: 'select' },
  employee: { k: 'employee', l: 'Employee Name', t: 'select' },
  member: { k: 'member', l: 'Member ID', t: 'member' },
  from: { k: 'from', l: 'From Date', t: 'date' },
  upto: { k: 'upto', l: 'Upto Date', t: 'date' },
  date: { k: 'date', l: 'Report Date', t: 'date' },
  btype: { k: 'btype', l: 'Branch Type', t: 'select', opts: [['me', 'Only Me'], ['all', 'All Branch'], ['others', 'All Others Branch']] },
  user: { k: 'user', l: 'User Name', t: 'select', opts: [['', '— সব —']] },
};

// eKisti: "Search ..." বাটন চাপলে নিচের তালিকা দেখায়
const EK = { show(btn) { const pg = btn.closest('.page'); const box = pg && pg.querySelector('.ek-rl'); if (box) { box.style.display = ''; box.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } };

// ─────────────── অ্যাপ ইনস্টল (PWA) ───────────────
const AppInstall = {
  ev: null,
  init() {
    if ('serviceWorker' in navigator) { const reg = () => navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(r => { try { r.update(); } catch (e) {} }).catch(() => {}); document.readyState === 'complete' ? reg() : window.addEventListener('load', reg); }
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (standalone) return;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); AppInstall.ev = e; AppInstall.bar(); });
    window.addEventListener('appinstalled', () => { AppInstall.hide(); toast('✅ অ্যাপ ইনস্টল হয়েছে — হোম স্ক্রিন থেকে খুলুন'); });
    if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !localStorage.getItem('gaaIosHint')) setTimeout(() => AppInstall.bar(true), 4000);
  },
  bar(ios) {
    if (document.getElementById('inst-bar')) return;
    const d = document.createElement('div'); d.id = 'inst-bar';
    d.innerHTML = ios ? `<span>📲 অ্যাপ হিসেবে রাখতে: নিচের <b>Share</b> ⬆️ → <b>Add to Home Screen</b></span><button onclick="localStorage.setItem('gaaIosHint',1);AppInstall.hide()">✕</button>`
      : `<span>📲 অ্যাপটি ফোনে ইনস্টল করুন — এক চাপে খুলবে</span><button class="ib-go" onclick="AppInstall.go()">ইনস্টল</button><button onclick="AppInstall.hide()">✕</button>`;
    document.body.appendChild(d);
  },
  async go() {
    if (!AppInstall.ev) { const ios = /iphone|ipad|ipod/i.test(navigator.userAgent); if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return toast('✅ অ্যাপ ইতিমধ্যে ইনস্টল করা আছে'); return alert(ios ? 'iPhone-এ: নিচের Share (⬆️) বাটন চাপুন → "Add to Home Screen"' : 'Chrome-এর উপরের ⋮ মেনু চাপুন → "Install app" বা "Add to Home screen"'); }
    AppInstall.ev.prompt(); try { await AppInstall.ev.userChoice; } catch (e) {} AppInstall.ev = null; AppInstall.hide(); },
  hide() { const d = document.getElementById('inst-bar'); d && d.remove(); },
};
AppInstall.init();

// 3D লগইন — মাউস/ফোন হেলালে কার্ড হালকা ঘোরে
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const set = (x, y) => { const b = innerWidth < 768 ? document.querySelector('#loginScreen .lg-form') : document.querySelector('#loginScreen .login-box'); if (b && innerWidth < 768) b.classList.add('tilt'); if (!b || document.getElementById('loginScreen').style.display !== 'flex') return; b.style.setProperty('--ry', (x * (innerWidth < 768 ? 16 : 9)).toFixed(2) + 'deg'); b.style.setProperty('--rx', (-y * (innerWidth < 768 ? 12 : 7)).toFixed(2) + 'deg'); };
  document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5); }, { passive: true });
  window.addEventListener('deviceorientation', e => { if (e.gamma == null) return; set(Math.max(-1, Math.min(1, e.gamma / 30)) / 2, Math.max(-1, Math.min(1, (e.beta - 40) / 30)) / 2); }, { passive: true });
})();
