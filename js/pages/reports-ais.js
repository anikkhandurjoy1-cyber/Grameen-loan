// ═══════════════════════════════════════════════════════════════
// এ.আই.এস রিপোর্ট
// ═══════════════════════════════════════════════════════════════
const KIND_OPTS = [['', '— সব —'], ['dep', 'Deposit (সব)'], ...DEP_TYPES.map(([c, t]) => ['dep:' + c, t]), ['loan', 'Loan (সব)'], ...LOAN_TYPES.map(([c, t]) => ['loan:' + c, t]), ['share', 'Share'], ['other', 'Others']];
const kindMatch = (f, s) => { if (!f.kind) return true; const [k, t] = f.kind.split(':'); return s.k === k && (!t || s.t === t); };
async function foMap(branch) { const m = {}; (await Data.samities(branch)).forEach(s => m[s.code] = s.foId || ''); return m; }
const ZERO_OPTS = [['all', 'With Zero (All)'], ['nz', 'Without Zero'], ['pos', 'Positive Only'], ['neg', 'Negative Only']];
const zeroOk = (z, v) => z === 'nz' ? r2(v) !== 0 : z === 'pos' ? v > 0 : z === 'neg' ? v < 0 : true;

// ── এ্যাকাউন্টস ব্যালেন্স ──
// এ্যাকাউন্ট ব্যালেন্সে সদস্য আইডিতে ট্যাপ → সেই একাউন্টের স্টেটমেন্ট (eKisti ACCOUNT_STATEMENT)
const AccSub = {
  link: (m, acc, upto) => `<a class="cb-l" href="javascript:void(0)" onclick="var P=(window.opener&&window.opener.AccSub)?window.opener:(window.parent.AccSub?window.parent:window);var w=window.innerWidth<800||P!==window.opener?null:window.open('','_blank');P.AccSub.show(w,'${acc}','${upto || today()}')">${esc(m)}</a>`,
  async show(w, acc, upto) {
    const a = await Data.account(acc) || {}; const m = await Data.member(a.memberId) || {};
    const html = await accStatementHTML(acc, '2000-01-01', upto);
    printHTML('Account Statement', html, { win: w || undefined, info: [['Member', esc((a.memberId || '') + ' - ' + (m.name || ''))], ['Account Number', esc(acc)], ['Account Type', esc(typeFull(a.kind, a.type))], ['Reporting Date', fmtD(upto)]] });
  },
};
window.AccSub = AccSub;
ReportPage({
  id: 'rptAccBalance', infoMap: { 'Reporting Date': 'রিপোর্টিং তারিখ', 'Branch Name': 'শাখার নাম', 'Branch Address': 'শাখা ঠিকানা', 'Account Type': 'অ্যাকাউন্টের ধরন' }, title: 'এ্যাকাউন্টস ব্যালেন্স', landscape: true,
  filters: [F.branch, F.samity, F.employee, { k: 'kind', l: 'Account Type', t: 'select', opts: KIND_OPTS }, F.member, { k: 'account', l: 'Select Account', t: 'select', opts: [['', '— সব —']] }, F.date, { k: 'zero', l: 'Show Zero Balance', t: 'select', opts: ZERO_OPTS }, ...LOC_F, { k: 'status', l: 'Customer Status', t: 'select', opts: [['', 'Choose'], ['active', 'Active'], ['inactive', 'Inactive'], ['closed', 'Closed']] }],
  init: async (el, f) => { const s = UI.el(f, 'account'), m = UI.el(f, 'member'); const go = async () => { const mid = m.dataset.val; const list = mid ? await Data.accountsOf(UI.el(f, 'branch').value, mid, null) : []; UI.fill(s, list, a => a.accNo, a => a.accNo + ' - ' + typeName(a.kind, a.type) + (a.status === 'closed' ? ' (closed)' : ''), '— সব —'); }; m.addEventListener('picked', go); m.addEventListener('change', () => { if (!m.value) go(); }); },
  run: async f => {
    const fo = await foMap(f.branch); const mem = await Data.memberIdx(f.branch);
    let rows = (await Hist.snapsAt(f.branch, f.date, f.samity)).filter(s => kindMatch(f, s) && (!f.member || s.m === f.member) && (!f.account || s.accNo === f.account) && (!f.employee || fo[s.samity] === f.employee) && (!f.status || (s.st === 'closed' ? 'closed' : 'active') === f.status) && zeroOk(f.zero, num(s.b)));
    const lm0 = await locMembers(f); if (lm0) rows = rows.filter(s => lm0.has(s.m));
    rows.sort((a, b) => a.samity.localeCompare(b.samity) || a.accNo.localeCompare(b.accNo));
    const sgn = s => s.k === 'loan' ? -num(s.b) : num(s.b); const cr = s => s.k === 'loan' ? num(s.pt) : num(s.tc); const dr = s => s.k === 'loan' ? num(s.tr) : num(s.td);
    return { title: 'Account Balance Report', html: UI.table([SL, { h: 'সদস্য আইডি', f: s => AccSub.link(s.m, s.accNo, f.date) }, { h: 'হিসাবের নাম', f: s => esc((mem[s.m] || [])[0] || '') + '<div class="mini">' + s.accNo + '</div>' }, { h: 'Address', f: s => esc((mem[s.m] || [])[6] || '') }, { h: 'Phone', f: s => esc((mem[s.m] || [])[2] || '') }, { h: 'অ্যাকাউন্টের ধরন', f: s => s.k === 'share' ? 'Share Accounts' : esc(typeFull(s.k, s.t).replace(/^\w+ - /, '')) }, { h: 'Credit(Receive)', f: s => amt(cr(s)), r: 1, sum: 1, v: cr }, { h: 'Debit(Payment)', f: s => amt(dr(s)), r: 1, sum: 1, v: dr }, { h: 'ব্যালেন্স', f: s => amt(sgn(s)), r: 1, sum: 1, v: sgn }], rows, { totalLabel: 'মোট :' }) };
  },
});

// ── এ্যাকাউন্ট রিসিভ পেমেন্ট ──
ReportPage({
  id: 'rptAccRecPay', infoMap: { 'Reporting Date': 'রিপোর্টিং তারিখ', 'Branch Name': 'শাখার নাম', 'Branch Address': 'শাখা ঠিকানা', 'Account Type': 'একাউন্টের ধরন' }, title: 'এ্যাকাউন্ট রিসিভ পেমেন্ট', landscape: true, fromDefault: 'month',
  filters: [F.branch, { k: 'kind', l: 'Account Type', t: 'select', opts: KIND_OPTS }, F.samity, F.employee, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, { k: 'cash', l: 'Cash & Bank', t: 'select', opts: [['cb', 'Cash & Bank'], ['co', 'Cash Only'], ['bo', 'Bank Only'], ['nc', 'Non Cash'], ['all', 'Cash, Bank & Non-Cash All']] }, { k: 'bal', l: 'Balance Type', t: 'select', opts: [['nz', 'All Without Zero Balance'], ['due', 'Due Only'], ['adv', 'Advance Only'], ['all', 'All With Zero Balance']] }, ...LOC_F],
  buttons: [['Print Details Report', 'details'], ['Print Type Wise', 'type']],
  run: async (f, mode) => {
    const fo = await foMap(f.branch); const mem = await Data.memberIdx(f.branch);
    const opening = await Hist.snapsAt(f.branch, addDays(f.from, -1), f.samity);
    const closing = await Hist.snapsAt(f.branch, f.upto, f.samity);
    const ts = (await db.collection('txns').where('bd', '>=', f.branch + '_' + f.from).where('bd', '<=', f.branch + '_' + f.upto).get()).docs.map(d => d.data()).filter(t => !t.cancelled && t.accNo && (!f.samity || t.samity === f.samity));
    const nonCash = t => ['DEP_TRF_IN', 'DEP_TRF_OUT', 'EMI_TRF', 'PROFIT_POST', 'LOAN_DISB_TRF', 'JV'].includes(t.tt);
    const isBank = t => !!t.cgl && t.cgl !== REF.GL.cash;
    const tsf = ts.filter(t => f.cash === 'all' || (f.cash === 'nc' ? nonCash(t) : !nonCash(t) && (f.cash === 'cb' || (f.cash === 'bo' ? isBank(t) : !isBank(t)))));
    const by = {}; const ob = {}; opening.forEach(s => ob[s.accNo] = num(s.b));
    closing.forEach(s => { if (kindMatch(f, s) && (!f.employee || fo[s.samity] === f.employee)) by[s.accNo] = { ...s, open: ob[s.accNo] || 0, close: num(s.b), rcv: 0, pay: 0, list: [] }; });
    tsf.forEach(t => { const r = by[t.accNo]; if (!r) return; const d = num(t.delta); const isRcv = r.k === 'loan' ? d < 0 : d > 0; if (isRcv) r.rcv += Math.abs(d); else r.pay += Math.abs(d); r.list.push(t); });
    // Due = ঋণে বকেয়া/সঞ্চয়ে ঋণাত্মক, Advance = সঞ্চয়ে জমা/ঋণে অগ্রিম
    const lm0 = await locMembers(f); if (lm0) Object.keys(by).forEach(k => { if (!lm0.has(by[k].m)) delete by[k]; });
    let rows = Object.values(by).filter(r => f.bal === 'all' ? true : f.bal === 'due' ? (r.k === 'loan' ? r2(r.close) > 0 : r2(r.close) < 0) : f.bal === 'adv' ? (r.k === 'loan' ? r2(r.close) < 0 : r2(r.close) > 0) : (r2(r.open) || r2(r.rcv) || r2(r.pay) || r2(r.close)));
    rows.sort((a, b) => a.samity.localeCompare(b.samity) || a.accNo.localeCompare(b.accNo));
    if (mode === 'type') { const g = groupBy(rows, r => typeName(r.k, r.t)); rows = Object.entries(g).map(([t, l]) => ({ accNo: t, m: '', open: sum(l, x => x.open), rcv: sum(l, x => x.rcv), pay: sum(l, x => x.pay), close: sum(l, x => x.close), k: '', t })); }
    const sg = r => r.k === 'loan' ? -1 : 1;
    const cols = [SL, { h: 'সদস্য আইডি', f: r => r.m || r.accNo }, { h: 'সদস্যের নাম', f: r => esc((mem[r.m] || [])[0] || '') + (r.m ? '<div class="mini">' + r.accNo + '</div>' : '') }, { h: 'একাউন্টের ধরন', f: r => r.k ? (r.k === 'share' ? 'Share Accounts' : esc(typeFull(r.k, r.t).replace(/^\w+ - /, ''))) : esc(r.t || '') }, { h: 'ওপেনিং ব্যালেন্স', f: r => amt(sg(r) * r.open), r: 1, sum: 1, v: r => sg(r) * r.open }, { h: 'Credit(Receive)', f: r => amt(r.rcv), r: 1, sum: 1, v: r => r.rcv }, { h: 'Debit(Payment)', f: r => amt(r.pay), r: 1, sum: 1, v: r => r.pay }, { h: 'ক্লোজিং', f: r => amt(sg(r) * r.close), r: 1, sum: 1, v: r => sg(r) * r.close }];
    let html = UI.table(cols, rows, { totalLabel: 'মোট :' });
    if (mode === 'details') html = rows.map(r => `<h4 style="margin:10px 0 2px">${r.accNo} — ${esc((mem[r.m] || [])[0] || '')} (${typeName(r.k, r.t)}) | ওপেনিং ${amt(r.open)}</h4>` + UI.table([{ h: 'Date', f: t => fmtD(t.date) }, { h: 'বিবরণ', f: t => TT_NAME[t.tt] || t.tt }, { h: 'Receive', f: t => (r.k === 'loan' ? t.delta < 0 : t.delta > 0) ? amt(Math.abs(t.delta)) : '', r: 1 }, { h: 'Payment', f: t => (r.k === 'loan' ? t.delta > 0 : t.delta < 0) ? amt(Math.abs(t.delta)) : '', r: 1 }], r.list)).join('');
    return { title: 'Account Receipt Payment Report', html };
  },
});

