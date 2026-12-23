// ═══════════════════════════════════════════════════════════════
// সদস্য পরিচালনা — ভর্তি, তালিকা, ক্লোজিং, সমিতি স্থানান্তর
// ═══════════════════════════════════════════════════════════════
const MEMBER_DOC_FIELDS = [{ k: 'photo', l: 'Profile Pic:', t: 'file' }, { k: 'signature', l: 'Signature Pic:', t: 'file' }];
const MEMBER_NOM_FIELDS = [
  { k: 'nomName', l: 'নমিনি নাম' }, { k: 'nomFather', l: 'পিতার নাম' }, { k: 'nomMother', l: 'মাতার নাম' }, { k: 'nomPhone', l: 'মোবাইল' },
  { k: 'nomRelation', l: 'সম্পর্ক' }, { k: 'nomNid', l: 'জাতীয় পরিচয় পত্র' }, { k: 'nomAddr', l: 'ঠিকানা', t: 'textarea' },
];
const MEMBER_NOMDOC_FIELDS = [{ k: 'nomPhoto', l: 'Profile Pic:', t: 'file' }, { k: 'nomSignature', l: 'Signature Pic:', t: 'file' }, { k: 'document', l: 'Upload Documents', t: 'file' }];
const MEMBER_FIELDS = [
  { k: 'branch', l: 'শাখা নাম', t: 'select', req: 1 }, { k: 'name', l: 'সদস্য নাম', req: 1 }, { k: 'samity', l: 'সমিতি নাম', t: 'select', req: 1 },
  { k: 'father', l: 'পিতার নাম' }, { k: 'mother', l: 'মাতার নাম' }, { k: 'spouse', l: 'স্বামী / স্ত্রী' },
  { k: 'mobile', l: 'মোবাইল', req: 1 }, { k: 'portalPin', l: 'গ্রাহক অ্যাপ PIN (৪ সংখ্যা)', hint: 'মোবাইল না থাকলে বা অন্য PIN দিতে চাইলে — খালি রাখলে মোবাইলের শেষ ৪ সংখ্যাই PIN' }, { k: 'joinDate', l: 'ভর্তির তারিখ', t: 'date', req: 1 }, { k: 'presentAddr', l: 'বর্তমান ঠিকানা', t: 'textarea' },
  { k: 'permAddr', l: 'স্থায়ী ঠিকানা', t: 'textarea' }, { k: 'country', l: 'দেশ (Country)', v: 'Bangladesh' }, { k: 'division', l: 'বিভাগ (Division)' }, { k: 'district', l: 'জেলা (District)' }, { k: 'upazila', l: 'থানা/উপজেলা (Police Station)' }, { k: 'union', l: 'ওয়ার্ড/ইউনিয়ন (Word/Union)' }, { k: 'village', l: 'গ্রাম (Village)' }, { k: 'share', l: 'শেয়ার পরিমান TK', t: 'number' }, { k: 'reference', l: 'রেফারেন্স' },
  { k: 'nid', l: 'জাতীয় পরিচয় পত্র' }, { k: 'birthId', l: 'জন্ম সনদ' }, { k: 'email', l: 'ই-মেইল' },
  { k: 'blood', l: 'রক্তের গ্রুপ', t: 'select', opts: BLOOD }, { k: 'sex', l: 'লিঙ্গ', t: 'select', opts: GENDER }, { k: 'religion', l: 'ধর্ম', t: 'select', opts: RELIGION },
  { k: 'marital', l: 'বৈবাহিক অবস্থা', t: 'select', opts: MARITAL }, { k: 'dob', l: 'জন্ম তারিখ', t: 'date' }, { k: 'income', l: 'মাসিক আয়', t: 'number' },
  { k: 'profession', l: 'পেশা' }, { k: 'admitFee', l: 'ভর্তি ফি', t: 'number' }, { k: 'passbookFee', l: 'পাসবই ফি', t: 'number' },
  { k: 'lat', l: 'Latitude', ro: 1 }, { k: 'lng', l: 'Longitude', ro: 1 },
];
App.page('memberAdd', {
  title: 'সদস্য ভর্তি', icon: '➕',
  render: p => `<div class="member-form">`
    + UI.card(`<span>👤 ${p.edit ? 'সদস্য এডিট — ' + esc(p.edit) : 'সদস্য তথ্য'}</span>`, UI.grid(MEMBER_FIELDS, 3), `<span class="card-title-act">${UI.btn('Set Map Location', 'Member.geo()', 'btn-success btn-sm')}</span>`)
    + UI.card('<span>📎 সদস্য নথি</span>', UI.grid(MEMBER_DOC_FIELDS, 3))
    + UI.card('<span>👥 নমিনির তথ্য</span>', UI.grid(MEMBER_NOM_FIELDS, 3))
    + UI.card('<span>📎 নমিনির নথি</span>', UI.grid(MEMBER_NOMDOC_FIELDS, 3))
    + `<div class="card"><div class="actions" style="justify-content:center">
      ${UI.btn(p.edit ? '💾 আপডেট' : '✅ সদস্য তৈরি', 'Member.save(this)', 'btn-success')}
      ${UI.btn('🔍 সদস্য সার্চ', "App.go('memberList')", 'btn-info')}</div></div></div>`,
  init: async (el, p) => {
    await Pick.branch(el, 'branch'); await Pick.samity(el, 'samity', 'branch', { all: false });
    UI.el(el, 'joinDate').value = await businessDate();
    el._edit = null;
    if (p.edit) {
      const m = await Data.member(p.edit); if (!m) return toast('সদস্য পাওয়া যায়নি', 'error');
      el._edit = m; UI.el(el, 'branch').value = m.branch; UI.el(el, 'branch').dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 300));
      UI.set(el, { ...m, ...(m.nominee ? { nomName: m.nominee.name, nomFather: m.nominee.father, nomMother: m.nominee.mother, nomPhone: m.nominee.phone, nomRelation: m.nominee.relation, nomNid: m.nominee.nid, nomAddr: m.nominee.address } : {}) });
      ['photo', 'signature', 'document', 'nomPhoto', 'nomSignature'].forEach(k => CamF.set(el, k, m[k + 'Url'])); // আগের ছবি দেখাও
      ['share', 'admitFee', 'passbookFee', 'branch', 'samity'].forEach(k => { const e = UI.el(el, k); e.readOnly = true; e.disabled = true; });
      if (p.doc) setTimeout(() => { const c = [...$$('.card', el)].find(x => /সদস্য নথি/.test(x.textContent)); c && c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 400); // Edit Document
    }
  },
});
const Member = {
  geo() {
    const el = $('#page-memberAdd');
    if (!navigator.geolocation) return toast('লোকেশন সাপোর্ট নেই', 'error');
    navigator.geolocation.getCurrentPosition(p => { UI.el(el, 'lat').value = p.coords.latitude.toFixed(6); UI.el(el, 'lng').value = p.coords.longitude.toFixed(6); toast('📍 লোকেশন সেট হয়েছে'); }, e => toast('লোকেশন পাওয়া যায়নি: ' + e.message, 'error'), { enableHighAccuracy: true, timeout: 15000 });
  },
  save(btn) {
    const el = $('#page-memberAdd');
    return guard(btn, async () => {
      UI.validate(el); const f = UI.get(el);
      if (f.mobile && !/^01\d{9}$/.test(f.mobile)) fail('মোবাইল নম্বর ১১ ডিজিট (01XXXXXXXXX) দিন');
      if (f.portalPin && !/^\d{4}$/.test(String(f.portalPin))) fail('গ্রাহক অ্যাপ PIN ঠিক ৪ সংখ্যার দিন');
      busy(true, 'সংরক্ষণ হচ্ছে...');
      try {
        const up = {};
        await Promise.all(['photo', 'signature', 'document', 'nomPhoto', 'nomSignature'].filter(k => f[k]).map(async k => { up[k + 'Url'] = await uploadImage(f[k]); })); // একসাথে আপলোড — দ্রুত
        const data = {
          name: f.name, father: f.father, mother: f.mother, spouse: f.spouse, mobile: f.mobile, portalPin: String(f.portalPin || ''), joinDate: f.joinDate, presentAddr: f.presentAddr, permAddr: f.permAddr,
          country: f.country || '', division: f.division || '', district: f.district || '', upazila: f.upazila || '', union: f.union || '', village: f.village || '',
          reference: f.reference, nid: f.nid, birthId: f.birthId, email: f.email, blood: f.blood, sex: f.sex, religion: f.religion, marital: f.marital, dob: f.dob,
          income: num(f.income), profession: f.profession, lat: f.lat, lng: f.lng,
          nominee: { name: f.nomName, father: f.nomFather, mother: f.nomMother, phone: f.nomPhone, relation: f.nomRelation, nid: f.nomNid, address: f.nomAddr }, ...up,
        };
        if (el._edit) {
          const m = el._edit; const b = db.batch();
          b.update(db.collection('members').doc(m.id), { ...data, updatedBy: App.user.userId, updatedAt: FV.serverTimestamp() });
          Idx.setMember(b, m.branch, { ...m, ...data, memberId: m.id });
          await b.commit(); toast('✅ সদস্যের তথ্য আপডেট হয়েছে'); App.go('memberList'); return;
        }
        // ডুপ্লিকেট NID/মোবাইল সতর্কতা
        const idx = await Data.members(f.branch);
        const dupM = idx.find(x => x.status !== 'closed' && ((f.nid && x.nid === f.nid) || x.mobile === f.mobile));
        if (dupM && !confirm(`সতর্কতা: ${dupM.id} - ${dupM.name} এর সাথে মোবাইল/NID মিলে যাচ্ছে। তবুও ভর্তি করবেন?`)) return;
        const seq = await Member.nextId(f.branch);
        const memberId = f.branch + pad(seq, 6); // eKisti: শাখা + ৬ ডিজিট (101000001)
        const pending = !isBM();
        const sam = await Data.samity(f.samity);
        const mdoc = { memberId, branch: f.branch, samity: f.samity, ...data, status: pending ? 'pending' : 'active', shareAdmit: num(f.share), admitFee: num(f.admitFee), passbookFee: num(f.passbookFee), createdBy: App.user.userId, createdAt: FV.serverTimestamp() };
        const share = num(f.share), fee = num(f.admitFee), pbf = num(f.passbookFee);
        const shareAcc = 'S' + memberId;
        try {
        await Eng.post({
          branch: f.branch, date: f.joinDate, type: 'MEMBER_ADMISSION', narration: 'সদস্য ভর্তি ' + memberId + ' - ' + f.name, status: pending ? 'pending' : 'posted', authType: 'Member Admission', ref: { memberId },
          lines: [Eng.cashLine(share + fee + pbf, 0), { gl: REF.GL.share, cr: share, accNo: shareAcc }, { gl: REF.GL.admission, cr: fee }, { gl: REF.GL.passbook, cr: pbf }],
          txns: [share && { accNo: shareAcc, kind: 'share', type: 'share', memberId, samity: f.samity, foId: sam && sam.foId, tt: 'SHARE_RCV', amount: share, dc: 'C', narration: 'ভর্তি শেয়ার' },
            fee && { accNo: '', kind: 'fee', type: 'admission', memberId, samity: f.samity, foId: sam && sam.foId, tt: 'ADMISSION_FEE', amount: fee, dc: 'C' },
            pbf && { accNo: '', kind: 'fee', type: 'passbook', memberId, samity: f.samity, foId: sam && sam.foId, tt: 'PASSBOOK_FEE', amount: pbf, dc: 'C' }].filter(Boolean),
          accOps: share ? [{ accNo: shareAcc, samity: f.samity, inc: { balance: share, totCr: share }, snapInc: { b: share } }] : [],
          pre: async batch => {
            batch.set(db.collection('members').doc(memberId), mdoc);
            Idx.setMember(batch, f.branch, mdoc);
            // শেয়ার একাউন্ট শুধু শেয়ার দিলে (অটো শেয়ার বন্ধ)
            if (share > 0) {
              const sa = { accNo: shareAcc, kind: 'share', type: 'share', branch: f.branch, memberId, samity: f.samity, title: f.name, openDate: f.joinDate, status: 'active', balance: 0, totCr: 0, totDr: 0, createdAt: FV.serverTimestamp() };
              batch.set(db.collection('accounts').doc(shareAcc), sa);
              Idx.setAccount(batch, f.branch, sa);
              batch.set(db.collection('snap').doc(f.samity), { a: { [shareAcc]: { m: memberId, k: 'share', t: 'share', b: 0, st: 'active', od: f.joinDate } } }, { merge: true });
            }
          },
        });
        } catch (e) { await db.collection('counters').doc('member_' + f.branch).set({ at: 0 }, { merge: true }).catch(() => {}); throw e; }
        toast(pending ? `✅ সদস্য ${memberId} তৈরি হয়েছে — অনুমোদনের অপেক্ষায়` : `✅ সদস্য তৈরি হয়েছে — আইডি: ${memberId}`);
        UI.reset(el, ['branch', 'samity', 'joinDate']);
        UI.modal('✅ সদস্য ভর্তি সম্পন্ন', UI.info([['সদস্য আইডি', `<b style="font-size:18px">${memberId}</b>`], ['নাম', esc(f.name)], ['সমিতি', esc(f.samity)], ['শেয়ার', tk(share)], ['ভর্তি ফি', tk(fee)], ['পাসবই ফি', tk(pbf)]]),
          UI.btn('💰 ডিপোজিট একাউন্ট খুলুন', `this.closest('.modal').remove();App.go('depOpen',{member:'${memberId}'})`, 'btn-success') + UI.btn('🖨️ ভর্তি ফর্ম', `Member.printForm('${memberId}')`, 'btn-outline'));
      } finally { busy(false); }
    });
  },
  // নতুন সদস্য আইডি: শাখার সর্বশেষ আইডি + ১ (১ থেকে শুরু, ফাঁক থাকবে না)
  async nextId(branch) {
    const d = await db.collection('idx').doc('mem_' + branch).get();
    const ids = Object.keys((d.exists && d.data().rows) || {}).filter(id => id.startsWith(branch)).map(id => Number(id.slice(branch.length)) || 0);
    const maxIdx = ids.length ? Math.max(...ids) : 0;
    const ref = db.collection('counters').doc('member_' + branch);
    return db.runTransaction(async tx => {
      const c = await tx.get(ref); const cur = c.exists ? (c.data().v || 0) : 0;
      const recent = c.exists && c.data().at && (Date.now() - c.data().at) < 120000; // অন্য কেউ এইমাত্র আইডি নিয়েছে
      const v = Math.max(maxIdx, recent ? cur : 0) + 1;
      tx.set(ref, { v, at: Date.now() }, { merge: true });
      return v;
    });
  },
  async syncCounter(branch) {
    const d = await db.collection('idx').doc('mem_' + branch).get();
    const ids = Object.keys((d.exists && d.data().rows) || {}).filter(id => id.startsWith(branch)).map(id => Number(id.slice(branch.length)) || 0);
    await db.collection('counters').doc('member_' + branch).set({ v: ids.length ? Math.max(...ids) : 0, at: 0 }, { merge: true });
  },
  async printForm(id) {
    const m = await Data.member(id); if (!m) return;
    const n = m.nominee || {};
    printHTML('সদস্য ভর্তি ফর্ম', `<div style="display:flex;gap:14px">${m.photoUrl ? `<img src="${esc(m.photoUrl)}" style="width:110px;height:130px;object-fit:cover;border:1px solid #000">` : ''}<table>${[
      ['সদস্য আইডি', m.memberId], ['নাম', m.name], ['পিতা', m.father], ['মাতা', m.mother], ['স্বামী/স্ত্রী', m.spouse], ['মোবাইল', m.mobile], ['জাতীয় পরিচয়পত্র', m.nid], ['জন্ম তারিখ', fmtD(m.dob)],
      ['বর্তমান ঠিকানা', m.presentAddr], ['স্থায়ী ঠিকানা', m.permAddr], ['সমিতি', m.samity], ['ভর্তির তারিখ', fmtD(m.joinDate)], ['পেশা', m.profession], ['মাসিক আয়', m.income],
      ['শেয়ার', m.shareAdmit], ['ভর্তি ফি', m.admitFee], ['পাসবই ফি', m.passbookFee]].map(([a, b]) => `<tr><th style="width:30%;text-align:left">${a}</th><td>${esc(b == null ? '' : b)}</td></tr>`).join('')}</table></div>
      <h4>নমিনির তথ্য</h4><table>${[['নাম', n.name], ['পিতা', n.father], ['মাতা', n.mother], ['মোবাইল', n.phone], ['সম্পর্ক', n.relation], ['NID', n.nid], ['ঠিকানা', n.address]].map(([a, b]) => `<tr><th style="width:30%;text-align:left">${a}</th><td>${esc(b || '')}</td></tr>`).join('')}</table>
      ${m.signatureUrl ? `<div style="margin-top:20px">সদস্যের স্বাক্ষর: <img src="${esc(m.signatureUrl)}" style="height:50px"></div>` : ''}`, { branchName: m.branch });
  },
};

