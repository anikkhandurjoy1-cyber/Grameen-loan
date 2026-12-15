// ═══════════════════════════════════════════════════════════════
// ব্যালেন্স রিপোর্ট — eKisti এর হুবহু কলাম
// ═══════════════════════════════════════════════════════════════

// ─── সদস্য পাসবুক (Member Passbook) ───
ReportPage({
  id: 'rptPassbook', title: 'সদস্য পাসবুক',
  filters: [F.branch, { ...F.member, req: 1 }, { k: 'dacc', l: 'Deposit Account', t: 'select' }, { k: 'lacc', l: 'Loan Account', t: 'select' }, F.from, F.upto, { k: 'alld', l: 'All Date', t: 'select', opts: [['yes', 'Yes'], ['no', 'No']] }, { k: 'ast', l: 'Account Status', t: 'select', opts: [['active', 'Active'], ['closed', 'Closed'], ['all', 'All Account']] }],
  init: async (el, f) => {
    const load = async () => {
      const ast = UI.el(f, 'ast').value;   // পুরনো (ক্লোজড) ঋণ/হিসাব শুধু Account Status = Closed/All দিলে
      const mid = UI.el(f, 'member').dataset.val; const list = (mid ? await Data.accountsOf(UI.el(f, 'branch').value, mid) : []).filter(a => a.status !== 'cancelled' && (ast === 'all' || (ast === 'closed' ? a.status === 'closed' : a.status !== 'closed')));
      UI.fill(UI.el(f, 'dacc'), list.filter(a => a.kind !== 'loan'), a => a.accNo, a => a.accNo + ' - ' + typeName(a.kind, a.type), '— সব —');
      UI.fill(UI.el(f, 'lacc'), list.filter(a => a.kind === 'loan'), a => a.accNo, a => a.accNo + ' - ' + typeName(a.kind, a.type), '— সব —');
    };
    UI.el(f, 'member').addEventListener('picked', load); UI.el(f, 'ast').addEventListener('change', load);
    const p = App._params || {}; if (p.member) { const m = UI.el(f, 'member'); m.value = p.member; m.dispatchEvent(new Event('change')); }
  },
  run: async f => {
    const m = await Data.member(f.member); if (!m) fail('সদস্য পাওয়া যায়নি');
    let accs = (await Data.accountsOf(f.branch, f.member)).filter(a => a.status !== 'cancelled' && (f.ast === 'all' || (f.ast === 'closed' ? a.status === 'closed' : a.status !== 'closed')));
    if (f.dacc || f.lacc) accs = accs.filter(a => a.accNo === f.dacc || a.accNo === f.lacc);
    // eKisti এর ক্রম: শেয়ার → সাধারণ সঞ্চয় → অন্যান্য সঞ্চয় → ডিপিএস → এফডিআর → ঋণ (এক টানা, একই পাতায়)
    const ORD = a => a.kind === 'share' ? 0 : a.kind === 'loan' ? 9 : (() => { const b = typeof BUCKET === 'function' ? BUCKET(a.kind, a.type) : ''; return b === 'GS' ? 1 : b === 'SS' ? 2 : b === 'DPS' ? 3 : b === 'FDR' ? 4 : 5; })();
    accs.sort((x, y) => ORD(x) - ORD(y) || String(x.openDate || '').localeCompare(String(y.openDate || '')) || String(x.accNo).localeCompare(String(y.accNo)));
    const from = f.alld === 'no' ? f.from : '2000-01-01', upto = f.alld === 'no' ? f.upto : '2999-12-31';
    const sam = await Data.samity(m.samity);
    let html = `<div class="pb-sec pb-mem"><div class="pb-bar"><span>👤 Member Details</span><span>${esc(m.memberId)}</span></div>` + UI.info([['Member ID', esc(m.memberId)], ['Member Name', esc(m.name)], ['Father Name', esc(m.father || m.spouse || '')], ['Phone Number', esc(m.mobile || '')], ['Samity Name', esc((m.samity || '').slice(-4) + '-' + ((sam || {}).name || '').replace(/\s+/g, ' ').replace(/\(\s*/g, '( ').replace(/\s*\)/g, ' )'))], ['Present Address', esc(m.presentAddr || '')], ['Permanent Address', esc(m.permAddr || '')], ['Admission Date', fmtD(m.joinDate)]]);
    html += '</div>';
    html += (await Promise.all(accs.map(a => passbookAccHTML(a.accNo, from, upto)))).join(''); // সমান্তরালে
    return { title: 'Member Passbook', info: [], noSig: true, addr: true, html };
  },
});

