// ═══════════════════════════════════════════════════════════════
// ইউজার সিটিং — নতুন ইউজার, তালিকা, পদ/ইউজার ভিত্তিক পারমিশন
// ═══════════════════════════════════════════════════════════════
const genPass = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; let p = ''; for (let i = 0; i < 8; i++) p += c[Math.floor(Math.random() * c.length)]; return p; };
async function groupNames() { const s = await db.collection('permGroups').get(); const n = s.docs.map(d => d.id); return n.length ? n : Object.keys(DEFAULT_GROUPS); }
// লিমিট চেক: সীমা ছাড়ালে লেনদেন অনুমোদনের জন্য pending
function needsAuth(kind, amount) {
  if (!App.user || isBM()) return false;
  const lim = num((App.user.limits || {})[kind]);
  return lim > 0 && num(amount) > lim;
}

const USER_FIELDS = [
  { k: 'branch', l: 'Branch Name', t: 'select', req: 1 }, { k: 'empId', l: 'Select Employee', t: 'select' }, { k: 'userId', l: 'User ID', req: 1, hint: 'লগইনের জন্য (ইংরেজি, স্পেস ছাড়া)' },
  { k: 'name', l: 'নাম', req: 1 }, { k: 'group', l: 'Permission Group', t: 'select', req: 1 }, { k: 'password', l: 'Password (খালি = অটো)', t: 'text' },
  { k: 'withdraw', l: 'Withdraw Limit', t: 'number', v: 0 }, { k: 'deposit', l: 'Deposit Limit', t: 'number', v: 0 }, { k: 'vrcv', l: 'Voucher Receive Limit', t: 'number', v: 0 },
  { k: 'vpay', l: 'Voucher Payment Limit', t: 'number', v: 0 }, { k: 'cash', l: 'Total Cash Limit', t: 'number', v: 0 }, { k: 'mobile', l: 'Mobile Number' },
  { k: 'email', l: 'Email Address' },
  { k: 'saleDue', l: 'Maximum Sales Due Amount', t: 'number', v: 0 }, { k: 'saleDisc', l: 'Maximum Sales Discount Amount', t: 'number', v: 0 }, { k: 'saleDiscRate', l: 'Maximum Sales Discount Rate', t: 'number', v: 0 },
  { t: 'html', span: 3, html: '<div class="form-group"><label>Branch Permissions (এই শাখাগুলোতেই কাজ করতে পারবে)</label><select data-k="branches" multiple size="4"></select></div>' },
  { k: 'hideBal', l: 'Hide Account Balance', t: 'checkbox' }, { k: 'controlling', l: 'Controlling Office User', t: 'checkbox' }, { k: 'bm', l: 'Branch Manager', t: 'checkbox' }, { k: 'backDate', l: 'Back Date Posting', t: 'checkbox' },
  { k: 'salePriceEdit', l: 'Edit Sales Price', t: 'checkbox' }, { k: 'salePriceReduce', l: 'Allow Sales Price Reduce', t: 'checkbox' }, { k: 'purchaseView', l: 'Allow Purchase Price View', t: 'checkbox' }, { k: 'agentMgr', l: 'Agent Manager', t: 'checkbox' }, // eKisti এর ৮টা অপশন
];
App.page('userCreate', {
  title: 'নতুন ইউজার তৈরি', icon: '👤',
  render: () => UI.card('', UI.grid(USER_FIELDS, 3) + `<div class="actions">${UI.btn('Create New User', 'Users.create(this)', 'btn-success')}</div><div class="newcred"></div>`),
  init: async el => {
    await Pick.branch(el, 'branch'); await Pick.employee(el, 'empId', 'branch', { blank: '- Select an option -' });
    UI.fill(UI.el(el, 'group'), await groupNames(), g => g, g => g, '- Select an option -');
    const bs = await Data.branches(); UI.el(el, 'branches').innerHTML = UI.opts(bs, b => b.code, b => b.code + '-' + b.name, null);
    UI.el(el, 'empId').addEventListener('change', async () => { const e = (await Data.employees(UI.el(el, 'branch').value)).find(x => x.empId === UI.el(el, 'empId').value); if (e) { UI.el(el, 'name').value = e.name; UI.el(el, 'mobile').value = e.mobile || ''; } });
  },
});
const Users = {
  // eKisti "Users Location" — শেষ লগইনের লোকেশন
  async locations() {
    const br = (UI.el($('#page-userList'), 'branch') || {}).value || '';
    const locs = {}; (await db.collection('userLocs').get()).docs.forEach(d => { locs[d.id] = d.data(); });
    const us = (await db.collection('users').get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(u => !br || String(u.branch || '') === String(br)).map(u => ({ ...u, lastLoc: locs[u.id] || u.lastLoc }));
    UI.modal('📍 Users Location', UI.table([{ h: 'User Name', f: u => esc(u.userId || u.email || '') }, { h: 'Name', f: u => esc(u.name || '') }, { h: 'Branch', f: u => u.branch || 'সব' }, { h: 'Last Activity', f: u => tsStr(u.lastActivity) }, { h: 'Location', f: u => u.lastLoc ? `<a target="_blank" href="https://maps.google.com/?q=${u.lastLoc.lat},${u.lastLoc.lng}">📍 ${u.lastLoc.lat}, ${u.lastLoc.lng}</a> <span class="mini">(±${u.lastLoc.acc || '?'}m, ${tsStr(u.lastLoc.at)})</span>` : '<span class="mini">লোকেশন নেই</span>' }], us), '');
  },
  create(btn) {
    const el = $('#page-userCreate');
    return guard(btn, async () => {
      if (!isAdmin()) fail('শুধু Super Admin ইউজার তৈরি করতে পারবেন');
      UI.validate(el); const f = UI.get(el);
      const userId = f.userId.toLowerCase().replace(/\s+/g, '');
      if (!/^[a-z0-9._-]{3,}$/.test(userId)) fail('User ID শুধু ইংরেজি অক্ষর/সংখ্যা (কমপক্ষে ৩)');
      const dup = await db.collection('users').where('userId', '==', userId).get(); if (!dup.empty) fail('এই User ID আগে থেকে আছে');
      const pass = f.password || genPass(); if (pass.length < 6) fail('পাসওয়ার্ড কমপক্ষে ৬ অক্ষর');
      const email = userId + LOGIN_DOMAIN;
      const sec = firebase.apps.find(a => a.name === 'sec') || firebase.initializeApp(firebaseConfig, 'sec');
      const cred = await sec.auth().createUserWithEmailAndPassword(email, pass);
      const uid = cred.user.uid; try { await sec.auth().signOut(); } catch (e) {}
      const branches = [...UI.el(el, 'branches').selectedOptions].map(o => o.value);
      await db.collection('users').doc(uid).set({
        uid, userId, email, name: f.name, empId: f.empId || '', branch: f.branch, branches, group: f.group, mobile: f.mobile, contactEmail: f.email,
        limits: { withdraw: num(f.withdraw), deposit: num(f.deposit), vrcv: num(f.vrcv), vpay: num(f.vpay), cash: num(f.cash), saleDue: num(f.saleDue), saleDisc: num(f.saleDisc), saleDiscRate: num(f.saleDiscRate) },
        flags: { hideBal: f.hideBal, controlling: f.controlling, bm: f.bm, backDate: f.backDate, salePriceEdit: f.salePriceEdit, salePriceReduce: f.salePriceReduce, purchaseView: f.purchaseView, agentMgr: f.agentMgr }, status: 'active', pages: [], mustChangePass: true,
        createdBy: App.user.userId, createdAt: FV.serverTimestamp(),
      });
      db.collection('loginMap').doc(userId).set({ email, uid, at: FV.serverTimestamp() }).catch(() => {});
      $('.newcred', el).innerHTML = Users.credBox(userId, pass, f.name, f.mobile);
      UI.reset(el, ['branch']);
    });
  },
  // ইউজার কোন লিংকে গিয়ে লগইন করবে — লিংক + আইডি + পাসওয়ার্ড (কপি / WhatsApp)
  loginUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); },
  credBox(userId, pass, name, mobile) {
    const url = Users.loginUrl();
    const msg = `${App.org.name}\nসফটওয়্যারে লগইন করুন:\nলিংক: ${url}\nUser ID: ${userId}\nPassword: ${pass}\n(প্রথম লগইনের পর "আমার প্রোফাইল" থেকে পাসওয়ার্ড পরিবর্তন করুন)`;
    const wa = 'https://wa.me/' + (mobile ? '88' + String(mobile).replace(/^\+?88/, '') : '') + '?text=' + encodeURIComponent(msg);
    return `<div class="alert alert-success" style="margin-top:10px;line-height:1.9">✅ ইউজার ${name ? esc(name) + ' ' : ''}তৈরি হয়েছে। এই তথ্য ইউজারকে দিন:<br>
      🌐 লগইন লিংক: <b><a href="${esc(url)}" target="_blank">${esc(url)}</a></b><br>👤 User ID: <b>${esc(userId)}</b><br>🔑 Password: <b>${esc(pass)}</b>
      <div class="actions" style="margin-top:6px">${UI.btn('📋 কপি করুন', `navigator.clipboard.writeText(${esc(JSON.stringify(msg))}).then(()=>toast('✅ কপি হয়েছে'))`, 'btn-outline btn-sm')}<a class="btn btn-success btn-sm" href="${esc(wa)}" target="_blank">WhatsApp এ পাঠান</a></div>
      <div class="mini">ইউজার মোবাইল/কম্পিউটারের ব্রাউজারে এই লিংক খুলে User ID ও Password দিয়ে লগইন করবেন। প্রথম লগইনে পাসওয়ার্ড পরিবর্তন করতে বলা হবে।</div></div>`;
  },
  // পাসওয়ার্ড রিসেট (সার্ভার ছাড়া): নতুন লগইন একাউন্ট তৈরি → প্রোফাইল সেখানে সরানো → পুরোনোটা বন্ধ
  // User ID একই থাকে; লগইনের সময় loginMap থেকে নতুন ইমেইল খুঁজে নেয়
  async resetPass(uid, userId) {
    if (!isAdmin()) return toast('শুধু Super Admin পাসওয়ার্ড রিসেট করতে পারবেন', 'error');
    if (uid === App.user.uid) return toast('নিজের পাসওয়ার্ড "আমার প্রোফাইল" থেকে পরিবর্তন করুন', 'error');
    if (!confirm(userId + ' এর পাসওয়ার্ড রিসেট করবেন?\nনতুন পাসওয়ার্ড দেখানো হবে, পুরোনো পাসওয়ার্ড আর কাজ করবে না।')) return;
    busy(true, 'পাসওয়ার্ড রিসেট হচ্ছে...');
    try {
      const ref = db.collection('users').doc(uid); const old = (await ref.get()).data();
      if (!old) throw new Error('ইউজার পাওয়া যায়নি');
      const uidKey = String(old.userId || userId).toLowerCase();
      // ১) loginMap লেখার অনুমতি আছে কিনা আগে দেখা (Rules publish না হলে এখানেই থামবে)
      const mapRef = db.collection('loginMap').doc(uidKey);
      try { await mapRef.set({ email: old.email || (uidKey + LOGIN_DOMAIN), uid, at: FV.serverTimestamp() }, { merge: true }); }
      catch (e) { throw new Error('Firestore Rules আপডেট করা নেই — নতুন Rules Publish করুন (loginMap)'); }
      // ২) নতুন লগইন একাউন্ট
      const pass = genPass(); const sec = firebase.apps.find(a => a.name === 'sec') || firebase.initializeApp(firebaseConfig, 'sec');
      let gen = num(old.authGen), email = '', cred = null;
      for (let i = 0; i < 6 && !cred; i++) {
        gen++; email = uidKey + '.r' + gen + LOGIN_DOMAIN;
        try { cred = await sec.auth().createUserWithEmailAndPassword(email, pass); }
        catch (e) { if (e.code !== 'auth/email-already-in-use') throw e; }
      }
      if (!cred) throw new Error('নতুন একাউন্ট তৈরি করা যায়নি');
      const newUid = cred.user.uid; try { await sec.auth().signOut(); } catch (e) {}
      // ৩) প্রোফাইল নতুন একাউন্টে সরানো + পুরোনোটা মুছে ফেলা (পুরোনো পাসওয়ার্ডে আর লগইন হবে না)
      const b = db.batch();
      b.set(db.collection('users').doc(newUid), { ...old, uid: newUid, email, authGen: gen, mustChangePass: true, prevUids: [...(old.prevUids || []), uid], passwordResetAt: FV.serverTimestamp(), passwordResetBy: App.user.userId });
      b.delete(ref);
      b.set(mapRef, { email, uid: newUid, at: FV.serverTimestamp(), by: App.user.userId });
      await b.commit();
      busy(false);
      UI.modal('🔑 নতুন পাসওয়ার্ড', Users.credBox(old.userId || userId, pass, old.name, old.mobile));
      App.render('userList');
    } catch (e) { busy(false); toast('রিসেট ব্যর্থ: ' + e.message, 'error'); }
  },
  async toggle(uid, st) {
    await db.collection('users').doc(uid).update({ status: st === 'active' ? 'inactive' : 'active' });
    toast('✅ পরিবর্তন হয়েছে'); App.render('userList');
  },
  // Super Admin: ইউজার মুছে ফেলা (প্রোফাইল মুছলে আর লগইন করতে পারবে না)
  async del(uid, userId, btn) {
    if (!isAdmin()) return toast('শুধু Super Admin ইউজার মুছতে পারবেন', 'error');
    if (uid === App.user.uid) return toast('নিজেকে মুছতে পারবেন না', 'error');
    if (!confirm('ইউজার "' + userId + '" সম্পূর্ণ মুছে ফেলবেন? সে আর লগইন করতে পারবে না।')) return;
    return guard(btn, async () => {
      const d = (await db.collection('users').doc(uid).get()).data() || {};
      const b = db.batch(); b.delete(db.collection('users').doc(uid));
      b.set(db.collection('deleteLog').doc(), { kind: 'user', branch: d.branch || '', title: (d.userId || '') + ' - ' + (d.name || ''), accType: d.group || '', balance: 0, vouchers: [], reason: 'User delete', by: App.user.userId, byName: App.user.name || '', on: FV.serverTimestamp(), date: today() });
      await b.commit();
      if (d.userId) db.collection('loginMap').doc(String(d.userId).toLowerCase()).delete().catch(() => {});
      toast('🗑️ ইউজার মুছে ফেলা হয়েছে — ' + userId); App.render('userList');
    });
  },
  async edit(uid) {
    const d = (await db.collection('users').doc(uid).get()).data();
    const fields = USER_FIELDS.filter(f => !['userId', 'password', 'empId'].includes(f.k));
    const m = UI.modal('✏️ ইউজার এডিট — ' + esc(d.userId), UI.grid(fields, 3), UI.btn('💾 সংরক্ষণ', 'Users.saveEdit(this)', 'btn-success'));
    m.dataset.uid = uid;
    await Pick.branch(m, 'branch'); UI.fill(UI.el(m, 'group'), await groupNames(), g => g, g => g, null);
    const bs = await Data.branches(); UI.el(m, 'branches').innerHTML = UI.opts(bs, b => b.code, b => b.code + '-' + b.name, null);
    UI.set(m, { ...d, ...(d.limits || {}), ...(d.flags || {}), email: d.contactEmail || '' });
    [...UI.el(m, 'branches').options].forEach(o => o.selected = (d.branches || []).includes(o.value));
  },
  saveEdit(btn) {
    const m = btn.closest('.modal');
    return guard(btn, async () => {
      const f = UI.get(m);
      await db.collection('users').doc(m.dataset.uid).update({
        name: f.name, branch: f.branch, group: f.group, mobile: f.mobile, contactEmail: f.email, branches: [...UI.el(m, 'branches').selectedOptions].map(o => o.value),
        limits: { withdraw: num(f.withdraw), deposit: num(f.deposit), vrcv: num(f.vrcv), vpay: num(f.vpay), cash: num(f.cash), saleDue: num(f.saleDue), saleDisc: num(f.saleDisc), saleDiscRate: num(f.saleDiscRate) },
        flags: { hideBal: f.hideBal, controlling: f.controlling, bm: f.bm, backDate: f.backDate, salePriceEdit: f.salePriceEdit, salePriceReduce: f.salePriceReduce, purchaseView: f.purchaseView, agentMgr: f.agentMgr }, updatedBy: App.user.userId, updatedAt: FV.serverTimestamp(),
      });
      m.remove(); toast('✅ আপডেট হয়েছে'); App.render('userList');
    });
  },
};
App.page('userList', {
  title: 'ইউজার তালিকা', icon: '👥',
  render: () => `<div class="report-filter">${UI.grid([{ k: 'branch', l: 'Branch Name', t: 'select' }, { k: 'emp', l: 'Select Employee', t: 'select' }, { k: 'q', l: 'User ID / নাম' }], 4)}<div class="filter-actions">${UI.btn('Search User', "App._ul=UI.get($('#page-userList'));App.render('userList')")}${UI.btn('📍 Users Location', 'Users.locations()', 'btn-info')}</div></div><div class="card ul"></div>`,
  init: async el => {
    await Pick.branch(el, 'branch', { all: true });
    // eKisti: যে শাখা বাছাই করা, শুধু সেই শাখার ইউজার (প্রথমবার বর্তমান শাখা)
    const keep = App._ul || { branch: App.branch || '', q: '' }; App._ul = null; UI.el(el, 'branch').value = keep.branch || ''; UI.el(el, 'q').value = keep.q || '';
    try { const es = keep.branch ? await Data.employees(keep.branch) : []; UI.fill(UI.el(el, 'emp'), es, e => e.empId || e.id, e => (e.empId || e.id) + '-' + e.name, '- Select an option -'); UI.el(el, 'emp').value = keep.emp || ''; } catch (e) {}
    const f = UI.get(el); let rows = (await db.collection('users').get()).docs.map(d => ({ id: d.id, ...d.data() }));
    if (f.branch) rows = rows.filter(r => String(r.branch || '') === String(f.branch));
    if (f.q) rows = rows.filter(r => (r.userId + ' ' + r.name).toLowerCase().includes(f.q.toLowerCase()));
    if (f.emp) rows = rows.filter(r => String(r.empId || '') === String(f.emp));
    $('.ul', el).innerHTML = UI.table([
      { h: 'Branch Code', f: r => r.branch || 'সব' }, { h: 'Employee ID', f: r => r.empId || '' }, { h: 'Name', f: r => esc(r.name || '') }, { h: 'User Name', f: r => esc(r.userId || r.email) },
      { h: 'Group', f: r => esc(r.group || '') }, { h: 'Password Status', f: r => r.mustChangePass ? '<span class="tag orange">Default</span>' : '<span class="tag green">Changed</span>' }, { h: 'User Status', f: r => r.status === 'inactive' ? '<span class="tag red">Inactive</span>' : '<span class="tag green">Active</span>' }, { h: 'Last Activity', f: r => tsStr(r.lastActivity) },
      { h: 'Action', f: r => `<span class="list-actions">${UI.btn('✏️', `Users.edit('${r.id}')`, 'btn-outline btn-sm')}${UI.btn('🔑', `Users.resetPass('${r.id}','${esc(r.userId)}')`, 'btn-warning btn-sm')}${r.id !== App.user.uid ? UI.btn(r.status === 'inactive' ? '✅' : '⛔', `Users.toggle('${r.id}','${r.status || 'active'}')`, 'btn-secondary btn-sm') : ''}${isAdmin() && r.id !== App.user.uid ? UI.btn('🗑️', `Users.del('${r.id}','${esc(r.userId || r.email || '')}',this)`, 'btn-danger btn-sm') : ''}</span>` },
    ], rows);
  },
});