// ── এ্যাকাউন্ট স্টেটমেন্ট ──
// eKisti থেকে আনা পুরোনো লেনদেন (hist/{memberId}: a.{accNo} = "date\tdetails\tdeposit\twithdraw\tbalance\n...")
const EkHist = {
  _c: {},
  async rows(memberId, accNo) {
    if (!memberId) return [];
    if (!(memberId in EkHist._c)) { const d = await db.collection('hist').doc(String(memberId)).get(); EkHist._c[memberId] = d.exists ? d.data() : null; setTimeout(() => delete EkHist._c[memberId], 60000); }
    const h = EkHist._c[memberId]; const str = h && h.a && h.a[accNo]; if (!str) return [];
    return str.split('\n').filter(Boolean).map(l => { const [date, narr, dep, wd, bal] = l.split('\t'); return { date, narr, dep: num(dep), wd: num(wd), ekBal: num(bal) }; });
  },
};
// একাউন্টের লেনদেন সারি (eKisti পুরোনো + অ্যাপ) — স্টেটমেন্ট ও পাসবুক দুটোতেই
async function accRows(accNo, from, upto) {
  const ai = await Data.accIdx(String(accNo).slice(0, 3)).catch(() => ({})); const mid0 = ai && ai[accNo] ? ai[accNo][0] : null;
  // শাখার কোনো লেনদেন না বদলালে আগের আনা একাউন্ট ও লেনদেনই সঠিক — সাথে সাথে
  const brc = String(accNo).slice(0, 3), sg = [[brc], '0000-00-00', '9999-12-31'];
  const [a, txl, h0] = await Promise.all([
    DCache.get('tx_v_ac' + accNo, sg, async src => { const d = await db.collection('accounts').doc(accNo).get({ source: src }); if (!d.exists) fail('একাউন্ট পাওয়া যায়নি: ' + accNo); return { id: d.id, ...d.data() }; }),
    DCache.get('tx_v_at' + accNo, sg, async src => (await db.collection('txns').where('accNo', '==', accNo).get({ source: src })).docs.map(d => d.data())),
    mid0 ? EkHist.rows(mid0, accNo) : null]); // সমান্তরালে
  const isLoan = a.kind === 'loan';
  let ts = txl.filter(t => !t.cancelled).map(t => ({ ...t }));
  // eKisti এর পুরোনো লেনদেন (ইমপোর্টের আগের) — একই কলামে
  const hist = (h0 && mid0 === a.memberId ? h0 : await EkHist.rows(a.memberId, accNo)).filter(h => !/^Opening Balance/i.test(h.narr) || h.dep || h.wd).map((h, i) => {
    const amtv = r2(h.dep || h.wd); const delta = isLoan ? r2(h.wd - h.dep) : r2(h.dep - h.wd);
    const isPr = /profit|interest|সার্ভিস|মুনাফা/i.test(h.narr);
    return { date: h.date, vno: 'H' + String(i).padStart(6, '0'), hist: 1, narration: h.narr, delta, amount: amtv, principal: isLoan && h.dep ? (isPr ? 0 : h.dep) : 0, profit: isLoan && h.dep ? (isPr ? h.dep : 0) : 0, penalty: 0 };
  });
  ts = hist.concat(ts).sort((x, y) => (x.date + (x.hist ? '0' : '1') + x.vno).localeCompare(y.date + (y.hist ? '0' : '1') + y.vno));
  const after = sum(ts.filter(t => t.date >= from), t => t.delta);
  let bal = r2(num(a.balance) - after);
  const rows = [{ date: from > '2000-01-01' ? addDays(from, -1) : (a.openDate ? addDays(a.openDate, -1) : from), open: 1, bal }].concat(ts.filter(t => t.date >= from && t.date <= upto).map(t => { bal = r2(bal + num(t.delta)); return { ...t, bal }; }));
  return { a, isLoan, rows };
}
async function accStatementHTML(accNo, from, upto, uni) {
  const { a, isLoan, rows } = await accRows(accNo, from, upto);
  const inc = t => !t.open && (isLoan ? t.delta < 0 : t.delta > 0), dec = t => !t.open && !inc(t);
  const det = t => t.open ? 'Opening Balance' : t.hist ? esc(t.narration) : esc((TT_EN[t.tt] || TT_NAME[t.tt] || t.tt) + ' ' + (a.accNo) + (t.narration ? ' — ' + t.narration : ''));
  const cols = isLoan && !uni
    ? [SL, { h: 'Date', f: t => fmtD(t.date).replace(/-/g, '/') }, { h: 'Transaction Details', f: det }, { h: 'Disburse', f: t => dec(t) && t.delta ? amt(Math.abs(t.delta)) : '', r: 1, sum: 1, v: t => dec(t) ? Math.abs(t.delta || 0) : 0 }, { h: 'Principal', f: t => inc(t) ? amt(t.principal) : '', r: 1, sum: 1, v: t => inc(t) ? t.principal : 0 }, { h: 'Profit', f: t => inc(t) ? amt(t.profit) : '', r: 1, sum: 1, v: t => inc(t) ? t.profit : 0 }, { h: 'Receive', f: t => inc(t) ? amt(Math.abs(t.delta)) : '', r: 1, sum: 1, v: t => inc(t) ? Math.abs(t.delta) : 0 }, { h: 'Balance', f: t => amt(t.bal), r: 1 }]
    : [SL, { h: 'Date', f: t => fmtD(t.date).replace(/-/g, '/') }, { h: 'Transaction Details', f: det }, { h: 'Deposit', f: t => inc(t) ? amt(Math.abs(t.delta)) : '', r: 1, sum: 1, v: t => inc(t) ? Math.abs(t.delta) : 0 }, { h: 'Withdraw', f: t => dec(t) && t.delta ? amt(Math.abs(t.delta)) : '', r: 1, sum: 1, v: t => dec(t) ? Math.abs(t.delta || 0) : 0 }, { h: 'Balance', f: t => amt(t.bal), r: 1 }];
  const head = isLoan ? UI.info([['Loan No', a.accNo], ['Disbursed', amt(a.principal)], ['Profit', amt(a.profit)], ['Total', amt(a.totalRepay)], ['Installment', amt(a.instAmount) + ' (' + (FREQ_EN[a.freq] || a.freq || '') + ')'], ['Expire Date', fmtD(a.expDate)]]) : '';
  return head + UI.table(cols, rows);
}
ReportPage({
  id: 'rptAccStatement', title: 'এ্যাকাউন্ট স্টেটমেন্ট', fromDefault: 'month',
  filters: [F.branch, { k: 'member', l: 'সদস্য', t: 'member' }, { k: 'kind', l: 'Account Type', t: 'select', opts: [['', '— সব —'], ['dep', 'Deposit'], ['loan', 'Loan'], ['share', 'Share'], ['other', 'Others']] }, { k: 'account', l: 'Select Account', t: 'select', req: 1 }, { k: 'curBal', l: 'Current Balance', ro: 1 }, { ...F.from, req: 1 }, { ...F.upto, req: 1 }],
  init: async (el, f) => {
    AccBal.bind(f);
    const load = async () => { const mid = UI.el(f, 'member').dataset.val; const kind = UI.el(f, 'kind').value || null; const list = mid ? await Data.accountsOf(UI.el(f, 'branch').value, mid, kind) : (kind === 'other' ? await Data.accountsOf(UI.el(f, 'branch').value, null, 'other') : []); UI.fill(UI.el(f, 'account'), list, a => a.accNo, a => a.accNo + ' - ' + typeName(a.kind, a.type) + (a.status === 'closed' ? ' (closed)' : '')); if (list.length === 1) UI.el(f, 'account').value = list[0].accNo; };
    UI.el(f, 'member').addEventListener('picked', load); UI.el(f, 'kind').addEventListener('change', load);
  },
  run: async f => ({ sub: `${fmtD(f.from)} হতে ${fmtD(f.upto)}`, html: await accStatementHTML(f.account, f.from, f.upto) }),
});
ReportPage({
  id: 'rptMemberStatement', title: 'সদস্য স্টেটমেন্ট', fromDefault: 'month',
  filters: [F.branch, { k: 'member', l: 'Member ID', t: 'member', req: 1 }, { ...F.from, req: 1 }, { ...F.upto, req: 1 }],
  init: async (el, f) => { const p = App._params || {}; if (p.member) { const m = UI.el(f, 'member'); m.value = p.member; m.dispatchEvent(new Event('change')); UI.el(f, 'from').value = '2000-01-01'; } },
  run: async f => {
    const m = await Data.member(f.member); if (!m) fail('সদস্য পাওয়া যায়নি');
    const accs = (await Data.accountsOf(f.branch, f.member)).filter(a => a.status !== 'cancelled');
    let html = UI.info([['Member', esc(m.memberId + ' - ' + m.name)], ['Father Name', esc(m.father || m.spouse || '')], ['Samity', esc(m.samity)], ['Phone', esc(m.mobile)]]);
    // eKisti হুবহু: সব একাউন্ট এক টেবিলে, চলমান ব্যালেন্স (সঞ্চয় +, ঋণ −), DR/CR
    const isMig = t => t.tt === 'OPEN_PAID' || t.tt === 'OPEN_BAL' || /Balance Migration|Opening Paid/i.test(t.narration || '');
    let all = [];
    const tsBy = await Promise.all(accs.map(a => db.collection('txns').where('accNo', '==', a.accNo).get()));
    for (const [ai, a] of accs.entries()) {
      const ts = tsBy[ai].docs.map(d => d.data()).filter(t => !t.cancelled && t.date <= f.upto);
      ts.forEach(t => {
        const mem = t.memberId || f.member, acc = a.accNo, L = [];
        if (a.kind === 'loan') {
          if (t.dc === 'D') L.push({ n: 'Loan Disbursement ' + mem + ' ' + acc, w: num(t.principal) + num(t.profit) || num(t.delta) || num(t.amount) });
          else {
            const pr = num(t.principal), pf = num(t.profit), pn = num(t.penalty);
            if (pr || pf) { if (pr) L.push({ n: 'Loan Inst Receive ' + mem + ' ' + acc, d: pr }); if (pf) L.push({ n: 'Loan Inst Profit Receive ' + mem + ' ' + acc, d: pf }); } else L.push({ n: 'Loan Inst Receive ' + mem + ' ' + acc, d: num(t.amount) });
            if (pn) L.push({ n: 'Loan Penalty Receive ' + mem + ' ' + acc, d: pn, pen: 1 });
          }
        } else if (t.dc === 'C') L.push({ n: (a.kind === 'share' ? 'Share Receive ' : 'Deposit Inst Receive ') + mem, d: num(t.amount) });
        else L.push({ n: 'Payment Deposit ID ' + acc + (t.narration && !/^(member|sheet)$/.test(t.narration) ? ' ' + t.narration : ''), w: num(t.amount), vno: acc });
        L.forEach((x, i) => all.push({ date: t.date, k: (t.date || '') + (t.vno || '') + i, open: t.date < f.from || isMig(t), pen: x.pen, n: x.n, d: x.d || 0, w: x.w || 0, vno: x.vno || '' }));
      });
    }
    all.sort((x, y) => x.k.localeCompare(y.k));
    const op = all.filter(x => x.open && !x.pen), cur = all.filter(x => !x.open);
    const oD = r2(sum(op, x => x.d)), oW = r2(sum(op, x => x.w)); let bal = r2(oD - oW);
    const dc = v => (v < 0 ? amt(v) + ' DR' : amt(v) + ' CR');
    const rows = [{ date: addDays(f.from, -1), n: 'Opening Balance', d: oD, w: oW, b: bal, vno: '' }];
    cur.forEach(x => { if (!x.pen) bal = r2(bal + x.d - x.w); rows.push({ ...x, b: bal }); });
    html += UI.table([SL, { h: 'Date', f: r => fmtD(r.date) }, { h: 'Voucher Type', f: () => '' }, { h: 'Voucher No', f: r => esc(r.vno) }, { h: 'Particulars', f: r => esc(r.n) }, { h: 'Deposit', f: r => amt(r.d), r: 1 }, { h: 'Withdraw', f: r => amt(r.w), r: 1 }, { h: 'Balance', f: r => dc(r.b), r: 1 }], rows)
      .replace('</table></div>', `<tfoot><tr><td colspan="5"><b>Total</b></td><td class="r"><b>${amt(sum(rows, r => r.d))}</b></td><td class="r"><b>${amt(sum(rows, r => r.w))}</b></td><td class="r"><b>${dc(bal)}</b></td></tr></tfoot></table></div>`);
    return { title: 'Member All Account Statement', sub: `${fmtD(f.from)} হতে ${fmtD(f.upto)}`, html: html + `<div style="text-align:right;margin-top:30px">Authorized Signature: ${esc(App.user.userId || '')}</div>`, noSig: true };
  },
});