// eKisti পাসবুক: একাউন্টের তথ্য ব্লক + ক্রমিক নং | Date | Comments | Deposit Amount | Withdraw Amount | Balance | Posted By
// eKisti পাসবুক — ঋণ: তথ্য ব্লক + Installment Due / Receive (Total, Charge, Due, Todays, Advance, As Of Total) / Todays Due / Loan Balance
async function passbookLoanHTML(a, rows) {
  // eKisti: কিস্তির তারিখ ধরে লাইন (আজ পর্যন্ত) — আদায় আগে আজকের কিস্তিতে, বাকি থাকলে বকেয়ায়, তারপর অগ্রিম
  const sch = Loan.schedule(a); const tr = num(a.totalRepay); const ia = num(a.instAmount);
  const isMig = t => /Balance Migration/i.test(t.narration || '') || t.tt === 'OPEN_BAL';
  const isOpenPaid = t => t.tt === 'OPEN_PAID' || /Opening Paid/i.test(t.narration || '');
  const all = rows.filter(t => !t.open && !(t.delta > 0 && (isMig(t) || /DISB/i.test(t.tt || '') || /Disburs/i.test(t.narration || ''))));
  const rc = all.filter(t => num(t.delta) < 0);
  const waive = rc.filter(t => /WAIV/i.test(t.tt || ''));
  const recs = []; let si = 0;
  rc.filter(t => !/WAIV/i.test(t.tt || '')).sort((x, y) => (x.date || '').localeCompare(y.date || '')).forEach(t => {
    let v = r2(-num(t.delta));
    if (isOpenPaid(t)) { // মাইগ্রেশনের আগের আদায় — কিস্তির তারিখ অনুযায়ী ভাগ করে দেখানো
      while (v > 0.001 && si < sch.length) { const x = Math.min(v, num(sch[si].amount) || v); recs.push({ date: sch[si].date, amt: r2(x), pen: 0, by: t.byName || '' }); v = r2(v - x); si++; }
      if (v > 0.001) recs.push({ date: t.date, amt: v, pen: 0, by: t.byName || '' });
    } else recs.push({ date: t.date, amt: v, pen: num(t.penalty), by: t.byName || '' });
  });
  // eKisti: Total Paid = মোট পরিশোধ − বর্তমান বাকি (মওকুফ বাদে)। লেনদেনে না থাকা পুরনো আদায় (মাইগ্রেশনের "এ পর্যন্ত আদায়") কিস্তির তারিখে ভাগ করে যোগ
  const wvSum = r2(sum(waive, t => -num(t.delta)));
  if (a.balance != null && tr > 0) { const miss = r2(tr - num(a.balance) - wvSum - sum(recs, x => x.amt));
    if (miss > 0.5) { let v = miss; while (v > 0.001 && si < sch.length) { const x = Math.min(v, num(sch[si].amount) || v); recs.push({ date: sch[si].date, amt: r2(x), pen: 0, by: '' }); v = r2(v - x); si++; } if (v > 0.001) recs.push({ date: a.openDate || today(), amt: v, pen: 0, by: '' }); } }
  recs.sort((x, y) => (x.date || '').localeCompare(y.date || ''));
  // eKisti: কিস্তির তারিখ + আদায়ের তারিখ — আলাদা দিনে আদায় হলে আলাদা লাইন (Installment কলামে তখন শুধু বকেয়া)
  const lim = today(); let arrears = 0, adv = 0, asof = 0; const out = [];
  const sIdx = {}; sch.forEach((s, i) => { sIdx[s.date] = i; });
  const rBy = {}; recs.forEach(x => { (rBy[x.date] = rBy[x.date] || []).push(x); });
  const dates = [...new Set([...sch.map(s => s.date), ...recs.map(x => x.date)])].sort();
  for (const d of dates) {
    const isS = sIdx[d] != null, mine = rBy[d] || [];
    if (d > lim && !mine.length) break;
    const inst = isS ? num(sch[sIdx[d]].amount) : 0, instCol = r2(arrears + inst);
    const used = Math.min(adv, inst); adv = r2(adv - used); const need = r2(inst - used);
    const recv = r2(sum(mine, x => x.amt)), ch = r2(sum(mine, x => x.pen));
    const tod = r2(Math.min(recv, need)); let rem = r2(recv - tod);
    const dueP = r2(Math.min(rem, arrears)); arrears = r2(arrears - dueP); rem = r2(rem - dueP);
    adv = r2(adv + rem); arrears = r2(arrears + need - tod); asof = r2(asof + recv);
    out.push({ date: d, inst: instCol, ich: 0, tot: recv, ch, due: dueP, tod, adv, asof, by: mine.length ? mine[mine.length - 1].by : '', tdue: arrears, bal: r2(tr - asof), paidOk: !(instCol > 0.001 && recv < instCol - 0.001 && arrears > 0.001) });
  }
  const paid = r2(sum(recs, x => x.amt));
  const lsn = (await Data.accountsOf(a.branch || App.branch, a.memberId, 'loan')).sort((x, y) => (x.openDate || '').localeCompare(y.openDate || '')).findIndex(x => x.accNo === a.accNo) + 1;
  const pen = r2(sum(recs, x => x.pen));
  const info = [['Loan Amount', amt(a.principal)], ['Profit Rate', n2(a.rate)], ['Total Installment', esc(a.n || sch.length)], ['Installment Frequency', esc(FREQ_EN[a.freq] || a.freq || '')],
    ['Total Paid Amount', `<b class="pb-ok">${amt(paid)}</b>`], ['Total Due Amount', `<b class="pb-bad">${amt(r2(tr - paid - wvSum))}</b>`], ['Opening Date', fmtD(a.openDate)], ['Installment From', fmtD(a.firstDate || (sch[0] || {}).date)],
    ['Total Repayment Amount', amt(tr)], ['Closing Date', fmtD(a.closeDate)], ['Installment Amount', amt(a.instAmount)], ['Installment Expire Date', fmtD((sch[sch.length - 1] || {}).date || a.expDate)],
    ['No of Installment Due', sch.filter(x => x.date <= lim).length], ['No of Installment Payment', ia ? Math.floor(r2(paid / ia) + 1e-9) : 0], ['Loan Serial Number', lsn || 1], ['Loan Purpose', esc(/migration/i.test(a.purposeName || '') ? (a.purpose && !/migration/i.test(a.purpose) ? a.purpose : '') : (a.purposeName || a.purpose || ''))],
    ['Down Payment', amt(a.downPay || 0)], ['Total Waiver', amt(sum(waive, t => -num(t.delta)))], ['Principal Waiver', amt(sum(waive, t => num(t.principal)))], ['Profit Waiver', amt(sum(waive, t => num(t.profit)))],
    ['Total Penalty', amt(pen)], ['Penalty Waiver', amt(0)], ['Penalty Payment', amt(pen)], ['Penalty Due', num(a.penDue) > 0 ? `<b style="color:#dc2626">${amt(num(a.penDue))}</b>` : amt(0)]];
  const th = `<thead><tr><th rowspan="2">ক্রমিক নং</th><th rowspan="2">Date</th><th colspan="2">Installment Due</th><th colspan="7">Receive</th><th rowspan="2">Todays Due</th><th rowspan="2">Loan Balance</th></tr><tr><th>Installment</th><th>Charge</th><th>Total</th><th>Charge</th><th>Due</th><th>Todays</th><th>Advance</th><th>As Of Total</th><th>Posted By</th></tr></thead>`;
  const tb = out.map((r, i) => `<tr><td class="c">${i + 1}</td><td class="c">${fmtD(r.date)}</td><td class="r">${!r.paidOk ? `<span style="color:#dc2626">${amt(r.inst)}</span>` : amt(r.inst)}</td><td class="r">${amt(r.ich)}</td><td class="r">${r.tot ? `<b class="pb-ok">${amt(r.tot)}</b>` : amt(r.tot)}</td><td class="r">${amt(r.ch)}</td><td class="r">${amt(r.due)}</td><td class="r">${amt(r.tod)}</td><td class="r">${amt(r.adv)}</td><td class="r">${amt(r.asof)}</td><td class="c">${esc(r.by)}</td><td class="r">${r.tdue > 0.001 ? `<b style="color:#dc2626">${amt(r.tdue)}</b>` : amt(r.tdue)}</td><td class="r"><b class="pb-bal">${amt(r.bal)}</b></td></tr>`).join('');
  const tT = sum(out, r => r.tot), tD = sum(out, r => r.due), tTod = sum(out, r => r.tod);
  const ft = `<tfoot><tr><td colspan="3"><b>Total :</b></td><td class="r"><b>${amt(0)}</b></td><td class="r"><b>${amt(tT)}</b></td><td class="r"><b>${amt(sum(out, r => r.ch))}</b></td><td class="r"><b>${amt(tD)}</b></td><td class="r"><b>${amt(tTod)}</b></td><td class="r"><b>${amt(r2(tT - tD - tTod))}</b></td></tr></tfoot>`;
  return `<div class="pb-sec pb-loan"><div class="pb-bar"><span>💳 Loan Details</span><span>Account : ${esc(a.accNo)}</span></div>${UI.info(info)}<div class="pb-sub">Installment Details</div><div class="tbl-wrap"><table class="pb-t">${th}<tbody>${tb}</tbody>${ft}</table></div></div>`;
}
async function passbookAccHTML(accNo, from, upto) {
  const { a, isLoan, rows } = await accRows(accNo, from, upto);
  if (isLoan) return passbookLoanHTML(a, rows);
  // eKisti: মাইগ্রেশনের ব্যালেন্স ওপেনিং ব্যালেন্সে, বিবরণ "Deposit Inst Receive <সদস্য>"
  const isMig = t => /Balance Migration|^Opening/i.test(t.narration || '') || t.tt === 'OPEN_BAL';
  if (rows[0] && rows[0].open) { const mg = rows.filter(t => !t.open && isMig(t)); if (mg.length) { rows[0].bal = r2(rows[0].bal + sum(mg, t => num(t.delta))); rows[0].ob = sum(mg, t => num(t.delta)); for (let i = rows.length - 1; i > 0; i--) if (isMig(rows[i])) rows.splice(i, 1); } }
  const last = rows.filter(r => !r.open).slice(-1)[0];
  const dep = t => !t.open && (isLoan ? t.delta < 0 : t.delta > 0);
  const com = t => t.open ? 'Opening Balance' : t.hist ? esc(t.narration) : t.delta > 0 ? (a.kind === 'share' ? 'Share Receive ' : 'Deposit Inst Receive ') + esc(a.memberId || '') : 'Payment Deposit ID ' + esc(a.accNo) + (t.narration && !/^(member|sheet)$/.test(t.narration) ? ' ' + esc(t.narration) : '');
  const info = isLoan
    ? [['Account Type', esc(typeFull(a.kind, a.type))], ['Open Date', fmtD(a.openDate)], ['Loan Amount', amt(a.principal)], ['Total Repay', amt(a.totalRepay)], ['Account Number', esc(a.accNo)], ['Installment', amt(a.instAmount) + ' × ' + (a.n || '') + ' (' + (FREQ_EN[a.freq] || a.freq || '') + ')'], ['Outstanding', amt(a.balance)], ['Last Transaction Date', last ? fmtD(last.date) : ''], ['Profit Rate', n2(a.rate)], ['Expire Date', fmtD(a.expDate)], ['Closing Date', fmtD(a.closeDate)]]
    : [['Account Type', esc(a.kind === 'share' ? 'Share Account' : typeFull(a.kind, a.type).replace(/^\w+ - /, ''))], ['Open Date', fmtD(a.openDate)], ['Account Balance', amt(a.balance)], ['Last Transaction Date', last ? fmtD(last.date) : ''], ['Account Number', esc(a.accNo)], ['Profit Rate', n2(a.rate)], ['Maturity Date', fmtD(a.maturityDate)], ['Closing Date', fmtD(a.closeDate)], ...(num(a.instAmount) > 0 && a.kind !== 'share' ? [['Installment Amount', amt(a.instAmount)]] : [])];
  const cols = [SL, { h: 'Date', f: t => fmtD(t.date) }, { h: 'Comments', f: com },
    { h: isLoan ? 'Installment Amount' : 'Deposit Amount', f: t => t.open ? '0.00' : dep(t) ? `<b class="pb-ok">${amt(Math.abs(t.delta))}</b>` : '0.00', r: 1, v: t => dep(t) ? Math.abs(t.delta) : 0 },
    { h: isLoan ? 'Disburse Amount' : 'Withdraw Amount', f: t => t.open ? '0.00' : !dep(t) ? `<b class="pb-bad">${amt(Math.abs(t.delta))}</b>` : '0.00', r: 1, v: t => !t.open && !dep(t) ? Math.abs(t.delta) : 0 },
    { h: 'Balance', f: t => `<b class="pb-bal">${amt(t.bal)}</b>`, r: 1 }, { h: 'Posted By', f: t => esc(t.byName || '') }];
  const b = a.kind === 'share' ? 'share' : ({ DPS: 'dps', FDR: 'fdr' })[BUCKET(a.kind, a.type)] || 'sav';
  const tl = a.kind === 'share' ? 'Share Account' : typeFull(a.kind, a.type).replace(/^\w+ - /, '');
  return `<div class="pb-sec pb-${b}"><div class="pb-bar"><span>${{ sav: '💰', dps: '📈', fdr: '🏦', share: '🤝' }[b]} ${esc(tl)}</span><span>Account : ${esc(a.accNo)}</span></div>${UI.info(info)}` + UI.table(cols, rows, { cls: 'pb-t' }) + '</div>';
}

