// ═══════════════════════════════════════════════════════════════
// বেতন — সেটআপ, অনুমোদন/বিতরণ, তালিকা, কর্মচারী তালিকা, পে-স্লিপ
// ═══════════════════════════════════════════════════════════════
const SAL = [['basic', 'Basic Salary', '41100001', 1], ['house', 'House Rent', '41100002', 1], ['medical', 'Medical Allowance', '41100003', 1], ['transport', 'Transport Allowance', '41100004', 1], ['intensive', 'Intensive Allowance', '41100007', 1], ['festival', 'Festival Bonus', '41100008', 1], ['pf', 'Provident Fund', '21910002', -1]];
const salCalc = r => { const e = sum(SAL.filter(s => s[3] > 0), s => num(r[s[0]])), d = sum(SAL.filter(s => s[3] < 0), s => num(r[s[0]])); return { earn: r2(e), ded: r2(d), pay: r2(e - d) }; };
const salCash = r => r.cash == null || r.cash === '' ? salCalc(r).pay : num(r.cash);
// eKisti: ID | Name | (Designation — শুধু বিতরণে) | কম্পোনেন্ট | Earnings | Deduction (লাল) | Payment (সবুজ) + Grand Total
const salGrid = (rows, editable, desig) => UI.table([{ h: 'ID', f: r => r.empId }, { h: 'Name', f: r => esc(r.name) }, ...(desig ? [{ h: 'Designation', f: r => esc(r.designation || '') }] : []),
  ...SAL.map(s => ({ h: s[1], f: r => editable ? `<input type="number" class="sal" data-e="${r.empId}" data-k="${s[0]}" value="${num(r[s[0]])}" onclick="this.select()" style="width:90px;text-align:right${s[3] < 0 ? ';color:red' : ''}">` : amt(r[s[0]]), r: 1 })),
  { h: 'Earnings', f: r => `<span class="se" data-e="${r.empId}">${amt(salCalc(r).earn)}</span>`, r: 1, sum: 1, v: r => salCalc(r).earn }, { h: 'Deduction', f: r => `<span class="sd" data-e="${r.empId}" style="color:red">${amt(salCalc(r).ded)}</span>`, r: 1, sum: 1, v: r => salCalc(r).ded }, { h: 'Payment', f: r => `<b class="sp" data-e="${r.empId}" style="color:green">${amt(salCalc(r).pay)}</b>`, r: 1, sum: 1, v: r => salCalc(r).pay }], rows, { cls: 'sheet-table sal-ek', totalLabel: 'Grand Total' });
function salRead(el, rows) { $$('.sal', el).forEach(i => { const r = rows.find(x => x.empId === i.dataset.e); if (r) r[i.dataset.k] = num(i.value); }); return rows; }
function salLive(el, rows) {
  const upd = empId => { const r = rows.find(x => x.empId === empId); const c = salCalc(r); $(`.se[data-e="${r.empId}"]`, el).textContent = amt(c.earn); $(`.sd[data-e="${r.empId}"]`, el).textContent = amt(c.ded); $(`.sp[data-e="${r.empId}"]`, el).textContent = amt(c.pay); };
  $$('.sal', el).forEach(i => i.addEventListener('input', () => { salRead(el, rows); upd(i.dataset.e); }));
}
const DEPTS = ['', 'Administration', 'Accounts', 'Field', 'Management', 'Others'];
async function salEmployees(f) { if (!f.branch) fail('শাখা বাছাই করুন — শুধু সেই শাখার কর্মচারী আসবে'); return (await Data.employees(f.branch)).filter(e => e.status !== 'inactive' && (!f.dept || e.department === f.dept) && (!f.employee || e.empId === f.employee)); }