// ── সদস্য তালিকা ──
App.page('memberList', {
  title: 'সদস্য তালিকা', icon: '📋',
  render: () => `<div class="report-filter">${UI.grid([{ ...F.branch, l: 'শাখার নাম' }, { ...F.samity, l: 'সমিতির নাম' }, { k: 'name', l: 'সদস্যের নাম' }, { k: 'mobile', l: 'সদস্যের ফোন' }, { k: 'id', l: 'সদস্য আইডি' }, { k: 'nid', l: 'সদস্যের এনআইডি' }, { k: 'status', l: 'সদস্যের অবস্থা', t: 'select', opts: [['', 'All'], ['active', 'Active'], ['inactive', 'Inactive'], ['closed', 'Closed'], ['pending', 'Pending']] }], 4)}<details class="adv-f"><summary>অ্যাডভান্স ফিল্টার</summary>${UI.grid([{ k: 'employee', l: 'ফিল্ড অফিসার', t: 'select' }, { k: 'nextVisit', l: 'পরবর্তী ভিজিটের তারিখ', t: 'date' }], 4)}</details>
    <div class="filter-actions">${UI.btn('সদস্য খুঁজুন', 'MemberList.search(this)')}${UI.btn('প্রিন্ট', 'MemberList.print()', 'btn-outline')}${UI.btn('Excel', 'MemberList.excel()', 'btn-outline')}</div></div><div class="card ml"></div>`,
  init: async el => { await Pick.branch(el, 'branch'); await Pick.samity(el, 'samity', 'branch'); await Pick.employee(el, 'employee', 'branch', { blank: '— সব —' }).catch(() => {}); MemberList.search(); },
});
// সদস্য ভিজিট (eKisti: Add Visiting info / Visiting History / Check In / Update Location)
const MemberVisit = {
  async add(id) {
    const m = await Data.member(id); if (!m) return;
    const md = UI.modal('➕ Add Visiting Info — ' + esc(m.name) + ' (' + id + ')', UI.grid([{ k: 'date', l: 'Visiting Date', t: 'date', req: 1 }, { k: 'nextDate', l: 'Next Visiting Date', t: 'date' }, { k: 'note', l: 'Visiting Note / মন্তব্য', t: 'textarea', span: 2 }], 2), UI.btn('Save', 'void 0', 'btn-success', 'id="mvOk"'));
    UI.el(md, 'date').value = await businessDate();
    $('#mvOk', md).onclick = () => guard($('#mvOk', md), async () => { UI.validate(md); const f = UI.get(md);
      await db.collection('memberVisits').add({ memberId: id, branch: m.branch || App.branch, samity: m.samity || '', type: 'visit', date: f.date, nextDate: f.nextDate || '', note: f.note || '', by: App.user.userId, at: FV.serverTimestamp() });
      md.remove(); toast('✅ ভিজিট তথ্য সংরক্ষণ হয়েছে'); });
  },
  async list(id) {
    const vs = (await db.collection('memberVisits').where('memberId', '==', id).get()).docs.map(d => d.data()).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    UI.modal('🗂️ Visiting History — ' + id, UI.table([{ h: '#', f: r => vs.indexOf(r) + 1 }, { h: 'ধরন', f: r => r.type === 'checkin' ? 'Check In' : r.type === 'location' ? 'Location Update' : 'Visit' }, { h: 'তারিখ', f: r => fmtD(r.date) }, { h: 'পরবর্তী ভিজিট', f: r => fmtD(r.nextDate) }, { h: 'মন্তব্য', f: r => esc(r.note || '') }, { h: 'লোকেশন', f: r => r.lat ? `<a target="_blank" href="https://maps.google.com/?q=${r.lat},${r.lng}">ম্যাপ</a>` : '' }, { h: 'ইউজার', f: r => esc(r.by || '') }], vs, { empty: 'কোনো ভিজিট নেই' }));
  },
  pos() { return new Promise((ok, no) => { if (!navigator.geolocation) return no(new Error('এই ডিভাইসে লোকেশন নেই')); navigator.geolocation.getCurrentPosition(p => ok(p.coords), e => no(new Error('লোকেশন অনুমতি দিন')), { enableHighAccuracy: true, timeout: 15000 }); }); },
  checkin(id, btn) { return guard(btn, async () => { const c = await MemberVisit.pos(); const m = await Data.member(id) || {}; await db.collection('memberVisits').add({ memberId: id, branch: m.branch || App.branch, samity: m.samity || '', type: 'checkin', date: await businessDate(), lat: c.latitude, lng: c.longitude, acc: c.accuracy, by: App.user.userId, at: FV.serverTimestamp() }); toast('✅ Check In হয়েছে'); }); },
  loc(id, btn) { return guard(btn, async () => { const c = await MemberVisit.pos(); if (!confirm(`এই সদস্যের লোকেশন আপডেট করবেন?\n${c.latitude.toFixed(6)}, ${c.longitude.toFixed(6)}`)) return; await db.collection('members').doc(id).update({ lat: c.latitude, lng: c.longitude, locAt: FV.serverTimestamp() }); const m = await Data.member(id) || {}; await db.collection('memberVisits').add({ memberId: id, branch: m.branch || App.branch, type: 'location', date: await businessDate(), lat: c.latitude, lng: c.longitude, by: App.user.userId, at: FV.serverTimestamp() }); toast('✅ লোকেশন আপডেট হয়েছে'); }); },
};
const MemberList = {
  cols(full) {
    const c = [
      { h: 'ছবি', f: r => r.photoUrl ? `<img src="${esc(r.photoUrl)}" style="width:32px;height:32px;border-radius:50%;object-fit:cover">` : '' },
      { h: 'সদস্য আইডি', f: r => `<b>${r.id}</b>` }, { h: 'সদস্যের নাম', f: r => esc(r.name) }, { h: 'সমিতির নাম', f: r => esc(r.samity) }, { h: 'পিতার নাম', f: r => esc(r.father || '') },
    ];
    if (full) c.push({ h: 'মাতার নাম', f: r => esc(r.mother || '') }, { h: 'রক্তের গ্রুপ', f: r => r.blood || '' }, { h: 'লিঙ্গ', f: r => r.sex || '' }, { h: 'ধর্ম', f: r => r.religion || '' }, { h: 'বৈবাহিক অবস্থা', f: r => r.marital || '' });
    c.push({ h: 'জাতীয় পরিচয়পত্র', f: r => esc(r.nid || '') });
    if (full) c.push({ h: 'বর্তমান ঠিকানা', f: r => esc(r.presentAddr || '') }, { h: 'স্থায়ী ঠিকানা', f: r => esc(r.permAddr || '') });
    c.push({ h: 'মোবাইল', f: r => esc(r.mobile || '') });
    if (full) c.push({ h: 'ইমেইল ঠিকানা', f: r => esc(r.email || '') }, { h: 'খোলার তারিখ', f: r => fmtD(r.joinDate) }, { h: 'জন্ম তারিখ', f: r => fmtD(r.dob) }, { h: 'ইউজার নাম', f: r => esc(r.createdBy || '') });
    c.push({ h: 'অবস্থা', f: r => r.status === 'closed' ? '<span class="tag red">Closed</span>' : r.status === 'pending' ? '<span class="tag orange">Pending</span>' : '<span class="tag green">Active</span>' });
    return c;
  },
  search(btn) {
    const el = $('#page-memberList');
    return guard(btn, async () => {
      const f = UI.get($('.report-filter', el));
      let rows, full = false;
      const fid = String(f.id || '').trim();
      if (fid) { // আইডি দিয়ে খুঁজলে সমিতি/শাখা যাই থাকুক সরাসরি খুঁজবে; পুরো বা আংশিক (শেষের অংশ) আইডি দুটোই চলবে
        const m = await Data.memberFresh(fid).catch(() => null) || await Data.member(fid).catch(() => null);
        rows = m ? [{ ...m, id: m.id || m.memberId || fid }] : (await Data.members(f.branch)).filter(r => String(r.id || r.memberId || '').includes(fid)); full = true; }
      else if (f.samity) { rows = (await db.collection('members').where('samity', '==', f.samity).get()).docs.map(d => ({ id: d.id, ...d.data() })); full = true; }
      else rows = await Data.members(f.branch);
      full = true; // eKisti: সব কলাম সবসময়
      if (f.employee) { const sm = {}; (await Data.samities(f.branch).catch(() => [])).forEach(x => sm[x.code || x.id] = x); rows = rows.filter(r => (sm[r.samity] || {}).foId === f.employee); }
      if (f.nextVisit) { const vs = (await db.collection('memberVisits').where('nextDate', '==', f.nextVisit).get()).docs.map(d => d.data().memberId); rows = rows.filter(r => vs.includes(String(r.id || r.memberId))); }
      rows = rows.map(r => ({ ...r, id: String(r.id || r.memberId || '') })); { const al = allowedBranches(); if (al) rows = rows.filter(r => !r.branch || al.includes(String(r.branch))); }
      rows = rows.filter(r => (!f.name || (r.name || '').toLowerCase().includes(f.name.toLowerCase())) && (!f.mobile || (r.mobile || '').includes(f.mobile)) && (!fid || r.id.includes(fid)) && (!f.nid || (r.nid || '').includes(f.nid)) && (!f.status || (r.status || 'active') === f.status))
        .sort((a, b) => a.id.localeCompare(b.id));
      el._rows = rows; el._full = full;
      // eKisti এর মতো Action বাটন
      const cols = [...MemberList.cols(full), { h: 'Action', f: r => `<span class="list-actions ml-act">${UI.btn('📈 360 Details', `MemberList.view('${r.id}')`, 'btn-outline btn-sm')}${UI.btn('Edit', `App.go('memberAdd',{edit:'${r.id}'})`, 'btn-info btn-sm')}${UI.btn('Edit Document', `App.go('memberAdd',{edit:'${r.id}',doc:1})`, 'btn-secondary btn-sm')}${UI.btn('Admission Form', `Member.printForm('${r.id}')`, 'btn-dark btn-sm')}${UI.btn('Add Visiting info', `MemberVisit.add('${r.id}')`, 'btn-warning btn-sm')}${UI.btn('Visiting History', `MemberVisit.list('${r.id}')`, 'btn-dark btn-sm')}${UI.btn('📍 Check In', `MemberVisit.checkin('${r.id}',this)`, 'btn-success btn-sm')}${UI.btn('📍 Update Location', `MemberVisit.loc('${r.id}',this)`, 'btn-success btn-sm')}</span>` }];
      $('.ml', el).innerHTML = `<div class="mini">মোট সদস্য: ${rows.length}${full ? '' : ' — বিস্তারিত কলামের জন্য সমিতি বাছাই করুন'}</div>` + UI.table(cols, rows.slice(0, 2000));
    });
  },
  print() { const el = $('#page-memberList'); printHTML('সদস্য তালিকা', UI.table(MemberList.cols(el._full).slice(1), el._rows || []), { landscape: true, noSig: true }); },
  excel() { const el = $('#page-memberList'); downloadExcel('member-list', UI.table(MemberList.cols(el._full).slice(1), el._rows || [])); },
  async view(id) {
    const m = await Data.member(id); if (!m) return;
    const accs = (await db.collection('accounts').where('memberId', '==', id).get()).docs.map(d => d.data());
    UI.modal('👤 ' + esc(m.name) + ' (' + id + ')', `<div style="display:flex;gap:12px;flex-wrap:wrap">${m.photoUrl ? `<img src="${esc(m.photoUrl)}" style="width:100px;height:120px;object-fit:cover;border-radius:8px">` : ''}${m.signatureUrl ? `<img src="${esc(m.signatureUrl)}" style="height:60px">` : ''}</div>`
      + UI.info([['মোবাইল', esc(m.mobile)], ['পিতা', esc(m.father || '')], ['সমিতি', esc(m.samity)], ['ভর্তির তারিখ', fmtD(m.joinDate)], ['NID', esc(m.nid || '')], ['ঠিকানা', esc(m.presentAddr || '')]])
      + '<h4 style="margin:12px 0 6px">একাউন্টসমূহ</h4>' + UI.table([{ h: 'একাউন্ট', f: a => a.accNo }, { h: 'ধরন', f: a => typeFull(a.kind, a.type) }, { h: 'খোলার তারিখ', f: a => fmtD(a.openDate) }, { h: 'ব্যালেন্স/বকেয়া', f: a => amt(a.balance), r: 1 }, { h: 'অবস্থা', f: a => a.status }], accs),
      UI.btn('📒 পাসবুক', `this.closest('.modal').remove();App.go('rptPassbook',{member:'${id}'})`, 'btn-outline') + UI.btn('📄 স্টেটমেন্ট', `this.closest('.modal').remove();App.go('rptMemberStatement',{member:'${id}'})`, 'btn-outline'));
  },
};