// সদস্যভিত্তিক সঞ্চয়/ঋণ ব্যালেন্স (eKisti: সিকিউরিটি, সাধারণ, শেয়ার, ডিপিএস, এফডিআর / মেয়াদী, এককালীন)
function memberBalances(list, date) {
  const by = {};
  list.forEach(s => {
    const r = by[s.m] = by[s.m] || { m: s.m, samity: s.samity, SS: 0, GS: 0, Share: 0, DPS: 0, FDR: 0, dep: 0, term: 0, single: 0, loan: 0, od: 0, loanCnt: 0, expired: false };
    if (s.k === 'loan') { if (s.st === 'closed') return; const { st } = R.loanSt(s, date); if (s.fq === 'S' || s.fq === 'C') r.single += st.outstanding; else r.term += st.outstanding; r.loan += st.outstanding; r.od += st.overdue; r.loanCnt++; if (st.expired) r.expired = true; }
    else if (s.k === 'dep' || s.k === 'share') { if (s.st === 'closed') return; const b = BUCKET(s.k, s.t); r[b] += num(s.b); r.dep += num(s.b); }
  });
  return Object.values(by).map(r => ({ ...r, plus: Math.max(0, r2(r.dep - r.loan)), minus: Math.max(0, r2(r.loan - r.dep)) }));
}
const balCols = (Dep, Loan, Mem, labels) => [
  ...[['SS', labels[0]], ['GS', labels[1]], ['Share', labels[2]], ['DPS', labels[3]], ['FDR', labels[4]]].map(([k, h]) => ({ g: Dep, h, f: r => n2(r[k]), r: 1, sum: 1, v: r => r[k] })), { g: Dep, h: labels[5], f: r => n2(r.dep), r: 1, sum: 1, v: r => r.dep },
  { g: Loan, h: labels[6], f: r => n2(r.term), r: 1, sum: 1, v: r => r.term }, { g: Loan, h: labels[7], f: r => n2(r.single), r: 1, sum: 1, v: r => r.single }, { g: Loan, h: labels[8], f: r => n2(r.loan), r: 1, sum: 1, v: r => r.loan },
  { g: Mem, h: labels[9], f: r => n2(r.plus), r: 1, sum: 1, v: r => r.plus }, { g: Mem, h: labels[10], f: r => n2(r.minus), r: 1, sum: 1, v: r => r.minus }];