// ── পারমিশন চেকলিস্ট ──
function permChecklist(selected) {
  const sel = new Set(selected || []);
  // eKisti: Module বাছাই করলে শুধু সেই মডিউলের পেজ দেখায় (অন্যগুলোর টিক বদলায় না)
  const mod = `<div class="form-group" style="max-width:360px;margin-bottom:10px"><label>Module</label><select onchange="$$('.perm-sec',this.closest('.card')).forEach((d,i)=>d.style.display=(this.value===''||this.value==String(i))?'':'none')"><option value="">— সব মডিউল —</option>${MENU.map((sec, i) => `<option value="${i}">${esc(sec.t)}</option>`).join('')}</select></div>`;
  return mod + MENU.map(sec => {
    const items = sec.page ? [[sec.t, sec.page]] : sec.items;
    const uniq = items.filter(([, p], i) => items.findIndex(x => x[1] === p) === i);
    return `<div class="perm-sec" style="margin-bottom:10px"><label style="font-weight:700;color:var(--primary)"><input type="checkbox" onchange="$$('input[data-p]',this.closest('.perm-sec')).forEach(c=>c.checked=this.checked)"> ${esc(sec.t)}</label>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:2px 10px;padding-left:18px">${uniq.map(([t, p]) => `<label style="font-size:13px"><input type="checkbox" data-p="${p}" ${sel.has(p) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div></div>`;
  }).join('');
}
const readPerms = root => [...new Set($$('input[data-p]:checked', root).map(c => c.dataset.p))];
App.page('groupPerm', {
  title: 'পদ ভিত্তিক পারমিশন', icon: '🛡️',
  render: () => UI.card('', UI.grid([{ k: 'group', l: 'Group Name', t: 'select' }, { k: 'newGroup', l: 'নতুন Group Name (ঐচ্ছিক)' }], 3) + '<div class="pl"></div>' + `<div class="actions">${UI.btn('Save', 'GroupPerm.save(this)', 'btn-success')}</div>`),
  init: async el => {
    UI.fill(UI.el(el, 'group'), await groupNames(), g => g, g => g, null);
    const load = async () => { const g = await db.collection('permGroups').doc(UI.el(el, 'group').value).get(); $('.pl', el).innerHTML = UI.el(el, 'group').value === 'Super Admin' ? '<div class="alert alert-info">Super Admin সব পেজ দেখতে পারে।</div>' : permChecklist(g.exists ? g.data().pages : []); };
    UI.el(el, 'group').addEventListener('change', load); await load();
  },
});
const GroupPerm = {
  save(btn) {
    const el = $('#page-groupPerm');
    return guard(btn, async () => {
      if (!isAdmin()) fail('শুধু Super Admin');
      const f = UI.get(el); const name = (f.newGroup || f.group).trim(); if (!name) fail('Group দিন');
      await db.collection('permGroups').doc(name).set({ name, pages: readPerms(el), updatedBy: App.user.userId, updatedAt: FV.serverTimestamp() });
      toast('✅ ' + name + ' পারমিশন সংরক্ষণ হয়েছে');
    });
  },
};
App.page('userPerm', {
  title: 'ইউজার ভিত্তিক পারমিশন', icon: '🛡️',
  render: () => UI.card('', UI.grid([{ k: 'branch', l: 'Branch Name', t: 'select' }, { k: 'user', l: 'User Name', t: 'select' }], 3) + '<div class="mini">টিক দেওয়া থাকলে গ্রুপের বদলে এই পারমিশন কাজ করবে। সব টিক তুলে সংরক্ষণ করলে আবার গ্রুপের পারমিশন চলবে।</div><div class="pl" style="margin-top:8px"></div>' + `<div class="actions">${UI.btn('Save', 'UserPerm.save(this)', 'btn-success')}</div>`),
  init: async el => {
    await Pick.branch(el, 'branch', { all: true });
    const users = (await db.collection('users').get()).docs.map(d => ({ id: d.id, ...d.data() }));
    const fillU = () => { const b = UI.el(el, 'branch').value; UI.fill(UI.el(el, 'user'), users.filter(u => !b || u.branch === b), u => u.id, u => (u.userId || u.email) + ' — ' + (u.group || ''), '------------'); };
    const load = () => { const u = users.find(x => x.id === UI.el(el, 'user').value); $('.pl', el).innerHTML = u ? permChecklist(u.pages || []) : ''; };
    UI.el(el, 'branch').addEventListener('change', () => { fillU(); load(); }); UI.el(el, 'user').addEventListener('change', load); fillU();
  },
});
const UserPerm = {
  save(btn) {
    const el = $('#page-userPerm');
    return guard(btn, async () => { if (!isAdmin()) fail('শুধু Super Admin'); const uid = UI.el(el, 'user').value; if (!uid) fail('ইউজার বাছাই করুন'); await db.collection('users').doc(uid).update({ pages: readPerms(el) }); toast('✅ সংরক্ষণ হয়েছে'); });
  },
};