// ═══════════ AIS রিপোর্ট — eKisti এর হুবহু ফরম্যাট ═══════════
const glName = (lm, c) => esc(((lm[c] || {}).name || c) + ' [' + c + ']');
const prevMonthEnd = d => addDays(d.slice(0, 7) + '-01', -1);
const prevYearEnd = d => (Number(d.slice(0, 4)) - 1) + '-12-31';
// নগদ/ব্যাংক শুধু সম্পদ (1xxx) লেজার — ভুল করে সঞ্চয় লেজারে Cash/Bank টিক থাকলেও ক্যাশবুকে উত্তোলন দেখাবে না
const isCashGl = (lm, c) => c.startsWith('111') || (c[0] === '1' && (lm[c] || {}).cashBank);
const isBankGl = c => c.startsWith('1112');
// লেজার ট্রি (একাধিক কলাম): vals[i][code] = leaf মান → গ্রুপে রোলআপ
async function treeMulti(valsList, prefixes, keepZero, keep) {
  const ls = await Data.ledgers(); const byC = {}; ls.forEach(l => byC[l.code] = l);
  const tots = valsList.map(v => GLX.rollup(ls, v));
  const kp = new Set(); (keep || []).forEach(c => { let x = c, d = 0; while (x && d < 10) { kp.add(x); x = byC[x] && byC[x].parent; d++; } }); // শূন্য হলেও দেখাতে হবে এমন লেজার (ও তার উপরের গ্রুপ)
  const depth = c => { let d = 0, p = byC[c] && byC[c].parent; while (p && d < 8) { d++; p = byC[p] && byC[p].parent; } return d; };
  return ls.filter(l => prefixes.includes(l.code[0]) && (keepZero || kp.has(l.code) || tots.some(t => r2(t[l.code] || 0) !== 0))).map(l => ({ code: l.code, name: l.name, leaf: l.leaf, depth: depth(l.code), vals: tots.map(t => r2(t[l.code] || 0)) }));
}
const natMap = (bal, pre) => { const o = {}; Object.entries(bal).forEach(([c, x]) => { if (pre.includes(c[0])) o[c] = GLX.nat(c, x); }); return o; };
const rawMap = (bal, key) => { const o = {}; Object.entries(bal).forEach(([c, x]) => o[c] = num(x[key])); return o; };
// পাশাপাশি দুই অংশের টেবিল (eKisti Statement ফরম্যাট)
function sideBySide(lh, rh, cols, L, Rr, footL, footR, lk) {
  const nm = r => lk && r.leaf ? lk(r) : esc(r.name) + ' [' + r.code + ']';
  const cell = (r, lm) => r ? `<td style="padding-left:${4 + r.depth * 10}px">${r.leaf ? '' : '<b>'}${nm(r)}${r.leaf ? '' : '</b>'}</td>${r.vals.map(v => `<td class="r">${r.leaf ? '' : '<b>'}${GLFMT(v)}${r.leaf ? '' : '</b>'}</td>`).join('')}` : `<td></td>${cols.map(() => '<td></td>').join('')}`;
  const n = Math.max(L.length, Rr.length); let h = `<table><thead><tr><th>${lh}</th>${cols.map(c => `<th class="r">${c}</th>`).join('')}<th>${rh}</th>${cols.map(c => `<th class="r">${c}</th>`).join('')}</tr></thead><tbody>`;
  for (let i = 0; i < n; i++) h += `<tr>${cell(L[i])}${cell(Rr[i])}</tr>`;
  // eKisti: Net Profit সবুজ, Net Loss লাল
  const fr = (lab, vals) => { const c = /Profit/i.test(lab) ? 'color:green' : /Loss/i.test(lab) ? 'color:red' : ''; return `<td style="${c}"><b>${lab}</b></td>${vals.map(v => `<td class="r" style="${c}"><b>${GLFMT(v)}</b></td>`).join('')}`; };
  h += `</tbody><tfoot>${(footL || []).map((f, i) => `<tr>${fr(f[0], f[1])}${(footR || [])[i] ? fr(footR[i][0], footR[i][1]) : fr('', cols.map(() => 0))}</tr>`).join('')}</tfoot></table>`;
  return h;
}
// লাভ-ক্ষতির লেজার বিস্তারিত
const PLSub = {
  f: {},
  async show(w, code) {
    const f = PLSub.f; const lm = await Data.ledgerMap();
    const r = await ReportPage.defs.rptLedgerStatement.run({ branch: f.branch, btype: f.btype, ledger: code, from: f.from, upto: f.upto, rtype: 'D' });
    const inc = code[0] === '3';
    printHTML(inc ? 'Income Ledger Details' : 'Expenditure Ledger Details', r.html, { win: w || undefined, landscape: true, info: [['Reporting Date', fmtD(f.from) + ' - ' + fmtD(f.upto)], ['Ledger Name', esc(code + ' ' + ((lm[code] || {}).name || ''))]] });
  },
};
window.PLSub = PLSub;
const GLFMT = v => r2(v) < 0 ? '(' + amt(-v) + ')' : amt(v);
function treeTable(rows, colHeads, opts = {}) {
  return `<table><thead><tr>${opts.code ? '<th>Ledger Code</th>' : ''}<th>${opts.nameHead || 'Ledger Name'}</th>${colHeads.map(c => `<th class="r">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${opts.code ? `<td>${r.code}</td>` : ''}<td style="padding-left:${4 + r.depth * 10}px">${r.leaf ? '' : '<b>'}${esc(r.name)} [${r.code}]${r.leaf ? '' : '</b>'}</td>${r.vals.map(v => `<td class="r">${r.leaf ? '' : '<b>'}${GLFMT(v)}${r.leaf ? '' : '</b>'}</td>`).join('')}</tr>`).join('')}</tbody>${opts.foot || ''}</table>`;
}

// ── নগদ লেনদেনের বিবরণ (Cash Transaction Details) ──
ReportPage({
  id: 'rptCashTran', title: 'নগদ লেনদেনের বিবরণ', landscape: true,
  filters: [F.branch, F.btype, { ...F.from, req: 1 }, { ...F.upto, req: 1 }],
  run: async f => {
    const lm = await Data.ledgerMap(); const bs = await GLX.branchesFor(f); const cash = REF.GL.cash;
    const ob = await GLX.before(bs, f.from); let bal = GLX.nat(cash, ob[cash]);
    const rows = [{ date: addDays(f.from, -1), det: 'Opening Balance', cr: 0, dr: 0, bal }];
    for (const b of bs) {
      const vs = (await Data.vouchers(b, f.from, f.upto)).filter(v => v.status === 'posted').sort((a, c) => (a.date + a.vno).localeCompare(c.date + c.vno));
      vs.forEach(v => v.lines.filter(l => l.gl === cash).forEach(l => rows.push({ date: v.date, det: v.narration, dr: num(l.dr), cr: num(l.cr) })));
    }
    rows.slice(1).sort((a, c) => a.date.localeCompare(c.date)).forEach(r => { bal = r2(bal + r.dr - r.cr); r.bal = bal; });
    return { title: 'Cash Transaction Details', html: UI.table([SL, { h: 'Date', f: r => fmtD(r.date) }, { h: 'Transaction Details', f: r => esc(r.det) }, { h: 'Credit(Payment)', f: r => amt(r.cr), r: 1, sum: 1, v: r => r.cr }, { h: 'Debit(Receive)', f: r => amt(r.dr), r: 1, sum: 1, v: r => r.dr }, { h: 'Balance', f: r => amt(r.bal), r: 1 }], rows) };
  },
});

// ── লেজার স্টেটমেন্ট (Ledger Statement) ──
ReportPage({
  id: 'rptLedgerStatement', title: 'লেজার স্টেটমেন্ট', fromDefault: 'month', landscape: true,
  filters: [F.branch, F.btype, { k: 'ledger', l: 'Ledger Name', t: 'select', req: 1 }, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, { k: 'rtype', l: 'Report Type', t: 'select', opts: [['D', 'Details'], ['S', 'Summary']] }],
  init: async (el, f) => Pick.ledger(UI.el(f, 'ledger'), () => true),
  run: async f => {
    const lm = await Data.ledgerMap(); const L = lm[f.ledger]; const bs = await GLX.branchesFor(f);
    const codes = L.leaf ? [f.ledger] : Object.keys(lm).filter(c => { let p = c, g = 0; while (p && g++ < 10) { if (p === f.ledger) return true; p = (lm[p] || {}).parent; } return false; }).filter(c => lm[c].leaf);
    const ob = await GLX.before(bs, f.from); let bal = sum(codes, c => GLX.nat(f.ledger, ob[c]));
    const sign = (f.ledger[0] === '1' || f.ledger[0] === '4') ? 1 : -1;
    let rows = [];
    if (f.rtype !== 'S') {
      for (const b of bs) { const vs = (await Data.vouchers(b, f.from, f.upto)).filter(v => v.status === 'posted'); vs.forEach(v => v.lines.filter(l => codes.includes(l.gl)).forEach(l => rows.push({ date: v.date, vno: v.vno, det: (v.narration || '') + (l.accNo ? ' [' + l.accNo + ']' : ''), dr: num(l.dr), cr: num(l.cr) }))); }
      rows.sort((a, b) => (a.date + a.vno).localeCompare(b.date + b.vno));
    } else {
      const byD = await GLX.range(bs, f.from, f.upto, true);
      rows = Object.keys(byD).sort().map(d => ({ date: d, det: 'দৈনিক মোট', dr: sum(codes, c => num((byD[d][c] || {}).dr)), cr: sum(codes, c => num((byD[d][c] || {}).cr)) })).filter(r => r.dr || r.cr);
    }
    const all = [{ date: addDays(f.from, -1), det: 'Opening Balance', dr: 0, cr: 0, bal }].concat(rows.map(r => { bal = r2(bal + sign * (r.dr - r.cr)); return { ...r, bal }; }));
    return { title: 'Ledger Statement', info: [['Reporting Date', `${fmtD(f.from)} - ${fmtD(f.upto)}`], ['Branch Name', esc((await Data.branch(f.branch) || {}).name || '')], ['Branch Address', esc((await Data.branch(f.branch) || {}).address || '')], ['Ledger Name', glName(lm, f.ledger)]],
      html: UI.table([SL, { h: 'Date', f: r => fmtD(r.date) }, { h: 'Transaction Details', f: r => esc(r.det) }, { h: 'Credit(Payment)', f: r => amt(r.cr), r: 1, sum: 1, v: r => r.cr }, { h: 'Debit(Receive)', f: r => amt(r.dr), r: 1, sum: 1, v: r => r.dr }, { h: 'Balance', f: r => GLFMT(r.bal), r: 1 }], all) };
  },
});