const BN_LBL = ['সিকিউরিটি', 'সাধারণ', 'শেয়ার', 'ডিপিএস', 'এফডিআর', 'মোট', 'মেয়াদী', 'চলমান', 'মোট', 'প্লাস', 'মাইনাস'];
// eKisti (সমিতি ব্যালেন্স): প্লাস/মাইনাস ০ হলে '0', মোট লাইনে প্লাস/মাইনাস = মোট সঞ্চয় − মোট ঋণ (নিট)
const netPM = cols => { const [p, m] = cols.slice(-2); const z = v => Math.abs(v) < 0.001 ? '0' : n2(v); const net = rows => r2(sum(rows, r => r.dep) - sum(rows, r => r.loan));
  return [...cols.slice(0, -2), { ...p, f: r => z(r.plus), tot: rows => z(Math.max(0, net(rows))) }, { ...m, f: r => z(r.minus), tot: rows => z(Math.max(0, -net(rows))) }]; };
const EN_LBL = ['Security', 'General', 'Share', 'DPS', 'FDR', 'Total', 'Term', 'Continuous', 'Total', 'Plus', 'Minus'];
function groupSum(rows, keyFn) {
  const g = groupBy(rows, r => keyFn(r) || '—');
  return Object.keys(g).sort().map(k => { const o = { k, cnt: g[k].length }; ['SS', 'GS', 'Share', 'DPS', 'FDR', 'dep', 'term', 'single', 'loan', 'od'].forEach(x => o[x] = sum(g[k], r => r[x])); o.plus = Math.max(0, r2(o.dep - o.loan)); o.minus = Math.max(0, r2(o.loan - o.dep)); return o; });
}
const shortSam = (sm, k) => esc((k || '').slice(-4));
const officer = (en, id) => esc((en(id) || '').replace(/^\d+ - /, ''));