// ── সদস্য ক্লোজিং ──
App.page('memberClosing', {
  title: 'সদস্য ক্লোজিং', icon: '🚪',
  render: () => UI.card('', UI.grid([{ ...F.branch, l: 'শাখার নাম' }, { k: 'member', l: 'সদস্য আইডি', t: 'member', req: 1 }, { k: 'date', l: 'ক্লোজিং তারিখ', t: 'date', req: 1 }, { k: 'reason', l: 'ক্লোজিং মন্তব্য', req: 1 }], 4) + '<div class="maccs"></div>'
    + `<div class="actions">${UI.btn('Search Closing', 'EK.show(this)', 'btn-info')} ${UI.btn('Delete Member', 'MemberClose.del(this)', 'btn-outline')} ${UI.btn('Submit Closing', 'MemberClose.save(this)', 'btn-danger')}</div>`)
    + '<div class="ek-rl" style="display:none">' + UI.card('', '<div class="cl"></div>') + '</div>',
  init: async el => {
    await Pick.branch(el, 'branch'); await Pick.member(el, 'member', 'branch');
    UI.el(el, 'date').value = await businessDate();
    UI.el(el, 'member').addEventListener('picked', async e => {
      if (!e.detail) return $('.maccs', el).innerHTML = '';
      const accs = (await db.collection('accounts').where('memberId', '==', e.detail.id).get()).docs.map(d => d.data()).filter(a => a.status !== 'closed');
      $('.maccs', el).innerHTML = UI.table([{ h: 'একাউন্ট', f: a => a.accNo }, { h: 'ধরন', f: a => typeFull(a.kind, a.type) }, { h: 'ব্যালেন্স/বকেয়া', f: a => amt(a.balance), r: 1 }], accs, { empty: 'কোনো খোলা একাউন্ট নেই' });
    });
    MemberClose.list();
  },
});
const MemberClose = {
  save(btn) {
    const el = $('#page-memberClosing');
    return guard(btn, async () => {
      UI.validate(el); const f = UI.get(el);
      const accs = (await db.collection('accounts').where('memberId', '==', f.member).get()).docs.map(d => d.data()).filter(a => a.status !== 'closed');
      const open = accs.filter(a => r2(a.balance) !== 0);
      if (open.length) fail('এই সদস্যের ' + open.length + ' টি একাউন্টে ব্যালেন্স/বকেয়া আছে — আগে সেগুলো ক্লোজ করুন: ' + open.map(a => a.accNo).join(', '));
      const m = await Data.member(f.member);
      const b = db.batch();
      b.update(db.collection('members').doc(f.member), { status: 'closed', closeDate: f.date, closeReason: f.reason, closedBy: App.user.userId });
      accs.forEach(a => { b.update(db.collection('accounts').doc(a.accNo), { status: 'closed', closeDate: f.date }); Idx.setAccount(b, a.branch, { ...a, status: 'closed' }); if (a.samity) b.set(db.collection('snap').doc(a.samity), { a: { [a.accNo]: { st: 'closed' } } }, { merge: true }); });
      Idx.setMember(b, m.branch, { ...m, memberId: m.id, status: 'closed' });
      b.set(db.collection('memberClosings').doc(), { branch: m.branch, memberId: f.member, date: f.date, reason: f.reason, kind: 'Closing', by: App.user.userId, on: FV.serverTimestamp() });
      await b.commit(); toast('✅ সদস্য ক্লোজ হয়েছে'); UI.reset(el, ['branch', 'date']); $('.maccs', el).innerHTML = ''; MemberClose.list();
    });
  },
  del(btn) {
    const el = $('#page-memberClosing');
    return guard(btn, async () => {
      const f = UI.get(el); if (!f.member) fail('সদস্য বাছাই করুন'); if (!isBM()) fail('অনুমতি নেই');
      const m = await Data.member(f.member);
      const own = await DelHelp.ownVouchers('memberId', f.member, t => t.memberId === f.member);
      if (own.bad.length) fail('এই ভাউচারগুলোতে অন্য সদস্যের লেনদেনও আছে — আগে সেগুলো বাতিল করুন: ' + own.bad.join(', '));
      if (own.vnos.length && !isAdmin()) fail('এই সদস্যের লেনদেন আছে — শুধু Super Admin লেনদেন সহ মুছতে পারবেন, অথবা ক্লোজ করুন');
      if (!confirm('সদস্য ' + f.member + ' সম্পূর্ণ মুছে ফেলবেন?' + (own.vnos.length ? `\n${own.cnt} টি লেনদেন (${own.vnos.length} ভাউচার) বাতিল হবে।` : ''))) return;
      for (const vno of own.vnos) await Eng.cancel(vno, 'Member delete: ' + (f.reason || ''));
      // ভর্তির ভাউচার (লেনদেন ছাড়া — ফি/শেয়ার না দিলে) — সেটাও বাতিল, নইলে তালিকায় থেকে যায়
      try { const av = await db.collection('vouchers').where('ref.memberId', '==', f.member).get(); for (const d of av.docs) { const v = d.data(); if (v.status !== 'cancelled' && !own.vnos.includes(v.vno)) await Eng.cancel(v.vno, 'Member delete: ' + (f.reason || '')); } } catch (e) { console.warn(e); }
      const accs = (await db.collection('accounts').where('memberId', '==', f.member).get()).docs;
      const b = db.batch();
      accs.forEach(d => { b.delete(d.ref); Idx.delAccount(b, m.branch, d.id); if (d.data().samity) b.update(db.collection('snap').doc(d.data().samity), { ['a.' + d.id]: FV.delete() }); });
      b.delete(db.collection('members').doc(f.member)); Idx.delMember(b, m.branch, f.member);
      b.set(db.collection('memberClosings').doc(), { branch: m.branch, memberId: f.member, date: f.date, reason: f.reason || 'Deleted', kind: 'Delete', by: App.user.userId, on: FV.serverTimestamp() });
      await DelHelp.log(b, { kind: 'member', branch: m.branch, memberId: f.member, title: m.name || '', accType: accs.length + ' টি একাউন্ট', balance: 0, vouchers: own.vnos, reason: f.reason || '' });
      await b.commit();
      await Member.syncCounter(m.branch);
      Cache.drop(); toast('🗑️ সদস্য মুছে ফেলা হয়েছে'); MemberClose.list();
    });
  },
  async list() {
    const el = $('#page-memberClosing');
    const s = await db.collection('memberClosings').where('branch', '==', UI.el(el, 'branch').value).get();
    const rows = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    $('.cl', el).innerHTML = UI.table([{ h: 'Member ID', f: r => r.memberId }, { h: 'Closing Date', f: r => fmtD(r.date) }, { h: 'Closing Reason', f: r => esc(r.reason || '') }, { h: 'Delete/Closing', f: r => r.kind }, { h: 'Closed By', f: r => r.by }, { h: 'Closed On', f: r => tsStr(r.on) }, { h: 'Cancel By', f: r => r.cancelBy || '' },
      { h: 'Action', f: r => r.kind === 'Closing' && !r.cancelBy ? UI.btn('↩️ বাতিল', `MemberClose.undo('${r.id}','${r.memberId}')`, 'btn-outline btn-sm') : '' }], rows);
  },
  async undo(id, memberId) {
    if (!confirm('ক্লোজিং বাতিল করে সদস্য আবার সক্রিয় করবেন?')) return;
    const m = await Data.member(memberId); const b = db.batch();
    b.update(db.collection('members').doc(memberId), { status: 'active' }); Idx.setMember(b, m.branch, { ...m, memberId, status: 'active' });
    b.update(db.collection('memberClosings').doc(id), { cancelBy: App.user.userId, cancelOn: FV.serverTimestamp() });
    await b.commit(); toast('✅ সদস্য আবার সক্রিয়'); MemberClose.list();
  },
};