// ── প্রাপ্তি-প্রদান (Receipt Payment Statement) ──
// প্রাপ্তি = নগদ/ব্যাংক জড়িত ভাউচারে অন্য লেজারের ক্রেডিট, প্রদান = ডেবিট
// field = 'cgl' (নগদ/ব্যাংক ভাউচার) অথবা 'gl' (সব) — from=null হলে শুরু থেকে
async function rpSum(bs, from, upto, field) {
  if (from) return GLX.range(bs, from, upto, false, field);
  const out = {}; for (const b of bs) { const ms = await db.collection('glMonthly').where(DOCID(), '>=', b + '_0000').where(DOCID(), '<=', b + '_' + upto.slice(0, 7)).get(); ms.forEach(d => { if (d.id.slice(-7) < upto.slice(0, 7)) GLX.add(out, d.data()[field] || {}); }); }
  GLX.add(out, await GLX.range(bs, upto.slice(0, 7) + '-01', upto, false, field)); return out;
}
// rtype: cash = নগদ/ব্যাংক, nc = নন-ক্যাশ (জার্নাল/স্থানান্তর), both = দুটোই
async function rpPeriod(bs, from, upto, rtype = 'cash') {
  const lm = await Data.ledgerMap();
  const gC = await rpSum(bs, from, upto, 'cgl');
  let g = gC;
  if (rtype !== 'cash') { const gA = await rpSum(bs, from, upto, 'gl'); if (rtype === 'nc') { g = {}; Object.entries(gA).forEach(([c, x]) => { const y = gC[c] || {}; const dr = r2(num(x.dr) - num(y.dr)), cr = r2(num(x.cr) - num(y.cr)); if (dr || cr) g[c] = { dr, cr }; }); } else g = gA; }
  const rc = {}, py = {}; Object.entries(g).forEach(([c, x]) => { if (isCashGl(lm, c)) return; if (num(x.cr)) rc[c] = num(x.cr); if (num(x.dr)) py[c] = num(x.dr); });
  // eKisti এর মত: ঋণের মুনাফা রিসিভেবল (113xxxxx) আলাদা দেখায় না — ঋণ লেজার (112xxxxx) থেকে বাদ দিয়ে শুধু আসল
  Object.keys({ ...rc, ...py }).filter(c => c.startsWith('113')).forEach(c => { const lc = '112' + c.slice(3); if (py[c]) rc[lc] = r2(num(rc[lc]) - py[c]); if (rc[c]) py[lc] = r2(num(py[lc]) - rc[c]); delete rc[c]; delete py[c]; });
  [rc, py].forEach(o => Object.keys(o).forEach(c => { if (!r2(o[c])) delete o[c]; }));
  const cashCodes = Object.keys(lm).filter(c => isCashGl(lm, c) && lm[c].leaf);
  const ob = from ? await GLX.before(bs, from) : {}; const cb = await GLX.upto(bs, upto);
  const open = {}, close = {}; if (rtype !== 'nc') cashCodes.forEach(c => { open[c] = GLX.nat(c, ob[c]); close[c] = GLX.nat(c, cb[c]); });
  return { rc, py, open, close };
}
async function recPayStatement(f, periods, heads) {
  // eKisti: OPENING এ শুধু ক্যাশ/ব্যাংক লেজার, তারপর প্রাপ্তির গাছ; প্রদানের গাছ, তারপর CLOSING; নিচে Total ও Grand Total
  const bs = await GLX.branchesFor(f); const P = await Promise.all(periods.map(([fr, up]) => rpPeriod(bs, fr, up, f.rtype || 'cash')));
  const lm = await Data.ledgerMap();
  const cashLeaf = o => Object.keys(o).sort().map(c => ({ code: c, name: (lm[c] || {}).name || c, leaf: true, depth: 1, vals: P.map(p => num((o === P[0].open ? p.open : p.close)[c])) }));
  const openRows = cashLeaf(P[0].open), closeRows = cashLeaf(P[0].close);
  const rcRows = await treeMulti(P.map(p => p.rc), ['1', '2', '3', '4']), pyRows = await treeMulti(P.map(p => p.py), ['1', '2', '3', '4'], false, [...new Set(P.flatMap(p => Object.keys(p.rc).filter(c => /^[12]/.test(c) && num(p.rc[c]))))]); // eKisti: প্রাপ্তির সম্পদ/দায় লেজার প্রদানের পাশেও ০ দিয়ে
  const NF = v => r2(v) < 0 ? '-' + amt(-v) : amt(v);
  const hdr = (t) => ({ code: '', name: t, leaf: false, depth: 0, vals: P.map(() => 0), hdr: 1 });
  const L = [...(openRows.length ? [hdr('OPENING'), ...openRows] : []), ...rcRows], Rr = [...pyRows, ...(closeRows.length ? [hdr('CLOSING'), ...closeRows] : [])];
  const cell = r => r ? (r.hdr ? `<td><b>${r.name}</b></td>${P.map(() => '<td></td>').join('')}` : `<td style="padding-left:${4 + r.depth * 10}px">${r.leaf ? '' : '<b>'}${esc(r.name)} [${r.code}]${r.leaf ? '' : '</b>'}</td>${r.vals.map(v => `<td class="r">${r.leaf ? '' : '<b>'}${NF(v)}${r.leaf ? '' : '</b>'}</td>`).join('')}`) : `<td></td>${P.map(() => '<td></td>').join('')}`;
  const n = Math.max(L.length, Rr.length);
  const tRc = P.map(p => sum(Object.values(p.rc))), tPy = P.map(p => sum(Object.values(p.py)));
  const gL = P.map((p, i) => r2(sum(Object.values(p.open)) + tRc[i])), gR = P.map((p, i) => r2(tPy[i] + sum(Object.values(p.close))));
  let h = `<table><thead><tr><th>${heads[0]}</th>${heads[1].map(c => `<th class="r">${c}</th>`).join('')}<th>${heads[2]}</th>${heads[1].map(c => `<th class="r">${c}</th>`).join('')}</tr></thead><tbody>`;
  for (let i = 0; i < n; i++) h += `<tr>${cell(L[i])}${cell(Rr[i])}</tr>`;
  const fr = (lab, a, b) => `<tr><td><b>${lab}</b></td>${a.map(v => `<td class="r"><b>${NF(v)}</b></td>`).join('')}<td><b>${lab}</b></td>${b.map(v => `<td class="r"><b>${NF(v)}</b></td>`).join('')}</tr>`;
  h += `</tbody><tfoot>${fr('Total:', tRc, tPy)}${f.rtype === 'nc' ? '' : fr('Grand Total:', gL, gR)}</tfoot></table>`;
  return h;
}
const RTYPE = { k: 'rtype', l: 'Reporting Type', t: 'select', opts: [['cash', 'Cash Only'], ['nc', 'Non Cash Only'], ['both', 'Cash & Non-Cash Both']] };
const GRP = { k: 'grp', l: 'Group With', t: 'select', opts: [['none', 'No Grouping'], ['ledger', 'Ledger'], ['date', 'Date']] };
// দিন-ভিত্তিক প্রাপ্তি/প্রদান (নন-ক্যাশ লেজারের ক্রেডিট = প্রাপ্তি, ডেবিট = প্রদান)
async function rpByDate(bs, from, upto, rtype) {
  const lm = await Data.ledgerMap(); const gC = await GLX.range(bs, from, upto, true, 'cgl'); const gA = rtype === 'cash' ? null : await GLX.range(bs, from, upto, true, 'gl');
  const out = {}; const dates = [...new Set([...Object.keys(gC), ...Object.keys(gA || {})])].sort();
  dates.forEach(d => { let rc = 0, py = 0; const C = gC[d] || {}, A = (gA || {})[d] || {};
    const keys = new Set([...Object.keys(C), ...Object.keys(A)]);
    keys.forEach(c => { if (isCashGl(lm, c)) return; const x = rtype === 'cash' ? (C[c] || {}) : rtype === 'both' ? (A[c] || {}) : { dr: num((A[c] || {}).dr) - num((C[c] || {}).dr), cr: num((A[c] || {}).cr) - num((C[c] || {}).cr) }; rc += num(x.cr); py += num(x.dr); });
    if (rc || py) out[d] = { rc: r2(rc), py: r2(py) }; });
  return out;
}
ReportPage({
  id: 'rptRecPay', title: 'প্রাপ্তি- প্রদান রিপোর্ট', landscape: true, filters: [F.branch, F.btype, F.date, RTYPE],
  run: async f => ({ title: 'Receipt Payment Statement', info: [['Report Date', fmtD(f.date)], ['শাখার নাম', esc((await Data.branch(f.branch) || {}).name || '')], ['শাখার ঠিকানা', esc((await Data.branch(f.branch) || {}).address || '')]],
    html: await recPayStatement(f, [[f.date, f.date], [f.date.slice(0, 7) + '-01', f.date], [f.date.slice(0, 4) + '-01-01', f.date], [null, f.date]], ['প্রাপ্তি', ['This Date', 'This Month', 'This Year', 'Cumulative'], 'প্রদান']) }),
});
ReportPage({
  id: 'rptRecPay2', title: 'প্রাপ্তি- প্রদান II', fromDefault: 'month', landscape: true, filters: [F.branch, F.btype, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, RTYPE, GRP],
  printLabel: 'Receive & Payment', buttons: [['Receive & Payment (Simple)', 'simple']],
  run: async (f, mode) => {
    const bs = await GLX.branchesFor(f); const rt = f.rtype || 'cash';
    if (f.grp === 'date') {
      const byD = await rpByDate(bs, f.from, f.upto, rt); const lm = await Data.ledgerMap();
      const ob = await GLX.before(bs, f.from); let bal = rt === 'nc' ? 0 : sum(Object.keys(lm).filter(c => isCashGl(lm, c) && lm[c].leaf), c => GLX.nat(c, ob[c]));
      const rows = Object.entries(byD).map(([d, x]) => { if (rt !== 'nc') bal = r2(bal + x.rc - x.py); return { d, ...x, bal }; });
      return { title: 'Receipt Payment Statement (Date Wise)', html: UI.table([SL, { h: 'Date', f: r => fmtD(r.d) }, { h: 'Receipt', f: r => amt(r.rc), r: 1, sum: 1, v: r => r.rc }, { h: 'Payment', f: r => amt(r.py), r: 1, sum: 1, v: r => r.py }, rt === 'nc' ? null : { h: 'Closing Cash & Bank', f: r => amt(r.bal), r: 1 }], rows) };
    }
    if (f.grp === 'ledger' || mode === 'simple') {
      const p = await rpPeriod(bs, f.from, f.upto, rt); const lm = await Data.ledgerMap();
      const codes = [...new Set([...Object.keys(p.rc), ...Object.keys(p.py)])].sort();
      const rows = codes.map(c => ({ c, rc: num(p.rc[c]), py: num(p.py[c]) }));
      return { title: 'Receipt Payment Statement' + (mode === 'simple' ? ' (Simple)' : ' (Ledger Wise)'), info: [['Opening Cash & Bank', amt(sum(Object.values(p.open)))], ['Closing Cash & Bank', amt(sum(Object.values(p.close)))]],
        html: UI.table([SL, { h: 'Ledger Code', f: r => r.c }, { h: 'Ledger Name', f: r => esc((lm[r.c] || {}).name || r.c) }, { h: 'Receipt', f: r => amt(r.rc), r: 1, sum: 1, v: r => r.rc }, { h: 'Payment', f: r => amt(r.py), r: 1, sum: 1, v: r => r.py }], rows) };
    }
    return { title: 'Receipt Payment Statement', html: await recPayStatement(f, [[f.from, f.upto]], ['Receipt', ['This Period'], 'Payment']) };
  },
});