// ─── সদস্য ব্যালেন্স (Member Balance Report) ───
ReportPage({
  id: 'rptMemberBalance', title: 'সদস্য ব্যালেন্স রিপোর্ট', landscape: true,
  filters: [F.branch, F.samity, F.employee, F.member, { k: 'bt', l: 'Balance Report Type', t: 'select', opts: [['all', 'All'], ['loan', 'Loan Member Only'], ['sav', 'Saving Member Only'], ['exp', 'Expired Loan Member Only']] }, { ...F.date, l: 'Report Date' }],
  run: async f => {
    const c = await R.snaps(f, f.date); const en = await R.empName();
    const rows = memberBalances(c.list, f.date).filter(r => (Math.abs(r.dep) > 0.001 || Math.abs(r.loan) > 0.001) && (f.bt === 'loan' ? r.loanCnt : f.bt === 'sav' ? !r.loanCnt : f.bt === 'exp' ? r.expired : true)).sort((a, b) => a.m.localeCompare(b.m)); // eKisti: শুধু ব্যালেন্স আছে এমন সদস্য, সদস্য আইডি অনুযায়ী
    return { title: 'Member Balance Report', html: UI.table([SL, { g: 'সমিতি ডিটেল', h: 'কোড', f: r => shortSam(c.sm, r.samity) }, { g: 'সমিতি ডিটেল', h: 'নাম', f: r => esc((c.sm[r.samity] || {}).name || '') }, { g: 'সমিতি ডিটেল', h: 'আফিসার', f: r => officer(en, c.fo(r.samity)) }, { g: 'সদস্য ডিটেল', h: 'আইডি', f: r => r.m }, { g: 'সদস্য ডিটেল', h: 'নাম', f: r => R.name(c.mem, r.m) },
      ...balCols('সঞ্চয়', 'লোন', 'সদস্য ব্যালেন্স', ['সিকিউরিটি', 'সাধারন', 'শেয়ার', 'ডি পি এস', 'এফ ডি আর', 'মোট', 'মেয়াদী', 'এককালীন', 'মোট', 'প্লাস', 'মাইনাস'])], rows, { totalLabel: 'মোট :' }) };
  },
});
ReportPage({
  id: 'rptSamityBalance', title: 'সমিতি ব্যালেন্স রিপোর্ট', landscape: true, filters: [F.branch, F.samity, F.employee, { ...F.date, l: 'Report Date' }],
  run: async f => { const c = await R.snaps(f, f.date); const en = await R.empName(); const rows = groupSum(memberBalances(c.list, f.date), r => r.samity);
    return { title: 'Samity Wise Outstanding Balance Report', html: UI.table([SL, { g: 'সমিতি ডিটেল', h: 'কোড', f: r => shortSam(c.sm, r.k) }, { g: 'সমিতি ডিটেল', h: 'নাম', f: r => esc((c.sm[r.k] || {}).name || '') }, { g: 'সমিতি ডিটেল', h: 'অফিসার', f: r => officer(en, c.fo(r.k)) }, ...netPM(balCols('ডিপোজিট', 'লোন', 'সদস্য ব্যালেন্স', BN_LBL))], rows, { totalLabel: 'মোট :' }) }; },
});
ReportPage({
  id: 'rptEmpBalance', title: 'ফিল্ড অফিসার ভিত্তিক ব্যালেন্স', landscape: true, filters: [F.branch, F.employee, { ...F.date, l: 'Report Date' }],
  run: async f => { const c = await R.snaps(f, f.date); const en = await R.empName(); const rows = groupSum(memberBalances(c.list, f.date), r => c.fo(r.samity));
    return { title: 'Employee Wise Outstanding Balance Report', html: UI.table([SL, { h: 'Officer Name', f: r => r.k === '—' ? '—' : officer(en, r.k) }, ...balCols('Deposit', 'Loan', 'Member Balance', EN_LBL)], rows) }; },
});

