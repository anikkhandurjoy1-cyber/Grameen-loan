// ═══════════ গ্রাহক পোর্টাল — সদস্য আইডি + মোবাইলের শেষ ৪ সংখ্যা দিয়ে নিজের হিসাব দেখা ═══════════
// নিরাপত্তা: প্রতিটি সদস্যের আলাদা Firebase লগইন (m<ID>.<hash>@member…); Firestore Rules শুধু নিজের সদস্য/একাউন্ট/লেনদেন পড়তে দেয়,
// আর PIN সবসময় সদস্যের বর্তমান মোবাইলের শেষ ৪ সংখ্যার সাথে মিলিয়ে দেখে (মোবাইল বদলালে পুরনো PIN আর কাজ করে না)।
const MEMBER_DOMAIN = '@member.gaa-somity.app';
const PN = { 'General Loan': 'সাধারণ ঋণ', 'Staff Loan': 'কর্মী ঋণ', 'General Savings': 'সাধারণ সঞ্চয়', 'Security Savings': 'নিরাপত্তা সঞ্চয়' };
const pName = (k, t) => { const n = ((k === 'loan' ? REF.LOAN : REF.DEP)[t] || {}).name || typeName(k, t); return PN[n] || n; };
const Portal = {
  isMember: u => !!(u && u.email && u.email.endsWith(MEMBER_DOMAIN)),
  async hash(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 12); },
  tab(which) {
    $$('.lg-tab').forEach(b => b.classList.toggle('on', b.dataset.t === which));
    $('#lgStaff').style.display = which === 'staff' ? '' : 'none'; $('#lgMember').style.display = which === 'member' ? '' : 'none';
    $('#loginError').style.display = 'none'; try { localStorage.setItem('gaaLoginTab', which); } catch (e) {}
  },
  async login() {
    const err = $('#loginError'); err.style.display = 'none';
    const mid = String($('#mpId').value || '').replace(/[^0-9]/g, ''), pin = String($('#mpPin').value || '').replace(/[^0-9]/g, '');
    const show = m => { err.textContent = m; err.style.display = 'block'; };
    if (!mid) return show('সদস্য আইডি দিন');
    if (pin.length !== 4) return show('মোবাইল নম্বরের শেষ ৪ সংখ্যা দিন');
    const btn = $('#mpBtn'); btn.disabled = true; btn.textContent = 'লগইন হচ্ছে...';
    const email = 'm' + mid + '.' + await Portal.hash(mid + ':' + pin + ':gaa') + MEMBER_DOMAIN, pass = 'Gaa@' + pin + '#' + mid;
    try {
      try { await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
      let cred;
      try { cred = await auth.signInWithEmailAndPassword(email, pass); }
      catch (e) {
        if (!/user-not-found|invalid-credential|invalid-login|INVALID_LOGIN/i.test((e.code || '') + ' ' + (e.message || ''))) throw e;
        Portal._creating = true; // প্রথমবার — একাউন্ট তৈরি, তারপর Rules দিয়ে PIN যাচাই
        cred = await auth.createUserWithEmailAndPassword(email, pass);
        try { await db.collection('memberAuth').doc(cred.user.uid).set({ memberId: mid, pin, at: firebase.firestore.FieldValue.serverTimestamp() }); }
        catch (x) { try { await cred.user.delete(); } catch (y) { await auth.signOut(); } Portal._creating = false; return show('সদস্য আইডি বা PIN মিলেনি। অফিসে দেওয়া মোবাইল নম্বরের শেষ ৪ সংখ্যা দিন — মোবাইল না থাকলে অফিস থেকে PIN নিন।'); }
        Portal._creating = false; Portal.boot(cred.user);
      }
    } catch (e) {
      Portal._creating = false;
      const c = (e.code || '') + ' ' + (e.message || '');
      show(/too-many-requests/i.test(c) ? 'অনেকবার চেষ্টা হয়েছে — কিছুক্ষণ পর আবার চেষ্টা করুন' : /network/i.test(c) ? 'ইন্টারনেট সংযোগ নেই' : 'লগইন হয়নি: ' + (e.code || e.message));
    } finally { btn.disabled = false; btn.textContent = 'আমার হিসাব দেখুন →'; }
  },
  async boot(u) {
    if (Portal._creating) return; // memberAuth লেখা শেষ হলে login() নিজেই boot করবে
    try { localStorage.setItem('gaaMember', '1'); } catch (e) {}
    $('#loginScreen').style.display = 'none'; $('#app').style.display = 'none';
    let w = $('#memberPortal'); if (!w) { w = document.createElement('div'); w.id = 'memberPortal'; document.body.appendChild(w); }
    w.style.display = 'block'; w.innerHTML = '<div class="mp-load">⏳ আপনার হিসাব আনা হচ্ছে...</div>';
    try {
      const ma = await db.collection('memberAuth').doc(u.uid).get(); if (!ma.exists) throw new Error('noauth');
      const mid = ma.data().memberId;
      // Firebase রিড কম: সদস্য + একাউন্ট (৩-৬টা রিড); ১৫ মিনিটের মধ্যে আবার খুললে ফোনে জমা থেকে; লেনদেন শুধু চাইলে
      let c = null; try { c = JSON.parse(localStorage.getItem('gaaMP') || 'null'); } catch (e) {}
      if (!c || c.uid !== u.uid || Date.now() - c.t > 15 * 60000) {
        const [md, accs] = await Promise.all([db.collection('members').doc(mid).get(), db.collection('accounts').where('memberId', '==', mid).get()]);
        const m = md.data() || {};
        c = { uid: u.uid, t: Date.now(), m: { id: mid, name: m.name, father: m.father, photoUrl: m.photoUrl }, accs: accs.docs.map(d => ({ id: d.id, ...d.data(), createdAt: null })) };
        try { localStorage.setItem('gaaMP', JSON.stringify(c)); } catch (e) {}
      }
      Portal._mid = mid; Portal.render(w, c.m, c.accs, null);
    } catch (e) {
      w.innerHTML = `<div class="mp-load">⚠️ হিসাব দেখা যাচ্ছে না। মোবাইল নম্বর বদলে থাকলে অফিসে যোগাযোগ করুন।<br><br><button class="mp-out" onclick="Portal.logout()">আবার লগইন করুন</button></div>`;
    }
  },
  render(w, m, accs, txs) {
    const tday = today();
    const tk = v => '৳ ' + amt(v);
    const live = accs.filter(a => a.status !== 'closed');
    const dep = live.filter(a => a.kind === 'dep'), loans = live.filter(a => a.kind === 'loan');
    const card = (cls, icon, title, rows, foot) => `<div class="mp-card ${cls}"><div class="mp-ch"><span class="mp-ic">${icon}</span><div><b>${esc(title)}</b></div></div>${rows.map(([l, v, c]) => `<div class="mp-row"><span>${l}</span><b class="${c || ''}">${v}</b></div>`).join('')}${foot || ''}</div>`;
    let loanHtml = '';
    loans.forEach(l => {
      const st = Loan.status(l, tday);
      let cum = 0, next = null; const base = num(l.base);
      for (const s of st.sch) { cum += s.amount; if (cum > st.paid - base + 0.01 && s.date >= tday) { next = s; break; } }
      if (!next) next = st.sch.find(s => s.date >= tday) || null;
      loanHtml += card('mp-loan', '🤝', 'ঋণ — ' + pName('loan', l.type) + ' (' + l.accNo + ')', [
        ['ঋণের পরিমাণ (আসল)', tk(l.principal)],
        ['মোট পরিশোধযোগ্য (আসল + মুনাফা)', tk(l.totalRepay)],
        ['আপনি দিয়েছেন', tk(st.paid), 'mp-g'],
        ['বাকি আছে', tk(st.outstanding), 'mp-r'],
        ['কিস্তির পরিমাণ', tk(l.instAmount) + ' (' + (REF.FREQ[l.freq] || l.freq || '') + ')'],
        ['কিস্তি পরিশোধ', st.paidCnt + ' / ' + st.sch.length + ' টি'],
        st.overdue > 0 ? ['বকেয়া কিস্তি (জমা দিন)', tk(st.overdue), 'mp-r'] : ['বকেয়া', 'নেই ✅', 'mp-g'],
        ['ঋণ শেষের তারিখ', l.expDate ? fmtD(l.expDate) : '-'],
      ], next && st.outstanding > 0 ? `<div class="mp-next">📅 পরের কিস্তি: <b>${fmtD(next.date)}</b> — <b>${tk(Math.min(next.amount + st.overdue, st.outstanding))}</b>${st.overdue > 0 ? ' <span>(বকেয়াসহ)</span>' : ''}</div>` : (st.outstanding <= 0 ? '<div class="mp-next mp-done">🎉 ঋণ সম্পূর্ণ পরিশোধিত</div>' : ''));
    });
    const depHtml = dep.map(a => card(a.type && REF.DEP[a.type] && REF.DEP[a.type].dtype === 'RD' ? 'mp-dps' : 'mp-sav', REF.DEP[a.type] && REF.DEP[a.type].dtype === 'RD' ? '🪙' : '💰', pName('dep', a.type) + ' (' + a.accNo + ')', [
      ['মোট জমা (ব্যালেন্স)', tk(Math.abs(num(a.balance))), 'mp-g'],
      num(a.instAmount) ? ['কিস্তির পরিমাণ', tk(a.instAmount)] : null,
      a.maturityDate ? ['মেয়াদ শেষ', fmtD(a.maturityDate)] : null,
      num(a.profitPaid) ? ['পাওয়া মুনাফা', tk(a.profitPaid)] : null,
    ].filter(Boolean))).join('');
    const accName = {}; accs.forEach(a => { accName[a.accNo] = pName(a.kind, a.type); });
    const TT = { LOAN_DISB: 'ঋণ বিতরণ', EMI_RCV: 'কিস্তি জমা', DEP_RCV: 'সঞ্চয় জমা', DEP_PAY: 'সঞ্চয় উত্তোলন', SHARE_RCV: 'শেয়ার জমা' };
    const recent = (txs || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || num(b.ts || 0) - num(a.ts || 0)).slice(0, 25);
    const totalDep = sum(dep, a => Math.abs(num(a.balance))), totalDue = sum(loans, l => Loan.status(l, tday).outstanding);
    w.innerHTML = `
      <div class="mp-head"><img src="logo.png" alt=""><div><div class="mp-org">গ্রামীন আশার আলো কৃষি সমবায় সমিতি লিঃ</div><div class="mp-sub">গ্রাহক পোর্টাল</div></div><button class="mp-out" onclick="try{localStorage.removeItem('gaaMP')}catch(e){};Portal.boot(auth.currentUser)" title="নতুন করে আনুন">🔄</button><button class="mp-out" onclick="Portal.logout()">লগআউট</button></div>
      <div class="mp-wrap">
        <div class="mp-me">${m.photoUrl ? `<img src="${esc(m.photoUrl)}" alt="">` : '<span class="mp-av">👤</span>'}<div><div class="mp-name">${esc(m.name || '')}</div><div class="mp-meta">সদস্য আইডি: <b>${esc(m.id)}</b>${m.father ? ' · পিতা/স্বামী: ' + esc(m.father) : ''}</div><div class="mp-meta">আজ: ${fmtD(tday)}</div></div></div>
        <div class="mp-sum"><div class="mp-s1"><span>মোট সঞ্চয়</span><b>${tk(totalDep)}</b></div><div class="mp-s2"><span>মোট ঋণ বাকি</span><b>${tk(totalDue)}</b></div></div>
        ${loanHtml}${depHtml}
        ${!loanHtml && !depHtml ? '<div class="mp-card">কোনো চালু হিসাব নেই।</div>' : ''}
        <div class="mp-card mp-tx"><div class="mp-ch"><span class="mp-ic">🧾</span><b>সাম্প্রতিক লেনদেন</b></div>
          ${txs == null ? `<button class="mp-more" onclick="Portal.loadTx(this)">🧾 লেনদেনের তালিকা দেখুন</button>` : recent.length ? recent.map(t => `<div class="mp-trow"><div><div>${TT[t.tt] || (t.dc === 'C' ? 'জমা' : 'উত্তোলন/বিতরণ')} <span class="mp-mini">${esc(accName[t.accNo] || t.accNo || '')}</span></div><div class="mp-mini">${fmtD(t.date)}</div></div><b class="${t.dc === 'C' || t.tt === 'EMI_RCV' ? 'mp-g' : 'mp-r'}">${tk(t.amount)}</b></div>`).join('') : '<div class="mp-mini">কোনো লেনদেন নেই</div>'}
        </div>
        <div class="mp-foot">তথ্যে কোনো ভুল মনে হলে আপনার মাঠকর্মী বা শাখা অফিসে যোগাযোগ করুন।</div>
      </div>`;
  },
  async loadTx(btn) {
    btn.disabled = true; btn.textContent = '⏳ আনা হচ্ছে...';
    try {
      const txs = (await db.collection('txns').where('memberId', '==', Portal._mid).get()).docs.map(d => d.data()).filter(t => !t.cancelled);
      const c = JSON.parse(localStorage.getItem('gaaMP') || 'null'); const w = $('#memberPortal'); const y = w.scrollTop;
      Portal.render(w, c.m, c.accs, txs); w.scrollTop = y;
    } catch (e) { btn.disabled = false; btn.textContent = '🧾 আবার চেষ্টা করুন'; }
  },
  async logout() { try { localStorage.removeItem('gaaMP'); } catch (e) {} try { localStorage.removeItem('gaaMember'); } catch (e) {} try { await auth.signOut(); } catch (e) {} const w = $('#memberPortal'); if (w) w.style.display = 'none'; $('#loginScreen').style.display = 'flex'; Portal.tab('member'); },
};