// ── ব্যালেন্স সীট (Statement of Financial Position) ──
async function bsBal(bs, date) {
  const up = await GLX.upto(bs, date);
  const pl = r2(sum(Object.entries(up).filter(([c]) => c[0] === '3'), ([c, x]) => GLX.nat(c, x)) - sum(Object.entries(up).filter(([c]) => c[0] === '4'), ([c, x]) => GLX.nat(c, x)));
  const m = natMap(up, ['1', '2']); m[REF.GL.pl] = r2((m[REF.GL.pl] || 0) + pl); return m;
}
const BS_DATES = d => [d, prevMonthEnd(d), prevYearEnd(d)];
ReportPage({
  id: 'rptBalanceSheet', title: 'ব্যালেন্স সীট', landscape: true, filters: [F.branch, F.btype, { ...F.date, l: 'Report Date' }], buttons: [['🖨️ Print All Branch', 'all']],
  run: async (f, mode) => {
    if (mode === 'all') f.btype = 'all';
    const bs = await GLX.branchesFor(f); const vals = (await Promise.all(BS_DATES(f.date).map(d => bsBal(bs, d)))).map(v => { // eKisti: ঋণের মুনাফা রিসিভেবল (113) ঋণের সাথে নিট — General Loan = শুধু আসল বাকি
      const o = { ...v }; Object.keys(o).filter(c => c.startsWith('113')).forEach(c => { const lc = '112' + c.slice(3); o[lc] = r2(num(o[lc]) + num(o[c])); delete o[c]; }); return o; });
    const A = await treeMulti(vals, ['1']), Lb = await treeMulti(vals, ['2']);
    const tA = vals.map(v => sum(Object.entries(v).filter(([c]) => c[0] === '1'), ([, x]) => x)), tL = vals.map(v => sum(Object.entries(v).filter(([c]) => c[0] === '2'), ([, x]) => x));
    const cols = ['আজকের তারিখ', 'পূর্বের মাস', 'পূর্বের বছর'];
    return { title: 'Statement of Financial Position', info: [['রিপোর্টিং তারিক', fmtD(f.date)], ['শাখার নাম', f.btype === 'all' ? 'All Branch' : esc((await Data.branch(f.branch) || {}).name || '')], ['শাখার ঠিকানা', esc((await Data.branch(f.branch) || {}).address || '')]],
      html: sideBySide('সম্পদ', 'দায়সমূহ', cols, A, Lb, [['Total :', tA]], [['Total :', tL]]) + (Math.abs(tA[0] - tL[0]) > 0.01 ? `<div class="alert alert-danger no-print">ব্যালেন্স মিলছে না: পার্থক্য ${amt(tA[0] - tL[0])}</div>` : '') };
  },
});
ReportPage({
  id: 'rptBalanceSheet2', title: 'ব্যালেন্স সীট II', filters: [F.branch, F.btype, { ...F.date, l: 'Report Date' }], buttons: [['🖨️ Print All Branch', 'all']],
  run: async (f, mode) => {
    if (mode === 'all') f.btype = 'all';
    const bs = await GLX.branchesFor(f); const vals = await Promise.all(BS_DATES(f.date).map(d => bsBal(bs, d)));
    return { title: 'Statement of Financial Position', html: treeTable(await treeMulti(vals, ['1', '2']), ['This Date', 'Last Month', 'Last Year'], { code: 1 }) };
  },
});

// ── লাভ-ক্ষতি (Statement of Income & Expenses) ──
async function ieVals(bs, date) { return natMap(await GLX.upto(bs, date), ['3', '4']); }
// একটি সময়ের আয়/ব্যয় (মাইগ্রেশন/ওপেনিং ভাউচার বাদ — ওগুলো আগের সময়ের)
async function plRange(bs, from, upto) {
  const v = natMap(await GLX.range(bs, from, upto), ['3', '4']);
  for (const b of bs) {
    const mv = (await Data.vouchers(b, from, upto)).filter(x => x.status === 'posted' && /ওপেনিং|Migration/i.test(x.narration || ''));
    mv.forEach(x => x.lines.forEach(l => { const c = String(l.gl); if (c[0] !== '3' && c[0] !== '4') return; const a = c[0] === '3' ? num(l.cr) - num(l.dr) : num(l.dr) - num(l.cr); if (v[c] !== undefined) v[c] = r2(v[c] - a); }));
  }
  return v;
}
// eKisti: This Date = সেই দিন, This Month = মাসের শুরু থেকে, Last Month = গত মাস পুরো, Last Year = গত বছর পুরো
const IE_RANGES = d => { const pm = prevMonthEnd(d), y = Number(d.slice(0, 4)) - 1; return { date: [d, d], month: [d.slice(0, 7) + '-01', d], lmonth: [pm.slice(0, 7) + '-01', pm], lyear: [y + '-01-01', y + '-12-31'] }; };
ReportPage({
  id: 'rptIncomeExp', title: 'লাভ-ক্ষতি', landscape: true, filters: [F.branch, F.btype, { ...F.date, l: 'Report Date' }],
  run: async f => {
    const bs = await GLX.branchesFor(f); const R4 = IE_RANGES(f.date); const vals = await Promise.all(['date', 'month', 'lmonth', 'lyear'].map(k => plRange(bs, ...R4[k])));
    const I = await treeMulti(vals, ['3']), E = await treeMulti(vals, ['4']);
    const tI = vals.map(v => sum(Object.entries(v).filter(([c]) => c[0] === '3'), ([, x]) => x)), tE = vals.map(v => sum(Object.entries(v).filter(([c]) => c[0] === '4'), ([, x]) => x));
    const np = tI.map((v, i) => Math.max(0, r2(v - tE[i]))), nl = tI.map((v, i) => Math.max(0, r2(tE[i] - v)));
    return { title: 'Statement of Income & Expenses', html: sideBySide('INCOME', 'EXPENSES', ['This Date', 'This Month', 'Last Month', 'Last Year'], I, E, [['Net Profit :', np]], [['Net Loss :', nl]]) };
  },
});
ReportPage({
  id: 'rptIncomeExp2', title: 'লাভ-ক্ষতি II', filters: [F.branch, F.btype, { ...F.date, l: 'Report Date' }],
  run: async f => {
    const bs = await GLX.branchesFor(f); const R4 = IE_RANGES(f.date); const vals = await Promise.all(['date', 'lmonth', 'lyear'].map(k => plRange(bs, ...R4[k])));
    const net = vals.map(v => r2(sum(Object.entries(v).filter(([c]) => c[0] === '3'), ([, x]) => x) - sum(Object.entries(v).filter(([c]) => c[0] === '4'), ([, x]) => x)));
    return { title: 'Statement of Income & Expenses', html: treeTable(await treeMulti(vals, ['3', '4']), ['This Date', 'Last Month', 'Last Year'], { code: 1, foot: `<tfoot><tr><td colspan="2" class="r"><b>Net Profit/Loss :</b></td>${net.map(v => `<td class="r"><b>${amt(v)}</b></td>`).join('')}</tr></tfoot>` }) };
  },
});
// ── আয়-ব্যায় হিসাব (Statement of Profit & Loss) ──
ReportPage({
  id: 'rptProfitLoss', printLabel: 'Print Profit & Loss', title: 'আয়-ব্যায় হিসাব', fromDefault: 'month', landscape: true, filters: [F.branch, F.btype, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, GRP],
  buttons: [['🖨️ Print All Branch', 'all'], ['🖨️ Print Income Statement', 'inc'], ['🖨️ Print Expense Statement', 'exp']],
  run: async (f, mode) => {
    if (mode === 'all') { f = { ...f, btype: 'all' }; mode = ''; }
    const bs = await GLX.branchesFor(f);
    // eKisti: Income / Expense Statement = প্রতিটি আয়/ব্যয় এন্ট্রি আলাদা লাইনে (লেজার, তারিখ, বিবরণ, ইউজার, সময়, Credit, Debit)
    if (mode === 'inc' || mode === 'exp') {
      const inc = mode === 'inc', lm = await Data.ledgerMap(); const aix = {}, mix = {};
      for (const b of bs) { try { Object.assign(aix, await Data.accIdx(b)); Object.assign(mix, await Data.memberIdx(b)); } catch (e) {} }
      const tsec = v => (v.on && (v.on.seconds || (v.on.toDate && v.on.toDate().getTime() / 1000))) || 0;
      const tStr = v => { const s0 = tsec(v); if (!s0) return fmtD(v.date); const d = new Date(s0 * 1000); let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return fmtD(v.date) + ' ' + String(h).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + ap; };
      const out = [];
      for (const b of bs) {
        const vs = (await Data.vouchers(b, f.from, f.upto)).filter(v => v.status === 'posted' && !/ওপেনিং|Migration/i.test(v.narration || ''));
        vs.forEach(v => (v.lines || []).forEach(l => {
          const c = String(l.gl); if (c[0] !== (inc ? '3' : '4')) return; const cr = num(l.cr), dr = num(l.dr); if (!cr && !dr) return;
          const acc = l.accNo || (v.lines.find(x => x.accNo) || {}).accNo || ''; const mem = (acc && (aix[acc] || [])[0]) || (v.ref && v.ref.memberId) || ''; const nm = (aix[acc] || [])[5] || (mix[mem] || [])[0] || '';
          const L = (lm[c] || {}).name || c; let d;
          const FD = { '32000001': 'Form Fee for Loan Application ', '32000003': 'Admission fee for Member : ', '32000006': 'Passbook fee for Member : ' };
          if (inc) d = !mem ? (v.narration || L) : c.startsWith('31') ? 'Profit Posting Member ID : ' + mem : (FD[c] || L + ' for Member : ') + mem;
          else { const n = String(v.narration || ''), m2 = n.split(' — '); d = /^Expense Entry/.test(n) ? (m2.length > 2 ? m2.slice(2).join(' — ') : 'Expense Entry') : (n || 'Expense Entry'); }
          void nm;
          out.push({ c, L, date: v.date, d, by: v.byName || '', t: tStr(v), ts: tsec(v), cr, dr });
        }));
      }
      out.sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts);
      const z = x => x ? amt(x) : '0';
      return { title: inc ? 'Income Statement Report' : 'Expenditure Statement Report', html: UI.table([SL, { h: 'Ledger Code', f: r => r.c }, { h: 'Ledger Name', f: r => esc(r.L) }, { h: 'Date', f: r => fmtD(r.date) }, { h: 'Transaction Details', f: r => esc(r.d) }, { h: 'Posting User', f: r => esc(r.by) }, { h: 'Posting Time', f: r => r.t }, { h: 'Credit', f: r => z(r.cr), r: 1, sum: 1, v: r => r.cr }, { h: 'Debit', f: r => z(r.dr), r: 1, sum: 1, v: r => r.dr }], out, { totalLabel: 'Total :', noTone: true }) };
    }
    if (f.grp === 'date') {
      const byD = await GLX.range(bs, f.from, f.upto, true);
      const rows = Object.keys(byD).sort().map(d => { const x = byD[d]; let inc = 0, exp = 0; Object.entries(x).forEach(([c, v]) => { if (c[0] === '3') inc += num(v.cr) - num(v.dr); if (c[0] === '4') exp += num(v.dr) - num(v.cr); }); return { d, inc: r2(inc), exp: r2(exp), net: r2(inc - exp) }; }).filter(r => r.inc || r.exp);
      return { title: 'Statement of Profit & Loss (Date Wise)', html: UI.table([SL, { h: 'Date', f: r => fmtD(r.d) }, { h: 'Income', f: r => amt(r.inc), r: 1, sum: 1, v: r => r.inc }, { h: 'Expense', f: r => amt(r.exp), r: 1, sum: 1, v: r => r.exp }, { h: 'Net Profit/Loss', f: r => amt(r.net), r: 1, sum: 1, v: r => r.net }], rows) };
    }
    if (f.grp === 'ledger') {
      const lm = await Data.ledgerMap(); const v = natMap(await GLX.range(bs, f.from, f.upto), ['3', '4']);
      const rows = Object.entries(v).filter(([, x]) => r2(x)).sort(([a], [b]) => a.localeCompare(b)).map(([c, x]) => ({ c, inc: c[0] === '3' ? x : 0, exp: c[0] === '4' ? x : 0 }));
      return { title: 'Statement of Profit & Loss (Ledger Wise)', html: UI.table([SL, { h: 'Ledger Code', f: r => r.c }, { h: 'Ledger Name', f: r => esc((lm[r.c] || {}).name || r.c) }, { h: 'Income', f: r => r.inc ? amt(r.inc) : '', r: 1, sum: 1, v: r => r.inc }, { h: 'Expense', f: r => r.exp ? amt(r.exp) : '', r: 1, sum: 1, v: r => r.exp }], rows) };
    } const vals = [natMap(await GLX.range(bs, f.from, f.upto), ['3', '4']), await ieVals(bs, f.upto)];
    // Balance Migration / পুরোনো আদায় (ওপেনিং) এর আয় আগের সময়ের — এই সময়ের (This Period) থেকে বাদ, Cumulative এ থাকে
    for (const b of bs) {
      const mv = (await Data.vouchers(b, f.from, f.upto)).filter(v => v.status === 'posted' && /ওপেনিং|Migration/i.test(v.narration || ''));
      mv.forEach(v => v.lines.forEach(l => { const c = String(l.gl); if (c[0] !== '3' && c[0] !== '4') return; const x = c[0] === '3' ? num(l.cr) - num(l.dr) : num(l.dr) - num(l.cr); if (vals[0][c] !== undefined) vals[0][c] = r2(vals[0][c] - x); }));
    }
    const I = await treeMulti(vals, ['3']), E = await treeMulti(vals, ['4']);
    const tI = vals.map(v => sum(Object.entries(v).filter(([c]) => c[0] === '3'), ([, x]) => x)), tE = vals.map(v => sum(Object.entries(v).filter(([c]) => c[0] === '4'), ([, x]) => x));
    // Income / Expense Statement — শুধু এক অংশ, নিচে মোট (Net Profit/Loss নয়)
    if (mode === 'inc' || mode === 'exp') {
      const inc = mode === 'inc', rows = inc ? I : E, tot = inc ? tI : tE;
      return { title: inc ? 'Income Statement' : 'Expense Statement', html: treeTable(rows, ['This Period', 'Cumulative'], { nameHead: inc ? 'INCOME' : 'EXPENSES', foot: `<tfoot><tr><td><b>${inc ? 'Total Income :' : 'Total Expense :'}</b></td>${tot.map(v => `<td class="r"><b>${GLFMT(v)}</b></td>`).join('')}</tr></tfoot>` }) };
    }
    const np = tI.map((v, i) => Math.max(0, r2(v - tE[i]))), nl = tI.map((v, i) => Math.max(0, r2(tE[i] - v)));
    // লেজারের নামে ট্যাপ → সেই সময়ের লেজার বিস্তারিত (eKisti INCOME/EXPENDITURE_LEDGER_DETAILS)
    PLSub.f = { ...f };
    const lk = r => `<a class="cb-l" href="javascript:void(0)" onclick="var P=(window.opener&&window.opener.PLSub)?window.opener:(window.parent.PLSub?window.parent:window);var w=window.innerWidth<800||P!==window.opener?null:window.open('','_blank');P.PLSub.show(w,'${r.code}')">${esc(r.name)} [${r.code}]</a>`;
    return { title: 'Statement of Profit & Loss', html: sideBySide('INCOME', 'EXPENSES', ['This Period', 'Cumulative'], I, E, [['Net Profit :', np]], [['Net Loss :', nl]], lk) };
  },
});