// ─── ঋণ ব্যালেন্স (Member / Samity / Employee Wise Loan Balance) ───
const LOAN_FILTER = { k: 'lt', l: 'Loan Type', t: 'select', opts: [['recv', 'Installment Receivable Only'], ['od', 'Installment Overdue Only'], ['rcv', 'Installment Receive Only'], ['exp', 'Expire Accounts Only'], ['closed', 'Closed Accounts Only'], ['active', 'Active Accounts'], ['all', 'All Accounts']] }; // eKisti এর ক্রম, ডিফল্ট Receivable Only
async function loanBalanceRows(f) {
  const c = await R.snaps(f, f.upto);
  const open = {}; (await Hist.snapsAt(f.branch, addDays(f.from, -1), f.samity)).forEach(s => open[s.accNo] = s);
  const ts = (await R.txns(f, f.from, f.upto)).filter(t => t.kind === 'loan');
  const rc = {}; ts.forEach(t => { if (t.dc === 'C' && t.tt !== 'EMI_WAIVE') { const x = rc[t.accNo] = rc[t.accNo] || { a: 0, p: 0, pr: 0 }; x.a += num(t.amount); x.p += num(t.principal); x.pr += num(t.profit); } });
  // eKisti এর মত ভাগ: কিস্তি প্রতি আসল = round(কিস্তি × আসল/মোট পরিশোধ), টাকার ভাগ = কিস্তির সংখ্যা × কিস্তি প্রতি আসল
  const perP = s => r2(num(s.ia) * num(s.pr) / (num(s.tr) || 1));
  const split = (s, v) => { const ia = num(s.ia); const p = ia ? r2(v / ia * perP(s)) : r2(v * num(s.pr) / (num(s.tr) || 1)); return { t: r2(v), p, pr: r2(v - p) }; };
  const balSplit = (s, b) => { b = num(b); if (!b) return { t: 0, p: 0, pr: 0 }; const ia = num(s.ia); if (!ia || !num(s.tr)) return split(s, b); const pp = r2((num(s.tr) - b) / ia * perP(s)); const p = r2(num(s.pr) - pp); return { t: r2(b), p, pr: r2(b - p) }; };
  let rows = c.list.filter(s => s.k === 'loan' && (!f.ltype || s.t === f.ltype) && (!num(f.rate) || num(s.rt) === num(f.rate))).map(s => {
    const { st, l } = R.loanSt(s, f.upto); const o = open[s.accNo];
    const ob = o ? balSplit(s, o.b) : { t: 0, p: 0, pr: 0 };
    const due = split(s, sum(Loan.schedule(l).filter(x => x.date >= f.from && x.date <= f.upto), x => x.amount));
    const g = rc[s.accNo] || { a: 0, p: 0, pr: 0 };
    const pd = split(s, g.a);
    // eKisti: Overdue = এই সময়ের আদায়যোগ্য − আদায় (ঋণাত্মক হলে ০)
    return { s, st, open: ob, due, paid: pd, od: split(s, Math.max(0, r2(due.t - pd.t))), close: balSplit(s, s.b) };
  });
  const flt = { active: x => x.s.st !== 'closed', recv: x => x.s.st !== 'closed' && x.due.t > 0, od: x => x.st.overdue > 0, rcv: x => x.paid.t > 0, exp: x => x.st.expired, closed: x => x.s.st === 'closed', all: () => true }[f.lt || 'recv'];
  rows = rows.filter(flt).sort((a, b) => String(a.s.m).localeCompare(String(b.s.m)) || a.s.accNo.localeCompare(b.s.accNo)); // eKisti: সদস্য আইডি অনুযায়ী
  return { rows, c };
}
const loanBalFilters = extra => [F.branch, LOAN_TYPE_F, F.samity, F.employee, F.member, { ...F.from, req: 1 }, { ...F.upto, req: 1 }, ...extra];
const TPP = (G, key) => [['t', 'Total'], ['p', 'Principal'], ['pr', 'Profit']].map(([k, h]) => ({ g: G, h, f: r => n2(r[key][k]), r: 1, sum: 1, v: r => r[key][k] }));
const LB5 = (dueLabel) => [...TPP('Opening Balance', 'open'), ...TPP(dueLabel, 'due'), ...TPP('Installment Paid', 'paid'), ...TPP('Overdue', 'od'), ...TPP('Closing Balance', 'close')];
const FREQ_EN = { D: 'Daily', W: 'Weekly', M: 'Monthly', F: 'Fortnightly', Q: 'Quarterly', H: 'Half Yearly', Y: 'Yearly', S: 'Single', C: 'At Maturity' };
ReportPage({
  id: 'rptMemLoanBalance', title: 'সদস্য ঋণ ব্যালেন্স', landscape: true, fromDefault: 'month', filters: loanBalFilters([LOAN_FILTER, { k: 'rate', l: 'Profit Rate', t: 'number' }]),
  run: async f => { const { rows, c } = await loanBalanceRows(f);
    return { title: 'Member Loan Balance', html: UI.table([SL, { g: 'Member Details', h: 'ID', f: x => x.s.m }, { g: 'Member Details', h: 'Name', f: x => R.name(c.mem, x.s.m) }, { h: 'Phone', f: x => R.mobile(c.mem, x.s.m) }, { h: 'AC', f: x => x.s.accNo }, { h: 'Inst Amount', f: x => n2(x.s.ia), r: 1 }, { h: 'Inst Freq', f: x => FREQ_EN[x.s.fq] || x.s.fq }, { h: 'Inst No', f: x => x.st.sch.length, r: 1 }, { h: 'Disb Date', f: x => fmtD(x.s.od) }, { h: 'Loan Amount', f: x => n2(x.s.pr), r: 1, sum: 1, v: x => x.s.pr }, ...LB5('Installment Receivable')], rows) }; },
});
function loanGroupPage(id, title, keyFn, head, ptitle) {
  ReportPage({
    id, title, landscape: true, fromDefault: 'month', filters: loanBalFilters(id === 'rptEmpLoanBalance' ? [LOAN_FILTER] : []),
    run: async f => {
      const { rows, c } = await loanBalanceRows({ ...f, lt: f.lt || 'all' }); const en = await R.empName();
      const g = groupBy(rows, x => keyFn(x, c) || '—');
      const out = Object.keys(g).sort().map(k => { const l = g[k]; const o = { k, cnt: l.filter(x => x.s.st !== 'closed').length, ia: sum(l, x => x.s.ia), pr: sum(l, x => x.s.pr) }; ['open', 'due', 'paid', 'od', 'close'].forEach(key => { o[key] = { t: sum(l, x => x[key].t), p: sum(l, x => x[key].p), pr: sum(l, x => x[key].pr) }; }); return o; });
      const first = id === 'rptEmpLoanBalance' ? [{ h: 'Employee Name', f: r => r.k === '—' ? '—' : officer(en, r.k) }, { h: 'Count', f: r => r.cnt, r: 1 }] : [{ h: 'Samity Details', f: r => esc(r.k.slice(-4) + ' - ' + ((c.sm[r.k] || {}).name || '')) }, { h: 'Total Loan', f: r => r.cnt, r: 1 }];
      return { title: ptitle, html: UI.table([SL, ...first, { h: 'Inst Amount', f: r => n2(r.ia), r: 1 }, { h: 'Loan Amount', f: r => n2(r.pr), r: 1, sum: 1, v: r => r.pr }, ...LB5('Installment Due')], out) };
    },
  });
}
loanGroupPage('rptSamityLoanBalance', 'সমিতি ভিত্তিক ঋণ স্থিতি', x => x.s.samity, 'সমিতি', 'Samity Wise Loan Balance');
loanGroupPage('rptEmpLoanBalance', 'ফিল্ড অফিসার ভিত্তিক ঋণ স্থিতি', (x, c) => c.fo(x.s.samity), 'মাঠকর্মী', 'Employee Wise Loan Balance');