// ── সদস্য সমিতি স্থানান্তর ──
App.page('memberTransfer', {
  title: 'সদস্য সমিতি স্থানান্তর', icon: '🔀',
  render: () => UI.card('', UI.grid([F.branch, { k: 'member', l: 'Member Name', t: 'member', req: 1 }, { k: 'cur', l: 'বর্তমান সমিতি', ro: 1, hide: 1 }, { k: 'samity', l: 'Transfer Samity', t: 'select', req: 1 }], 4) + `<div class="actions">${UI.btn('Submit', 'MemberTransfer.run(this)', 'btn-success')}</div>`),
  init: async el => {
    await Pick.branch(el, 'branch'); await Pick.member(el, 'member', 'branch'); await Pick.samity(el, 'samity', 'branch', { all: false });
    UI.el(el, 'member').addEventListener('picked', e => { UI.el(el, 'cur').value = e.detail ? e.detail.samity : ''; });
  },
});
const MemberTransfer = {
  run(btn) {
    const el = $('#page-memberTransfer');
    return guard(btn, async () => {
      UI.validate(el); const f = UI.get(el);
      const m = await Data.member(f.member); if (m.samity === f.samity) fail('একই সমিতি');
      const accs = (await db.collection('accounts').where('memberId', '==', f.member).get()).docs.map(d => d.data());
      const oldSnap = (await db.collection('snap').doc(m.samity).get()).data() || { a: {} };
      const b = db.batch();
      b.update(db.collection('members').doc(f.member), { samity: f.samity });
      Idx.setMember(b, m.branch, { ...m, memberId: m.id, samity: f.samity });
      accs.forEach(a => {
        b.update(db.collection('accounts').doc(a.accNo), { samity: f.samity }); Idx.setAccount(b, a.branch, { ...a, samity: f.samity });
        const s = (oldSnap.a || {})[a.accNo];
        if (s) { b.update(db.collection('snap').doc(m.samity), { ['a.' + a.accNo]: FV.delete() }); b.set(db.collection('snap').doc(f.samity), { a: { [a.accNo]: s } }, { merge: true }); }
      });
      b.set(db.collection('memberTransfers').doc(), { branch: m.branch, memberId: m.id, from: m.samity, to: f.samity, date: await businessDate(m.branch), by: App.user.userId, on: FV.serverTimestamp() });
      await b.commit(); toast('✅ সদস্য ' + m.id + ' সমিতি ' + f.samity + ' তে স্থানান্তর হয়েছে'); UI.reset(el, ['branch']);
    });
  },
};