// ── ট্রায়াল ব্যালেন্স (Consolidated Trial Balance) ──
async function tbRows(bs, from, upto) {
  const ob = await GLX.before(bs, from), pr = await GLX.range(bs, from, upto), cb = await GLX.upto(bs, upto);
  // eKisti: সব লেজার (শূন্যসহ) দেখায়; ঋণের মুনাফা রিসিভেবল (113) আলাদা গ্রুপ নেই — ঋণের সাথে নিট
  // ঋণ ডেবিট = ঋণ ডেবিট − মুনাফা রিসিভেবল ক্রেডিট (শুধু আসল বিতরণ), ঋণ ক্রেডিট = ঋণ ক্রেডিট − মুনাফা রিসিভেবল ডেবিট (শুধু আসল আদায়)
  const pair = (dr, cr) => { Object.keys({ ...dr, ...cr }).filter(c => c.startsWith('113')).forEach(c => { const lc = '112' + c.slice(3); dr[lc] = r2(num(dr[lc]) - num(cr[c])); cr[lc] = r2(num(cr[lc]) - num(dr[c])); delete dr[c]; delete cr[c]; }); return [dr, cr]; };
  const rows = await treeMulti([...pair(rawMap(ob, 'dr'), rawMap(ob, 'cr')), ...pair(rawMap(pr, 'dr'), rawMap(pr, 'cr')), ...pair(rawMap(cb, 'dr'), rawMap(cb, 'cr'))], ['1', '2', '3', '4'], true);
  return rows.filter(r => !String(r.code).startsWith('113'));
}
ReportPage({
  id: 'rptTrialBalance', title: 'ট্রায়াল ব্যালেন্স', landscape: true, fromDefault: 'month', filters: [F.branch, F.btype, { ...F.from, req: 1 }, { ...F.upto, req: 1 }],
  run: async f => {
    const rows = await tbRows(await GLX.branchesFor(f), f.from, f.upto);
    const lv = (i) => ({ r: 1, f: r => `${r.leaf ? '' : '<b>'}${amt(r.vals[i])}${r.leaf ? '' : '</b>'}` });
    return { title: 'Consolidated Trial Balance Report', html: UI.table([SL, { h: 'Particular', f: r => `<span style="padding-left:${r.depth * 10}px">${r.leaf ? '' : '<b>'}${esc(r.name)} [${r.code}]${r.leaf ? '' : '</b>'}</span>` },
      { g: 'Balance at the beginning', h: 'Debit', ...lv(0) }, { g: 'Balance at the beginning', h: 'Credit', ...lv(1) }, { g: 'During this period', h: 'Debit', ...lv(2) }, { g: 'During this period', h: 'Credit', ...lv(3) }, { g: 'Closing Balance (Cumulative)', h: 'Debit', ...lv(4) }, { g: 'Closing Balance (Cumulative)', h: 'Credit', ...lv(5) }], rows) };
  },
});
ReportPage({
  id: 'rptTrialBalance2', title: 'ট্রায়াল ব্যালেন্স II', fromDefault: 'month', filters: [F.branch, F.btype, { ...F.from, req: 1 }, { ...F.upto, req: 1 }],
  run: async f => {
    const pr = await GLX.range(await GLX.branchesFor(f), f.from, f.upto); const rows = await treeMulti([rawMap(pr, 'dr'), rawMap(pr, 'cr')], ['1', '2', '3', '4']);
    const leaf = rows.filter(r => r.leaf);
    return { title: 'Consolidated Trial Balance Report', html: UI.table([SL, { h: 'Ledger Code', f: r => r.code }, { h: 'Ledger Name', f: r => `${r.leaf ? '' : '<b>'}${esc(r.name)} [${r.code}]${r.leaf ? '' : '</b>'}` }, { h: 'Debit', f: r => amt(r.vals[0]), r: 1 }, { h: 'Credit', f: r => amt(r.vals[1]), r: 1 }], rows) + `<table><tr><td class="r"><b>Total (Leaf) :</b></td><td class="r" style="width:120px"><b>${amt(sum(leaf, r => r.vals[0]))}</b></td><td class="r" style="width:120px"><b>${amt(sum(leaf, r => r.vals[1]))}</b></td></tr></table>` };
  },
});