// ─── মাস ভিত্তিক সঞ্চয় লেনদেন (Monthly Deposit Account Transaction Report) ───
ReportPage({
  id: 'rptYearlyDep', title: 'মাস ভিত্তিক সঞ্চয় লেনদেন রিপোর্ট', landscape: true,
  filters: [F.branch, F.samity, DEP_TYPE_F, F.employee, F.member, { k: 'year', l: 'Transaction Year', t: 'number', v: new Date().getFullYear() }],
  run: async f => {
    const y = String(parseInt(f.year) || new Date().getFullYear());
    const c = await R.snaps(f, y + '-12-31' < today() ? y + '-12-31' : today());
    const ts = (await R.txns(f, y + '-01-01', y + '-12-31')).filter(t => (t.kind === 'dep' || t.kind === 'share') && (!f.dtype || t.type === f.dtype));
    const by = {}; ts.forEach(t => { const r = by[t.accNo] = by[t.accNo] || {}; const mo = Number(t.date.slice(5, 7)); const k = (t.dc === 'C' ? 'd' : 'w') + mo; r[k] = (r[k] || 0) + num(t.amount); });
    const rows = c.list.filter(s => (s.k === 'dep' || s.k === 'share') && (!f.dtype || s.t === f.dtype) && (by[s.accNo] || s.st !== 'closed')).map(s => { const mo = by[s.accNo] || {}; return { s, mo, dT: sum(MONTHS.map((x, i) => mo['d' + (i + 1)] || 0)), wT: sum(MONTHS.map((x, i) => mo['w' + (i + 1)] || 0)) }; }).sort((a, b) => a.s.samity.localeCompare(b.s.samity) || a.s.accNo.localeCompare(b.s.accNo));
    return { title: 'Monthly Deposit Account Transaction Report', info: [['Reporting Year', y], ['Branch Name', esc((await Data.branch(f.branch) || {}).name || '')], ['Branch Address', esc((await Data.branch(f.branch) || {}).address || '')]],
      html: UI.table([SL, { h: 'ID', f: x => x.s.m }, { h: 'Name', f: x => R.name(c.mem, x.s.m) }, { h: 'Mobile', f: x => R.mobile(c.mem, x.s.m) }, { h: 'AC Type', f: x => esc(typeFull(x.s.k, x.s.t).replace(/^\w+ - /, '')) }, { h: 'Opening', f: x => n2(r2(num(x.s.b) - x.dT + x.wT)), r: 1, sum: 1, v: x => r2(num(x.s.b) - x.dT + x.wT) }, ...MONTHS.flatMap((mn, i) => [{ g: mn, h: 'DEP', f: x => n2(x.mo['d' + (i + 1)]), r: 1, sum: 1, v: x => x.mo['d' + (i + 1)] || 0 }, { g: mn, h: 'WIT', f: x => n2(x.mo['w' + (i + 1)]), r: 1, sum: 1, v: x => x.mo['w' + (i + 1)] || 0 }]), { g: 'Total', h: 'DEP', f: x => n2(x.dT), r: 1, sum: 1, v: x => x.dT }, { g: 'Total', h: 'WIT', f: x => n2(x.wT), r: 1, sum: 1, v: x => x.wT }, { h: 'Closing', f: x => n2(x.s.b), r: 1, sum: 1, v: x => num(x.s.b) }], rows) };
  },
});