App.page('salSetup', {
  title: 'কর্মচারী বেতন সেটআপ', icon: '💼',
  render: () => `<div class="report-filter">${UI.grid([F.branch, { k: 'dept', l: 'Department', t: 'select', opts: DEPTS }, F.employee, { k: 'date', l: 'Effective Date', t: 'date', req: 1 }], 4)}<div class="filter-actions">${UI.btn('Search', 'SalSetup.load(this)')}${UI.btn('Submit Salary Setup', 'SalSetup.save(this)', 'btn-success')}</div></div><div class="card ss"></div>`,
  init: async el => { await Pick.branch(el, 'branch'); await Pick.employee(el, 'employee', 'branch', { blank: '— সব —' }); UI.el(el, 'date').value = await businessDate(); },
});
const SalSetup = {
  load(btn) {
    const el = $('#page-salSetup');
    return guard(btn, async () => {
      const f = UI.get(el); const emps = await salEmployees(f);
      const setups = await Promise.all(emps.map(e => db.collection('salarySetup').doc(e.empId).get()));
      el._rows = emps.map((e, i) => ({ empId: e.empId, name: e.name, designation: e.designation, ...(setups[i].exists ? setups[i].data() : {}) }));
      $('.ss', el).innerHTML = salGrid(el._rows, true); salLive(el, el._rows);
    });
  },
  save(btn) {
    const el = $('#page-salSetup');
    return guard(btn, async () => {
      const f = UI.get(el); const rows = salRead(el, el._rows || []); if (!rows.length) fail('আগে Search করুন');
      const b = db.batch(); rows.forEach(r => { const o = { empId: r.empId, branch: f.branch, effective: f.date, updatedBy: App.user.userId }; SAL.forEach(s => o[s[0]] = num(r[s[0]])); b.set(db.collection('salarySetup').doc(r.empId), o, { merge: true }); });
      await b.commit(); toast('✅ ' + rows.length + ' জনের বেতন সেটআপ সংরক্ষণ হয়েছে');
    });
  },
};
App.page('salProcess', {
  title: 'বেতন অনুমোদন/বিতরন', icon: '💵',
  render: () => `<div class="report-filter">${UI.grid([F.branch, { k: 'dept', l: 'Department', t: 'select', opts: DEPTS }, F.employee, { k: 'year', l: 'Salary Year', t: 'number', req: 1 }, { k: 'month', l: 'Month Name', t: 'select', req: 1, opts: MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m]) }, { k: 'from', l: 'From Date', t: 'date', req: 1 }, { k: 'upto', l: 'Upto Date', t: 'date', req: 1 }, { k: 'date', l: 'Posting Date', t: 'date', req: 1 }], 4)}
    <div class="filter-actions">${UI.btn('Search', 'SalProc.load(this)')}${UI.btn('Disbursment Submit', 'SalProc.submit(this)', 'btn-success')}</div></div><div class="card sp"></div>`,
  init: async el => {
    await Pick.branch(el, 'branch'); await Pick.employee(el, 'employee', 'branch', { blank: '— সব —' });
    const bd = await businessDate(); const d = parseD(bd); UI.set(el, { year: d.getFullYear(), month: pad(d.getMonth() + 1, 2), date: bd, from: bd.slice(0, 8) + '01', upto: ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)) });
  },
});
const SalProc = {
  load(btn) {
    const el = $('#page-salProcess');
    return guard(btn, async () => {
      const f = UI.get(el); const emps = await salEmployees(f);
      const posted = (await db.collection('salaryPosts').where('branch', '==', f.branch).get()).docs.map(d => d.data()).filter(p => p.status !== 'cancelled' && p.ym === f.year + '-' + f.month);
      const done = new Set(posted.flatMap(p => p.rows.map(r => r.empId)));
      const setups = await Promise.all(emps.map(e => db.collection('salarySetup').doc(e.empId).get()));
      el._rows = emps.map((e, i) => ({ empId: e.empId, name: e.name, designation: e.designation, ...(setups[i].exists ? setups[i].data() : {}) })).filter(r => !done.has(r.empId));
      $('.sp', el).innerHTML = (done.size ? `<div class="alert alert-info">${done.size} জনের এই মাসের বেতন আগেই বিতরণ হয়েছে (তালিকায় নেই)</div>` : '') + salGrid(el._rows, true, true) + '<div class="mini">💡 Disbursment Submit দিলে পুরো বেতন কর্মীর Employee Salary Account এ জমা হবে — নগদ কাটবে না। টাকা হাতে দেওয়ার সময় "এ্যাকাউন্টস লেনদেন → Employee Salary Payment" দিন, তখন নগদ কাটবে (eKisti এর মতো)।</div>'; salLive(el, el._rows);
    });
  },
  submit(btn) {
    const el = $('#page-salProcess');
    return guard(btn, async () => {
      const f = UI.get(el); const rows = salRead(el, el._rows || []).filter(r => salCalc(r).pay > 0); if (!rows.length) fail('বিতরণযোগ্য বেতন নেই');
      rows.forEach(r => { r.cash = 0; r.toAcc = salCalc(r).pay; });
      const tot = { earn: sum(rows, r => salCalc(r).earn), ded: sum(rows, r => salCalc(r).ded), pay: sum(rows, r => salCalc(r).pay), cash: 0, toAcc: r2(sum(rows, r => r.toAcc)) };
      // পুরো বেতন কর্মীর Employee Salary Account (5002) এ জমা — না থাকলে খুলে নেওয়া; নগদ কাটে না
      if (!confirm(`${rows.length} জনের ${MONTHS[num(f.month) - 1]} ${f.year} বেতন ${tk(tot.pay)} কর্মীর Salary Account এ জমা হবে (নগদ কাটবে না)। চালিয়ে যাবেন?`)) return;
      const parts = []; const emps = (await Data.employees(f.branch));
      for (const r of rows) {
        let acc = (await Data.accountsOf(f.branch, 'E' + r.empId, 'other', '5002')).find(a => a.status !== 'closed');
        if (!acc) { const e = emps.find(x => x.empId === r.empId) || {}; await EmpAccounts.create(r.empId, f.branch, e.name || r.name, e.mobile, e.presentAddr); Cache.drop('aidx_'); acc = (await Data.accountsOf(f.branch, 'E' + r.empId, 'other', '5002')).find(a => a.status !== 'closed'); }
        if (!acc) fail(r.empId + ' - ' + r.name + ' এর Employee Salary Account পাওয়া যায়নি');
        r.salAcc = acc.accNo;
        parts.push(await Tx.credit(await Tx.acc(acc.accNo), r.toAcc, { contraGl: null, tt: 'SALARY_CR', narration: `বেতন ${MONTHS[num(f.month) - 1]} ${f.year}`, skipProfile: true }));
      }
      const lines = SAL.filter(s => s[3] > 0).map(s => ({ gl: s[2], dr: sum(rows, r => num(r[s[0]])) })).concat([{ gl: '21910002', cr: sum(rows, r => num(r.pf)) }]).filter(l => num(l.dr) > 0 || num(l.cr) > 0);
      parts.unshift({ lines, txns: [], accOps: [] });
      const vno = await Tx.post(f.branch, f.date, 'SALARY', `বেতন ${MONTHS[num(f.month) - 1]} ${f.year} (${rows.length} জন)`, parts, { ref: { ym: f.year + '-' + f.month } });
      await db.collection('salaryPosts').add({ branch: f.branch, ym: f.year + '-' + f.month, month: MONTHS[num(f.month) - 1], year: f.year, from: f.from, upto: f.upto, date: f.date, rows: rows.map(r => ({ ...r, ...salCalc(r) })), ...tot, vno, status: 'posted', by: App.user.userId, on: FV.serverTimestamp() });
      toast('✅ বেতন পোস্ট হয়েছে — কর্মীর Salary Account এ জমা (' + vno + ')'); SalProc.load();
    });
  },
};
const SalFilter = [F.branch, { k: 'month', l: 'Month Name', t: 'select', opts: [['', '-----------------'], ...MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m])] }, { ...F.from, req: 1 }, { ...F.upto, req: 1 }];
async function salPosts(f) { return (await db.collection('salaryPosts').where('branch', '==', f.branch).get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(p => (!f.month || p.ym.slice(5) === f.month) && (!f.from || p.date >= f.from) && (!f.upto || p.date <= f.upto)).sort((a, b) => a.date.localeCompare(b.date)); }
ReportPage({
  id: 'salList', title: 'বেতন বিতরণ তালিকা', icon: '📋', ek: 'Search Details', filters: SalFilter,
  run: async f => ({ html: UI.table([{ h: 'Branch Code', f: p => p.branch }, { h: 'Salary Month', f: p => p.month + ' ' + p.year }, { h: 'Posting Date', f: p => fmtD(p.date) }, { h: 'Total Earning', f: p => amt(p.earn), r: 1, sum: 1, v: p => p.status === 'cancelled' ? 0 : p.earn }, { h: 'Total Deduction', f: p => amt(p.ded), r: 1, sum: 1, v: p => p.status === 'cancelled' ? 0 : p.ded }, { h: 'Total Payment', f: p => amt(p.pay), r: 1, sum: 1, v: p => p.status === 'cancelled' ? 0 : p.pay }, { h: 'Cancel By', f: p => p.cancelBy || '' }, { h: 'Cancel On', f: p => tsStr(p.cancelOn) }, { h: 'Posting By', f: p => p.by }, { h: 'Posting On', f: p => tsStr(p.on) }, { h: 'Action', f: p => p.status === 'cancelled' ? 'বাতিল' : `<span class="no-print">${UI.btn('Cancel', `SalCancel('${p.id}',this)`, 'btn-danger btn-sm')}</span>` }], await salPosts(f)) }),
});
async function SalCancel(id, btn) {
  if (!confirm('এই বেতন বিতরণ বাতিল করবেন?')) return;
  return guard(btn, async () => { if (!isBM()) fail('অনুমতি নেই'); const p = (await db.collection('salaryPosts').doc(id).get()).data(); await Eng.cancel(p.vno, 'Salary cancel'); await db.collection('salaryPosts').doc(id).update({ status: 'cancelled', cancelBy: App.user.userId, cancelOn: FV.serverTimestamp() }); toast('বাতিল হয়েছে'); ReportPage.run('salList'); });
}
const salEmpRows = async (f, empId) => (await salPosts(f)).filter(p => p.status !== 'cancelled').flatMap(p => p.rows.filter(r => !empId || r.empId === empId).map(r => ({ ...r, month: p.month + ' ' + p.year, date: p.date, by: p.by, branch: p.branch })));
const salEmpCols = [{ h: 'Branch Code', f: r => r.branch }, { h: 'Employee ID', f: r => r.empId }, { h: 'Employee Name', f: r => esc(r.name) }, { h: 'Salary Month', f: r => r.month }, { h: 'Posting Date', f: r => fmtD(r.date) }, { h: 'Total Earning', f: r => amt(r.earn), r: 1, sum: 1, v: r => r.earn }, { h: 'Total Deduction', f: r => amt(r.ded), r: 1, sum: 1, v: r => r.ded }, { h: 'Total Payment', f: r => amt(r.pay), r: 1, sum: 1, v: r => r.pay }, { h: 'Posting By', f: r => r.by }, { h: 'Action', f: r => `<span class="no-print">${UI.btn('Print', `SalSlip(${esc(JSON.stringify(JSON.stringify(r)))})`, 'btn-info btn-sm')}</span>` }];
ReportPage({ id: 'salEmpList', title: 'বিতরণ কর্মচারী তালিকা', icon: '👥', ek: 'Search Disbursment', filters: [F.branch, { k: 'employee', l: 'Employee Name', t: 'select' }, ...SalFilter.slice(1)], run: async f => ({ landscape: true, html: UI.table(salEmpCols, await salEmpRows(f, f.employee)) }) });
ReportPage({
  id: 'myPayslip', title: 'আমার পেস্লিপ', icon: '🧾', ek: 'Search Disbursment', filters: SalFilter,
  init: async (el, f) => { if (App.user.branch) UI.el(f, 'branch').value = App.user.branch; },
  run: async f => {
    if (!App.user.empId) return { html: '<div class="alert alert-warning">আপনার ইউজারের সাথে কোনো কর্মচারী আইডি যুক্ত নেই।</div>' };
    const rows = await salEmpRows(f, App.user.empId);
    return { html: UI.table(salEmpCols, rows) };
  },
});

// পে-স্লিপ প্রিন্ট
function SalSlip(js) {
  const r = JSON.parse(js);
  printHTML('Pay Slip', `<div style="margin:6px 0"><b>${esc(r.name)}</b> (${esc(r.empId)}) — ${esc(r.month)} • Posting Date: ${fmtD(r.date)}</div>` + UI.table([{ h: 'Component', f: x => x[0] }, { h: 'Amount', f: x => amt(x[1]), r: 1 }], [...SAL.map(s => [s[1] + (s[3] < 0 ? ' (Deduction)' : ''), num(r[s[0]])]), ['Total Earning', r.earn], ['Total Deduction', r.ded], ['Total Payment', r.pay]]));
}

// ── কর্মচারী পেমেন্ট: শাখার কর্মচারীর Salary Account (5002) থেকে নগদ/ব্যাংকে বেতন প্রদান + সাম্প্রতিক লেনদেন ──
App.page('empPay', {
  title: 'কর্মচারী পেমেন্ট', icon: '💸',
  render: () => `<div class="report-filter">${UI.grid([F.branch, { k: 'employee', l: 'Employee Name', t: 'select', req: 1 }, { k: 'date', l: 'Payment Date', t: 'date', req: 1 },
    { k: 'ledger', l: 'Payment Type', t: 'select' }, { k: 'amount', l: 'Payment Amount', t: 'number', req: 1 }, { k: 'narration', l: 'Comments', t: 'text' }], 3)}
    <div class="ep-info"></div>
    <div class="filter-actions">${UI.btn('💸 Payment', 'EmpPay.save(this)', 'btn-success')}</div></div>
    <div class="card"><h3 style="margin:0 0 8px">🕘 সাম্প্রতিক লেনদেন</h3><div class="ep-recent"><div class="mini">লোড হচ্ছে...</div></div></div>`,
  init: async el => {
    await Pick.branch(el, 'branch'); await Pick.employee(el, 'employee', 'branch', { blank: '------------' });
    UI.el(el, 'date').value = await businessDate();
    const lm = await Data.ledgerMap(); UI.fill(UI.el(el, 'ledger'), Object.entries(lm).filter(([c, l]) => isCashGl(lm, c) && l.leaf !== false).map(([c, l]) => ({ c, n: l.name })), x => x.c, x => x.c + ' - ' + x.n);
    if (UI.el(el, 'ledger').querySelector(`option[value="${REF.GL.cash}"]`)) UI.el(el, 'ledger').value = REF.GL.cash;
    UI.el(el, 'employee').addEventListener('change', () => EmpPay.info(el));
    UI.el(el, 'branch').addEventListener('change', () => { $('.ep-info', el).innerHTML = ''; EmpPay.recent(el); });
    EmpPay.recent(el);
  },
});
const EmpPay = {
  async salAcc(branch, empId) { return (await Data.accountsOf(branch, 'E' + empId, 'other', '5002')).find(a => a.status !== 'closed'); },
  async info(el) {
    const f = UI.get(el); const box = $('.ep-info', el); if (!f.employee) { box.innerHTML = ''; return EmpPay.recent(el); }
    const a0 = await EmpPay.salAcc(f.branch, f.employee);
    if (!a0) { box.innerHTML = `<div class="alert alert-warning">এই কর্মচারীর Employee Salary Account নেই — আগে বেতন বিতরণ করুন বা কর্মচারী নিবন্ধনে একাউন্ট খুলুন।</div>`; return EmpPay.recent(el); }
    const a = await Data.account(a0.accNo);
    box.innerHTML = UI.info([['Salary Account', esc(a.accNo)], ['Account Title', esc(a.title || '')], ['Available Balance', `<b style="color:${num(a.balance) > 0 ? 'var(--success,#16a34a)' : '#dc2626'}">${tk(a.balance)}</b>`]]);
    el._acc = a; UI.el(el, 'amount').placeholder = 'সর্বোচ্চ ' + amt(a.balance);
    EmpPay.recent(el);
  },
  async recent(el) {
    const f = UI.get(el); const box = $('.ep-recent', el); if (!f.branch) return;
    const emps = (await Data.employees(f.branch)).filter(e => e.status !== 'inactive' && (!f.employee || e.empId === f.employee));
    const accs = (await Promise.all(emps.map(e => EmpPay.salAcc(f.branch, e.empId)))).filter(Boolean);
    const nm = Object.fromEntries(emps.map(e => ['E' + e.empId, e.empId + ' - ' + e.name]));
    let ts = [];
    for (let i = 0; i < accs.length; i += 10) { const ch = accs.slice(i, i + 10).map(a => a.accNo); ts.push(...(await db.collection('txns').where('accNo', 'in', ch).get()).docs.map(d => d.data())); }
    ts = ts.filter(t => !t.cancelled).sort((a, b) => ((b.date || '') + (b.vno || '')).localeCompare((a.date || '') + (a.vno || ''))).slice(0, 30);
    box.innerHTML = ts.length ? UI.table([SL, { h: 'Date', f: t => fmtD(t.date) }, { h: 'Employee', f: t => esc(nm[t.memberId] || t.memberId || '') }, { h: 'Account', f: t => esc(t.accNo) },
      { h: 'Details', f: t => esc(TT_NAME[t.tt] || t.narration || t.tt || '') }, { h: 'Salary In', f: t => t.dc === 'C' ? amt(t.amount) : '', r: 1 }, { h: 'Payment', f: t => t.dc === 'D' ? `<b style="color:#dc2626">${amt(t.amount)}</b>` : '', r: 1 },
      { h: 'Voucher', f: t => t.vno ? UI.btn('🧾 ' + t.vno, `Receipt.print('${t.vno}')`, 'btn-outline btn-sm') : '' }], ts) : '<div class="mini">এই শাখার কর্মচারীর কোনো বেতন লেনদেন নেই</div>';
  },
  save(btn) {
    const el = $('#page-empPay');
    return guard(btn, async () => {
      UI.validate(el); const f = UI.get(el); if (!f.employee) fail('কর্মচারী বাছাই করুন');
      const a0 = await EmpPay.salAcc(f.branch, f.employee); if (!a0) fail('এই কর্মচারীর Employee Salary Account নেই');
      const a = await Tx.acc(a0.accNo);
      if (!confirm(`${a.title || f.employee} কে ${tk(f.amount)} বেতন প্রদান করবেন?`)) return;
      const part = await Tx.debit(a, f.amount, { contraGl: f.ledger || REF.GL.cash, tt: 'SALARY_PAY', narration: f.narration || 'বেতন প্রদান' });
      const vno = await Tx.post(f.branch, f.date, 'SALARY_PAY', `কর্মচারী বেতন প্রদান ${a.accNo} - ${a.title || ''}`, [part], { authType: 'Employee Payment' });
      toast('✅ বেতন প্রদান হয়েছে — ভাউচার ' + vno); UI.el(el, 'amount').value = ''; UI.el(el, 'narration').value = '';
      await EmpPay.info(el);
    });
  },
};