// ── ক্যাশবুক (Cash & Bank Book Report) ──
// ক্যাশবুকের লেজার লিংক → Cash & Bank Details (eKisti finance-report-cashbanksub)
function takaWords(n) {
  n = Math.round(Number(n) || 0); if (!n) return 'ZERO ONLY';
  const a = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'], t = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  const two = x => x < 20 ? a[x] : t[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
  const three = x => { const h = Math.floor(x / 100), r = x % 100; return (h ? a[h] + ' HUNDRED' : '') + (h && r ? ' AND ' : '') + (r ? two(r) : ''); };
  const parts = []; const neg = n < 0; n = Math.abs(n);
  [[1e9, 'BILLION'], [1e6, 'MILLION'], [1e3, 'THOUSAND']].forEach(([v, w]) => { if (n >= v) { parts.push(three(Math.floor(n / v)) + ' ' + w); n %= v; } });
  if (n) parts.push((parts.length && n < 100 ? 'AND ' : '') + three(n));
  return (neg ? 'MINUS ' : '') + parts.join(parts.length > 1 && !/^AND /.test(parts[parts.length - 1]) ? ', ' : ' ').replace(/, AND /, ' AND ') + ' ONLY';
}
const CashSub = {
  det: {}, meta: {},
  show(w, key) {
    const [date, gl] = key.split('|'); const rows = CashSub.det[key] || [];
    // eKisti এর মতো বিস্তারিত + কে নিয়েছে/দিয়েছে (আইডি, নাম, ভাউচার, ইউজার)
    Data.ledgerMap().then(lm => printHTML('Cash & Bank Details', UI.table([SL, { h: 'Voucher No', f: r => esc(r.vno || '') }, { h: 'ID', f: r => esc(r.id || '') }, { h: 'Name', f: r => r.nm ? `<b>${esc(r.nm)}</b>` : '' }, { h: 'Transaction Details', f: r => esc(r.n) }, { h: 'Credit(Payment)', f: r => r.py ? `<b style="color:#dc2626">${amt(r.py)}</b>` : '0', r: 1, sum: 1, v: r => r.py }, { h: 'Debit(Receive)', f: r => r.rc ? `<b style="color:#15803d">${amt(r.rc)}</b>` : '0', r: 1, sum: 1, v: r => r.rc }, { h: 'Posted By', f: r => esc(r.by || '') }], rows, { totalLabel: 'Total :' }),
      { win: w || undefined, info: [['Reporting Date', date], ['Branch Name', esc(CashSub.meta.branch || '')], ['Branch Address', esc(CashSub.meta.addr || '')], ['Ledger Name', esc(gl + ' ' + ((lm[gl] || {}).name || ''))]] }));
  },
};
window.CashSub = CashSub;
ReportPage({
  id: 'rptCashBook', title: 'ক্যাশবুক (Cash & Bank)', landscape: true, filters: [F.branch, F.btype, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, GRP],
  buttons: [['🖨️ Cash & Bank Statement', 'stmt'], ['🖨️ Debit Voucher', 'dv'], ['🖨️ Credit Voucher', 'cv']],
  run: async (f, mode) => {
    const lm = await Data.ledgerMap(); const bs = await GLX.branchesFor(f);
    const cashCodes = Object.keys(lm).filter(c => isCashGl(lm, c) && lm[c].leaf);
    const vs = []; for (const b of bs) (await Data.vouchers(b, f.from, f.upto)).forEach(v => { if (v.status === 'posted' && v.lines.some(l => cashCodes.includes(l.gl))) vs.push(v); });
    vs.sort((a, b) => (a.date + a.vno).localeCompare(b.date + b.vno));
    if (mode === 'dv' || mode === 'cv') {
      // eKisti: দিনভিত্তিক লেজার সারাংশ — Credit Voucher = নগদে যা এসেছে (কোন খাত থেকে), Debit Voucher = নগদে যা গেছে
      const cr = mode === 'cv'; const agg = {};
      vs.forEach(v => {
        const cashNet = r2(sum(v.lines.filter(l => cashCodes.includes(l.gl)), l => num(l.dr) - num(l.cr))); if (cr ? cashNet <= 0 : cashNet >= 0) return;
        const net = {}; v.lines.filter(l => !cashCodes.includes(l.gl)).forEach(l => { net[l.gl] = r2((net[l.gl] || 0) + num(l.cr) - num(l.dr)); });
        Object.keys(net).filter(c => c.startsWith('113')).forEach(c => { const lc = '112' + c.slice(3); net[lc] = r2((net[lc] || 0) + net[c]); delete net[c]; }); // মুনাফা রিসিভেবল ঋণের সাথে মিলিয়ে শুধু আসল
        Object.entries(net).forEach(([gl, x]) => { const a = cr ? x : -x; if (a > 0.001) { const k = v.date + '|' + gl; agg[k] = r2((agg[k] || 0) + a); } });
      });
      const dates = [...new Set(Object.keys(agg).map(k => k.split('|')[0]))].sort(); let sl = 0, tot = 0;
      const body = dates.map(d => { const rows = Object.entries(agg).filter(([k]) => k.startsWith(d + '|')).map(([k, a]) => ({ gl: k.split('|')[1], a })).sort((x, y) => ((lm[x.gl] || {}).name || '').localeCompare((lm[y.gl] || {}).name || '')); const dt = sum(rows, r => r.a); tot += dt;
        return rows.map(r => `<tr><td class="c">${++sl}</td><td class="c">${fmtD(d)}</td><td>${esc((lm[r.gl] || {}).name || r.gl)}</td><td class="r">${amt(r.a)}</td></tr>`).join('') + `<tr style="background:#f1f5f9;font-weight:600"><td colspan="3" class="r">Date Total (${fmtD(d)}) :</td><td class="r">${amt(dt)}</td></tr>`; }).join('');
      const br = await Data.branch(f.branch); const now = new Date();
      const html = `<div style="text-align:center;margin:4px 0 8px"><div style="font-size:20px;font-weight:800;letter-spacing:1px;border:2px solid #1e293b;display:inline-block;padding:3px 18px;border-radius:4px">${cr ? 'CREDIT VOUCHER' : 'DEBIT VOUCHER'}</div></div>
        <div class="ig"><p><b>Duration : </b>${fmtD(f.from)} - ${fmtD(f.upto)}</p><p><b>Branch Name : </b>${esc((br || {}).name || '')}</p><p><b>Branch Address : </b>${esc((br || {}).address || '')}</p><p><b>Print Date : </b>${fmtD(ymd(now))} ${pad(now.getHours(), 2)}:${pad(now.getMinutes(), 2)}</p></div>
        <table><thead><tr><th style="width:8%">ক্রমিক নং</th><th style="width:18%">Voucher Date</th><th style="width:54%;text-align:left">Account Name</th><th style="width:20%" class="r">${cr ? 'Credit' : 'Debit'}</th></tr></thead><tbody>${body || '<tr><td colspan="4" class="c">কোনো লেনদেন নেই</td></tr>'}</tbody>
        <tfoot><tr><td colspan="3" class="r"><b>Total :</b></td><td class="r"><b>${amt(tot)}</b></td></tr></tfoot></table>
        <p style="margin-top:8px"><b>Total (In Taka): </b>${esc(takaWords(tot))}</p>`;
      return { title: cr ? 'Credit Voucher' : 'Debit Voucher', info: [], html };
    }
    const ob = await GLX.before(bs, f.from);
    let cash = sum(cashCodes.filter(c => !isBankGl(c)), c => GLX.nat(c, ob[c])), bank = sum(cashCodes.filter(isBankGl), c => GLX.nat(c, ob[c]));
    const oCash = cash, oBank = bank;
    const rows = [];
    vs.forEach(v => {
      const cl = v.lines.filter(l => cashCodes.includes(l.gl)); const other = v.lines.filter(l => !cashCodes.includes(l.gl));
      const part = [...new Set(other.map(l => glName(lm, l.gl)))].join(', ') || esc(v.narration);
      const rcC = sum(cl.filter(l => !isBankGl(l.gl)), l => l.dr), rcB = sum(cl.filter(l => isBankGl(l.gl)), l => l.dr), pyC = sum(cl.filter(l => !isBankGl(l.gl)), l => l.cr), pyB = sum(cl.filter(l => isBankGl(l.gl)), l => l.cr);
      cash = r2(cash + rcC - pyC); bank = r2(bank + rcB - pyB);
      rows.push({ date: v.date, part: part + `<div class="mini">${esc(v.narration)}</div>`, rcC, rcB, pyC, pyB, bC: cash, bB: bank });
    });
    if (mode === 'stmt') {
      // eKisti "Cash & Bank Ledger Statement": প্রতিটি নগদ/ব্যাংক এন্ট্রি আলাদা লাইনে (ঋণ আদায় = Profit + Investment দুই লাইন), পোস্টিং সময় অনুযায়ী
      const aix = {}, mix = {}; for (const b of bs) { try { Object.assign(aix, await Data.accIdx(b)); Object.assign(mix, await Data.memberIdx(b)); } catch (e) {} }
      const enm = {}; try { (await Data.employees('')).forEach(e => { enm['E' + e.empId] = e.name; }); } catch (e) {}
      const memOf = (acc, v) => (acc && (aix[acc] || [])[0]) || (v.ref && v.ref.memberId) || '';
      const nmOf = (acc, mem) => ((aix[acc] || [])[5]) || (mix[mem] || [])[0] || enm[mem] || '';
      const tsec = v => (v.on && (v.on.seconds || (v.on.toDate && v.on.toDate().getTime() / 1000))) || 0;
      const tStr = v => { const s0 = tsec(v); if (!s0) return fmtD(v.date); const d = new Date(s0 * 1000); let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return fmtD(v.date) + ' ' + String(h).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + ap; };
      const out = [];
      [...vs].sort((a, b) => tsec(a) - tsec(b) || (a.vno || '').localeCompare(b.vno || '')).forEach(v => {
        const cl = v.lines.filter(l => cashCodes.includes(l.gl)); if (!cl.length) return; const cgl = cl[0].gl;
        const net = {}, accOf = {};
        v.lines.filter(l => !cashCodes.includes(l.gl)).forEach(l => { net[l.gl] = r2((net[l.gl] || 0) + num(l.cr) - num(l.dr)); if (l.accNo && !accOf[l.gl]) accOf[l.gl] = l.accNo; });
        Object.keys(net).filter(c => c.startsWith('113')).forEach(c => { const lc = '112' + c.slice(3); net[lc] = r2((net[lc] || 0) + net[c]); delete net[c]; });
        const keys = Object.keys(net).filter(g => Math.abs(net[g]) > 0.001).sort((a, b) => (a.startsWith('31') ? 0 : 1) - (b.startsWith('31') ? 0 : 1)); // eKisti: Profit আগে, তারপর Investment
        keys.forEach(g => {
          const n = net[g], acc = accOf[g] || accOf[Object.keys(accOf)[0]] || '', mem = memOf(acc, v), nm = nmOf(acc, mem), L = (lm[g] || {}).name || g;
          let d;
          if (g.startsWith('31') && mem) d = 'Profit Posting Member ID : ' + mem;
          else if (g.startsWith('112')) d = n > 0 ? 'Investment Posting Member ID : ' + mem : 'Loan Disbursement Member ID : ' + mem;
          else if (/^E\d/.test(mem)) d = (n > 0 ? 'Employee Salary Receive ' : 'Employee Salary Payment ') + nm;
          else if (g.startsWith('21') && acc) d = n > 0 ? 'Receive ' + acc + ' ' + nm : 'Payment Deposit ID ' + acc;
          else if (g.startsWith('32') && mem) d = L + ' for Member : ' + mem;
          else if (g.startsWith('4')) d = 'Expense Entry ' + L;
          else d = v.narration || L;
          if (mem && nm && !/^E\d/.test(mem) && !d.includes(nm)) d += ' — ' + nm; // কার নামে, তা সবসময় দেখাবে
          out.push({ c: cgl, date: v.date, d, by: v.byName || '', t: tStr(v), cr: n < 0 ? -n : 0, dr: n > 0 ? n : 0 });
        });
      });
      const z = x => x ? amt(x) : '0';
      return { title: 'Cash & Bank Ledger Statement Report', info: [['Reporting Date', `${fmtD(f.from)} - ${fmtD(f.upto)}`], ['Branch Name', esc((await Data.branch(f.branch) || {}).name || '')], ['Branch Address', esc((await Data.branch(f.branch) || {}).address || '')]],
        html: UI.table([SL, { h: 'Ledger Code', f: r => r.c }, { h: 'Ledger Name', f: r => esc((lm[r.c] || {}).name || r.c) }, { h: 'Date', f: r => fmtD(r.date) }, { h: 'Transaction Details', f: r => esc(r.d) }, { h: 'Posting User', f: r => esc(r.by) }, { h: 'Posting Time', f: r => r.t }, { h: 'Credit', f: r => r.cr ? `<b style="color:#dc2626">${amt(r.cr)}</b>` : '0', r: 1, sum: 1, v: r => r.cr }, { h: 'Debit', f: r => r.dr ? `<b style="color:#15803d">${amt(r.dr)}</b>` : '0', r: 1, sum: 1, v: r => r.dr }], out, { totalLabel: 'Total :' }) + '<div class="mini" style="margin-top:8px"><b>Accounting Rule</b><br>Debit = Assets ↑, Expenses ↑<br>Credit = Liabilities ↑, Equity ↑, Income ↑</div>' };
    }
    if (f.grp === 'ledger' || f.grp === 'date') {
      // লেজার/তারিখ অনুযায়ী একত্র — ব্যালেন্স চলমান
      const g = {}; let c0 = oCash, b0 = oBank;
      vs.forEach(v => { const cl = v.lines.filter(l => cashCodes.includes(l.gl)); const other = v.lines.filter(l => !cashCodes.includes(l.gl));
        const k = f.grp === 'date' ? v.date : (other[0] ? other[0].gl : 'other');
        const x = g[k] = g[k] || { k, rcC: 0, rcB: 0, pyC: 0, pyB: 0 };
        x.rcC += sum(cl.filter(l => !isBankGl(l.gl)), l => l.dr); x.rcB += sum(cl.filter(l => isBankGl(l.gl)), l => l.dr); x.pyC += sum(cl.filter(l => !isBankGl(l.gl)), l => l.cr); x.pyB += sum(cl.filter(l => isBankGl(l.gl)), l => l.cr); });
      const gr = Object.values(g).sort((a, b) => String(a.k).localeCompare(String(b.k))).map(x => { c0 = r2(c0 + x.rcC - x.pyC); b0 = r2(b0 + x.rcB - x.pyB); return { ...x, bC: c0, bB: b0 }; });
      const lab = r => f.grp === 'date' ? fmtD(r.k) : glName(lm, r.k);
      return { title: 'Cash & Bank Book Report (' + (f.grp === 'date' ? 'Date' : 'Ledger') + ' Wise)', info: [['রিপোর্ট তারিখ', `${fmtD(f.from)} - ${fmtD(f.upto)}`], ['ওপেনিং হাতে নগদ', amt(oCash)], ['ব্যাংক ওপেনিং', amt(oBank)]],
        html: UI.table([SL, { h: f.grp === 'date' ? 'Date' : 'Ledger', f: lab }, { g: 'Receipt (Debit)', h: 'Cash', f: r => amt(r.rcC), r: 1, sum: 1, v: r => r.rcC }, { g: 'Receipt (Debit)', h: 'Bank', f: r => amt(r.rcB), r: 1, sum: 1, v: r => r.rcB }, { g: 'Payment (Credit)', h: 'Cash', f: r => amt(r.pyC), r: 1, sum: 1, v: r => r.pyC }, { g: 'Payment (Credit)', h: 'Bank', f: r => amt(r.pyB), r: 1, sum: 1, v: r => r.pyB }].concat(f.grp === 'date' ? [{ g: 'Balance', h: 'Cash', f: r => amt(r.bC), r: 1 }, { g: 'Balance', h: 'Bank', f: r => amt(r.bB), r: 1 }] : []), gr) };
    }
    // eKisti হুবহু: তারিখ + বিপরীত লেজার অনুযায়ী সারি; লেজারের নামে ট্যাপ করলে সেই দিনের বিস্তারিত (Cash & Bank Details)
    const br = await Data.branch(f.branch) || {};
    const agg = {}; CashSub.det = {};
    const aix = {}; for (const b of bs) { try { Object.assign(aix, await Data.accIdx(b)); } catch (e) {} }
    const mix = {}; for (const b of bs) { try { Object.assign(mix, await Data.memberIdx(b)); } catch (e) {} }
    const enm = {}; try { (await Data.employees('')).forEach(e => { enm['E' + e.empId] = e.name; }); } catch (e) {}
    const whoName = (acc, mem, v) => { const r = aix[acc]; return (r && r[5]) || (mix[mem] || [])[0] || enm[mem] || (v.ref && v.ref.memberId && ((mix[v.ref.memberId] || [])[0] || enm[v.ref.memberId])) || v.payer || v.payee || ''; };
    vs.forEach(v => {
      const cl = v.lines.filter(l => cashCodes.includes(l.gl)); const other = v.lines.filter(l => !cashCodes.includes(l.gl));
      const bankSide = cl.length && cl.every(l => isBankGl(l.gl));
      const net = {}; let last = null;
      if (!other.length) cl.forEach(l => { net[l.gl] = (net[l.gl] || 0) + num(l.dr) - num(l.cr); });
      const loanGl = (other.find(l => String(l.gl).startsWith('112')) || {}).gl;
      other.forEach(l => {
        const amtN = num(l.cr) - num(l.dr);
        if (loanGl && String(l.gl).startsWith('113')) net[loanGl] = (net[loanGl] || 0) + amtN; // মুনাফা প্রাপ্য (Profit Receivable) ঋণ লেজারের সাথে সমন্বয় (eKisti)
        else if (/Adjustment/i.test(l.memo || '') && last) net[last] = (net[last] || 0) + amtN; // মুনাফা সমন্বয় ঋণ লেজার থেকে বাদ (eKisti)
        else { net[l.gl] = (net[l.gl] || 0) + amtN; if (num(l.cr)) last = l.gl; }
      });
      Object.entries(net).forEach(([gl, n]) => {
        n = r2(n); if (!n) return;
        const k = v.date + '|' + gl; const x = agg[k] = agg[k] || { date: v.date, gl, rcC: 0, rcB: 0, pyC: 0, pyB: 0 };
        const rc = n > 0 ? n : 0, py = n < 0 ? -n : 0;
        if (bankSide) { x.rcB += rc; x.pyB += py; } else { x.rcC += rc; x.pyC += py; }
        // eKisti এর মতো বিবরণ: Loan Inst Receive <সদস্য> <হিসাব> ইত্যাদি
        const ln = v.lines.find(l => l.gl === gl && l.accNo) || {}; const acc = ln.accNo || ''; const mem = acc ? ((aix[acc] || [])[0] || acc.slice(0, -2)) : '';
        let nt = v.narration || '';
        if (acc) {
          if (gl.startsWith('112')) nt = (rc ? 'Loan Inst Receive ' : 'Loan Disbursement ') + mem + ' ' + acc;
          else if (gl.startsWith('31')) nt = 'Loan Inst Profit Receive ' + mem + ' ' + acc;
          else if (/^E\d/.test(mem)) nt = rc ? 'Employee Salary Receive' : 'Employee Salary Payment';
          else if (gl.startsWith('21')) nt = rc ? 'Deposit Inst Receive ' + mem : 'Payment Deposit ID ' + acc;
        }
        (CashSub.det[k] = CashSub.det[k] || []).push({ n: nt, rc, py, vno: v.vno || '', id: mem || (v.ref && v.ref.memberId) || '', nm: whoName(acc, mem, v), by: v.byName || '' });
      });
    });
    const eRows = Object.values(agg).sort((a, b) => (a.date + a.gl).localeCompare(b.date + b.gl));
    let c1 = oCash, b1 = oBank;
    eRows.forEach(x => { ['rcC', 'rcB', 'pyC', 'pyB'].forEach(k => x[k] = r2(x[k])); c1 = r2(c1 + x.rcC - x.pyC); b1 = r2(b1 + x.rcB - x.pyB); x.bC = c1; x.bB = b1; });
    CashSub.meta = { branch: br.name || '', addr: br.address || '' };
    const tR = sum(eRows, r => r.rcC + r.rcB), tP = sum(eRows, r => r.pyC + r.pyB);
    const info = [['রিপোর্ট তারিখ', `${fmtD(f.from)} - ${fmtD(f.upto)}`], ['ওপেনিং হাতে নগদ', amt(oCash)], ['মোট ওপেনিং টাকা', amt(oCash + oBank)], ['ব্যাংক ওপেনিং', amt(oBank)], ['শাখা', esc(br.name || '')], ['আজকের মোট গ্রহন', amt(tR)], ['আজকের উদৃত্ত হিসাব', amt(tR - tP)], ['আজকের মোট প্রদান', amt(tP)], ['Branch Address', esc(br.address || '')], ['Closing Cash', amt(c1)], ['Closing Balance', amt(c1 + b1)], ['Closing Bank', amt(b1)]];
    const foot = `<tfoot><tr><td colspan="3" class="r"><b>Total During This Period :</b></td>${[sum(eRows, r => r.rcC), sum(eRows, r => r.rcB), sum(eRows, r => r.pyC), sum(eRows, r => r.pyB), c1, b1].map(v => `<td class="r"><b>${amt(v)}</b></td>`).join('')}</tr><tr><td colspan="3" class="r"><b>Closing Total :</b></td>${[oCash + sum(eRows, r => r.rcC), oBank + sum(eRows, r => r.rcB), sum(eRows, r => r.pyC), sum(eRows, r => r.pyB), c1, b1].map(v => `<td class="r"><b>${amt(v)}</b></td>`).join('')}</tr></tfoot>`;
    const lnk = (r, txt) => { const k = esc(r.date + '|' + r.gl); return `<a class="cb-l" href="javascript:void(0)" onclick="var P=(window.opener&&window.opener.CashSub)?window.opener:(window.parent.CashSub?window.parent:window);var w=window.innerWidth<800||P!==window.opener?null:window.open('','_blank');P.CashSub.show(w,'${k}')">${txt}</a>`; };
    const link = r => lnk(r, esc((lm[r.gl] || {}).name || r.gl) + ' [' + r.gl + ']');
    const al = (r, v) => v ? lnk(r, amt(v)) : amt(v); // টাকার অঙ্কে ট্যাপ করলেও বিস্তারিত (কার নামে) দেখাবে
    const tbl = UI.table([SL, { h: 'Date', f: r => fmtD(r.date) }, { h: 'Particular', f: link }, { g: 'Receipt (Debit)', h: 'Cash', f: r => al(r, r.rcC), r: 1 }, { g: 'Receipt (Debit)', h: 'Bank', f: r => al(r, r.rcB), r: 1 }, { g: 'Payment (Credit)', h: 'Cash', f: r => al(r, r.pyC), r: 1 }, { g: 'Payment (Credit)', h: 'Bank', f: r => al(r, r.pyB), r: 1 }, { g: 'Balance', h: 'Cash', f: r => amt(r.bC), r: 1 }, { g: 'Balance', h: 'Bank', f: r => amt(r.bB), r: 1 }], eRows).replace('</table></div>', foot + '</table></div>');
    return { title: 'Cash & Bank Book Report', info, html: tbl };
  },
});