// ─── ডিপোজিট লাভ ব্যালেন্স (Member Deposit Profit Report) ───
ReportPage({
  id: 'rptDepProfitBal', title: 'ডিপোজিট লাভ ব্যালেন্স', landscape: true, fromDefault: 'month',
  filters: [F.branch, F.samity, DEP_TYPE_F, F.employee, F.member, { ...F.from, req: 1 }, { ...F.upto, req: 1 }],
  run: async f => {
    const c = await R.snaps(f, f.upto);
    const ts = (await R.txns(f, f.from, f.upto)).filter(t => t.kind === 'dep' && ['PROFIT_POST', 'PROFIT_PAY'].includes(t.tt));
    const by = {}; ts.forEach(t => { const r = by[t.accNo] = by[t.accNo] || { post: 0, pay: 0 }; if (t.tt === 'PROFIT_POST') r.post += num(t.amount); else r.pay += num(t.amount); });
    const rows = c.list.filter(s => s.k === 'dep' && (!f.dtype || s.t === f.dtype) && by[s.accNo]).map(s => ({ s, payable: by[s.accNo].post + by[s.accNo].pay, pay: by[s.accNo].pay + by[s.accNo].post }));
    return { title: 'Member Deposit Profit Report', html: UI.table([SL, { h: 'ID', f: x => x.s.m }, { h: 'Name', f: x => R.name(c.mem, x.s.m) }, { h: 'Account Type', f: x => esc(typeFull('dep', x.s.t).replace(/^\w+ - /, '')) }, { h: 'Account ID', f: x => x.s.accNo }, { h: 'Payable', f: x => n2(x.payable), r: 1, sum: 1, v: x => x.payable }, { h: 'Payment', f: x => n2(x.pay), r: 1, sum: 1, v: x => x.pay }, { h: 'Payment Due', f: x => n2(x.payable - x.pay), r: 1, sum: 1, v: x => x.payable - x.pay }], rows) };
  },
});

// ─── জিরো ট্রানজেকশন (Zero Transaction Report) ───
ReportPage({
  id: 'rptZeroTxn', title: 'জিরো ট্রানজেকশন রিপোর্ট', landscape: true, fromDefault: 'month',
  filters: [F.branch, { k: 'kind', l: 'Account Type', t: 'select', opts: KIND_OPTS }, F.samity, F.employee, F.member, { ...F.from, req: 1 }, { ...F.upto, req: 1 }],
  run: async f => {
    const c = await R.snaps(f, f.upto);
    const has = new Set((await R.txns(f, f.from, f.upto)).map(t => t.accNo));
    const lastT = {}; (await R.txns(f, addDays(f.from, -180), addDays(f.from, -1))).forEach(t => { if (!lastT[t.accNo] || t.date > lastT[t.accNo]) lastT[t.accNo] = t.date; });
    const rows = c.list.filter(s => s.st !== 'closed' && kindMatch(f, s) && !has.has(s.accNo) && (!s.od || s.od < f.from)).sort((a, b) => a.samity.localeCompare(b.samity) || a.accNo.localeCompare(b.accNo));
    return { title: 'Zero Transaction Report', html: UI.table([SL, { g: 'Samity Details', h: 'Code', f: s => shortSam(c.sm, s.samity) }, { g: 'Samity Details', h: 'Name', f: s => esc((c.sm[s.samity] || {}).name || '') }, { g: 'Member Details', h: 'ID', f: s => s.m }, { g: 'Member Details', h: 'Name', f: s => R.name(c.mem, s.m) }, { g: 'Member Details', h: 'Phone', f: s => R.mobile(c.mem, s.m) }, { g: 'Account Details', h: 'AC Type', f: s => s.k === 'share' ? 'Share Accounts' : esc(typeFull(s.k, s.t).replace(/^\w+ - /, '')) }, { g: 'Account Details', h: 'Last Transaction Date', f: s => fmtD(lastT[s.accNo] || '') }, { g: 'Account Details', h: 'Balance', f: s => n2(s.b), r: 1, sum: 1, v: s => s.b }], rows) };
  },
});