// ── Back Date / Cancel Transaction ──
const vRows = async (f, flt) => (await Data.vouchers(f.branch, f.from, f.upto)).filter(flt).filter(v => (!f.user || sameUser(v.by, f.user))).sort((a, b) => (a.date + a.vno).localeCompare(b.date + b.vno));
const userFilter = { k: 'user', l: 'User Name', t: 'select', opts: [['', '------------']] };
const fillUsers = async (el, f) => { const us = (await db.collection('users').get()).docs.map(d => ({ id: d.id, ...d.data() })); UI.fill(UI.el(f, 'user'), us, u => u.id, u => u.userId || u.email, '------------'); };
async function vName(f) { const aidx = await Data.accIdx(f.branch); const mem = await Data.memberIdx(f.branch); return v => { const a = (v.accs || [])[0]; const r = aidx[a]; return esc(r ? (r[5] || (mem[r[0]] || [])[0] || '') : ((v.ref && v.ref.memberId && (mem[v.ref.memberId] || [])[0]) || v.payer || '')); }; }
const vCash = (v, side) => sum(v.lines.filter(l => String(l.gl).startsWith('111')), l => l[side]) || (side === 'dr' ? 0 : 0);
ReportPage({
  id: 'rptBackDate', title: 'Back Date Transaction', landscape: true, fromDefault: 'month', filters: [F.branch, F.samity, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, userFilter], init: fillUsers,
  run: async f => { const nm = await vName(f); return { title: 'Back Date Transaction Report', html: UI.table([SL, { h: 'Business Date', f: v => fmtD(v.businessDate) }, { h: 'Transaction Date', f: v => fmtD(v.date) }, { h: 'Name', f: nm }, { h: 'Transaction Details', f: v => esc(v.narration) }, { h: 'Doc Number', f: v => esc(v.docNo || '') }, { h: 'Receive Amount', f: v => amt(vCash(v, 'dr')), r: 1, sum: 1, v: v => vCash(v, 'dr') }, { h: 'Payment Amount', f: v => amt(vCash(v, 'cr')), r: 1, sum: 1, v: v => vCash(v, 'cr') }, { h: 'Posting User', f: v => esc(v.byName || '') }, { h: 'Posting Time', f: v => tsStr(v.on) }], await vRows(f, v => v.businessDate && v.date < v.businessDate)) }; },
});
ReportPage({
  id: 'rptCancelList', title: 'Transaction Cancel List', landscape: true, fromDefault: 'month', filters: [F.branch, F.samity, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, userFilter], init: fillUsers,
  run: async f => { const nm = await vName(f); return { title: 'Cancel Transaction Report', html: UI.table([SL, { h: 'Business Date', f: v => fmtD(v.businessDate) }, { h: 'Transaction Date', f: v => fmtD(v.date) }, { h: 'Name', f: nm }, { h: 'Transaction Details', f: v => esc(v.narration) + (v.cancelReason ? '<div class="mini">কারণ: ' + esc(v.cancelReason) + '</div>' : '') }, { h: 'Doc Number', f: v => esc(v.docNo || '') }, { h: 'Batch NO', f: v => v.vno }, { h: 'Receive Amount', f: v => amt(vCash(v, 'dr')), r: 1, sum: 1, v: v => vCash(v, 'dr') }, { h: 'Payment Amount', f: v => amt(vCash(v, 'cr')), r: 1, sum: 1, v: v => vCash(v, 'cr') }, { h: 'Posting User', f: v => esc(v.byName || '') }, { h: 'Posting Time', f: v => tsStr(v.on) }, { h: 'Cancel User', f: v => esc(v.cancelBy || '') }, { h: 'Cancel Time', f: v => tsStr(v.cancelOn) }], await vRows(f, v => v.status === 'cancelled')) }; },
});
