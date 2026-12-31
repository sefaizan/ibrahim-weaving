/* Business Position (v3.19.18) - replaces the old Year Report. One report "as at" a date (today by default):
 *   ASSETS       cash and bank + receivables + employee loans (all from the app's own entries)
 *                + yarn in hand + other assets (typed) + grey cloth in hand (meters from the app x a value per meter you type)
 *   LIABILITIES  bills due + building rent of that month (unless paid) + other dues (typed)
 *   NET WORTH    assets - liabilities
 *   CAPITAL      the figure the owner sets; profit or loss over capital = net worth - capital
 * Everything typed lives in DATA.positionCfg (section "tools") and can be changed at any time - nothing is locked, so a wrong
 * grey cloth value per meter is fixed by typing the right one. The grey cloth value is the STOCK value, not a wage rate.
 * Personal loans are never counted and fixed assets are never included.
 */
let POS_DATE = '';   // the "as at" date picked on the page ('' = today)

function posCfg(){ if(!DATA.positionCfg || typeof DATA.positionCfg !== 'object' || Array.isArray(DATA.positionCfg)) DATA.positionCfg = {}; return DATA.positionCfg; }
// Until the first Save the report starts from the latest stock valuation of the old Year Report, so nothing typed there is lost.
function posDefaults(){
  const rows = (DATA.stockValuations || []).filter(v=> v && v.date);
  if(!rows.length) return { yarn: 0, bills: 0, greyRates: {} };
  const v = rows.reduce((a, b)=> (b.date > a.date || (b.date === a.date && String(b.id) > String(a.id))) ? b : a);
  return { yarn: Number(v.yarn) || 0, bills: Number(v.bills) || 0, greyRates: v.greyRates || {} };
}
// The whole report as at `date` (YYYY-MM-DD).
function positionReport(date){
  const cfg = posCfg(), base = cfg.saved ? cfg : posDefaults(), n = x=> Number(x) || 0;
  const s = computeStats('range::' + date), rates = base.greyRates || {};
  const grey = [], missing = []; let greyValue = 0;
  (s.stockByQuality || []).forEach(r=>{
    if(!(r.stock > 0)) return;
    const rate = n(rates[r.name]), value = r.stock * rate;
    if(!(rate > 0)) missing.push(r.name);
    grey.push({ name: r.name, meters: r.stock, rate, value }); greyValue += value;
  });
  const month = String(date).slice(0, 7), rentRow = (cfg.rent || {})[month] || null;
  const rentAmount = rentRow ? n(rentRow.amount) : 0, rentPaid = !!(rentRow && rentRow.paid), rentDue = rentPaid ? 0 : rentAmount;
  const r = { date, month, cash: n(s.cash), receivables: n(s.receivable), empLoans: n(s.loanGivenCum) - n(s.loanRepaidCum),
    yarn: n(base.yarn), grey, greyValue, missing, otherAssets: n(cfg.otherAssets), otherAssetsNote: cfg.otherAssetsNote || '',
    bills: n(base.bills), rentAmount, rentPaid, rentDue, otherDues: n(cfg.otherDues), otherDuesNote: cfg.otherDuesNote || '',
    personalLoans: n(s.personalLoanGivenCum) - n(s.personalLoanRepaidCum) };
  r.assets = r.cash + r.receivables + r.empLoans + r.yarn + r.greyValue + r.otherAssets;
  r.liabilities = r.bills + r.rentDue + r.otherDues;
  r.netWorth = r.assets - r.liabilities;
  const cap = cfg.capital;
  r.capital = (cap === '' || cap === null || cap === undefined || !isFinite(Number(cap))) ? null : Number(cap);
  r.capitalNote = cfg.capitalNote || '';
  r.profit = r.capital === null ? null : r.netWorth - r.capital;
  return r;
}

// ---- page ----------------------------------------------------------------------------------------------
function posLine(label, value, cls){ return `<div class="row${cls ? ' ' + cls : ''}" style="display:flex;justify-content:space-between;gap:12px;padding:5px 0"><span>${label}</span><span class="num">${value}</span></div>`; }
function posMonthLabel(m){ const MON = ['January','February','March','April','May','June','July','August','September','October','November','December']; return (MON[Number(m.slice(5, 7)) - 1] || m) + ' ' + m.slice(0, 4); }
function positionReportHtml(r){
  const money = fmtRs, sub = t=> `<div class="note" style="margin:0 0 2px 12px">${t}</div>`, noteOf = t=> t ? ' <span class="note">(' + escHtml(t) + ')</span>' : '';
  const greyLines = r.grey.map(g=> sub(`${escHtml(g.name)}: ${fmtQtyMtr(g.meters)} m \u00D7 ${g.rate > 0 ? fmtRateN(g.rate) : '<b>no value set</b>'} = ${money(g.value)}`)).join('');
  const rent = r.rentAmount ? posLine('Building rent \u2014 ' + posMonthLabel(r.month) + (r.rentPaid ? ' <span class="note">(paid, not counted)</span>' : ''), r.rentPaid ? money(0) : '\u2212 ' + money(r.rentDue)) : '';
  const notes = [];
  if(r.missing.length) notes.push('No value per meter for ' + r.missing.join(', ') + ': that grey cloth is counted as 0. Type it below.');
  if(!r.rentAmount) notes.push('No building rent entered for ' + posMonthLabel(r.month) + '. Add it below if it is due.');
  return `<div class="card" id="posReport"><div class="card-head"><h2>Business Position</h2></div>
    <p class="note" style="margin:0 0 8px">As at ${escHtml(fmtDate(r.date))}</p>
    <h3 style="margin:6px 0 2px">Assets</h3>
    ${posLine('Cash and bank', money(r.cash))}
    ${posLine('Receivables (clients owe you)', money(r.receivables))}
    ${posLine('Employee loans', money(r.empLoans))}
    ${posLine('Yarn in hand (warp + weft)', money(r.yarn))}
    ${posLine('Grey cloth in hand', money(r.greyValue))}${greyLines}
    ${r.otherAssets ? posLine('Other assets' + noteOf(r.otherAssetsNote), money(r.otherAssets)) : ''}
    ${posLine('Total assets', '<b>' + money(r.assets) + '</b>', 'tot')}
    <h3 style="margin:12px 0 2px">Liabilities</h3>
    ${posLine('Bills due', '\u2212 ' + money(r.bills))}
    ${rent}
    ${r.otherDues ? posLine('Other dues' + noteOf(r.otherDuesNote), '\u2212 ' + money(r.otherDues)) : ''}
    ${posLine('Total liabilities', '<b>\u2212 ' + money(r.liabilities) + '</b>', 'tot')}
    <div style="border-top:1px solid var(--line);margin-top:10px;padding-top:6px">
    ${posLine('<b>Net worth</b> (assets \u2212 liabilities)', '<b>' + money(r.netWorth) + '</b>')}
    ${posLine('Capital (set by you)' + noteOf(r.capitalNote), r.capital === null ? '\u2014' : money(r.capital))}
    ${r.profit === null ? '<p class="note" style="margin:4px 0 0">Set your capital below to see the profit or loss over it.</p>' : posLine('<b>' + (r.profit >= 0 ? 'Profit' : 'Loss') + '</b> over capital (net worth \u2212 capital)', '<b style="color:var(--' + (r.profit >= 0 ? 'green, #1b7846' : 'rust, #b02a2a') + ')">' + (r.profit < 0 ? '\u2212 ' : '') + money(Math.abs(r.profit)) + '</b>')}</div>
    <p class="note" style="margin:8px 0 0">Personal loans given (${money(r.personalLoans)}) are kept apart and not counted. Fixed assets are never included.</p>
    ${notes.map(t=> `<p class="note" style="margin:6px 0 0"><b>Note:</b> ${escHtml(t)}</p>`).join('')}
    <div class="form-actions fy-static" style="margin-top:10px"><button class="ghost" type="button" id="posPdf">Download PDF</button></div></div>`;
}
function positionFormHtml(r){
  const cfg = posCfg(), base = cfg.saved ? cfg : posDefaults(), rates = base.greyRates || {};
  const val = x=> (x === undefined || x === null || x === 0 || x === '') ? '' : x;
  const greyNames = Array.from(new Set(r.grey.map(g=> g.name).concat(Object.keys(rates)))).filter(nm=> r.grey.some(g=> g.name === nm) || Number(rates[nm]) > 0);
  const greyRows = greyNames.length ? greyNames.map((nm, i)=> {
    const g = r.grey.find(x=> x.name === nm);
    return `<div style="display:flex;gap:8px;align-items:center;margin:4px 0"><span style="flex:1;min-width:0">${escHtml(nm)}${g ? `<div class="note" style="margin:0">${fmtQtyMtr(g.meters)} m in hand</div>` : '<div class="note" style="margin:0">no stock now</div>'}</span><span style="width:38%"><input type="number" inputmode="decimal" step="any" id="pos_r${i}" data-q="${escHtml(nm)}" placeholder="Rs per meter" value="${val(rates[nm])}" style="width:100%"></span></div>`;
  }).join('') : '<p class="note" style="margin:0">No grey cloth in stock at this date.</p>';
  const sel = (id, opts)=> `<select id="${id}">${opts.map(o=> `<option value="${o[0]}"${o[2] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>`;
  return `<div class="card"><div class="card-head"><h2>Edit the figures</h2></div>
    <p class="note" style="margin:0 0 8px">Cash, receivables and employee loans come from your entries. The figures below are typed by you and can be changed at any time.</p>
    <div class="grid cols-2">${field('Yarn in hand, warp + weft (Rs)', 'pos_yarn', 'number', `step="any" value="${val(r.yarn)}"`)}${field('Bills due (Rs)', 'pos_bills', 'number', `step="any" value="${val(r.bills)}"`)}</div>
    <h3 style="margin:12px 0 2px">Grey cloth: value per meter</h3>
    <p class="note" style="margin:0 0 4px">The value you put on one meter of unsold grey cloth. It is the <b>stock value</b>, not the weavers\u2019 wage rate, and you can change it whenever you like.</p>
    ${greyRows}
    <h3 style="margin:12px 0 2px">Building rent \u2014 ${escHtml(posMonthLabel(r.month))}</h3>
    <div class="grid cols-2">${field('Rent for this month (Rs)', 'pos_rent', 'number', `step="any" value="${val(r.rentAmount)}"`)}<div class="field"><label>Rent is</label>${sel('pos_rentPaid', [['unpaid', 'Not paid yet (counted as due)', !r.rentPaid], ['paid', 'Already paid (not counted)', r.rentPaid]])}</div></div>
    <h3 style="margin:12px 0 2px">Anything else</h3>
    <div class="grid cols-2">${field('Other assets (Rs)', 'pos_oa', 'number', `step="any" value="${val(cfg.otherAssets)}"`)}${field('Other dues you owe (Rs)', 'pos_od', 'number', `step="any" value="${val(cfg.otherDues)}"`)}</div>
    <div class="grid cols-2">${field('Note for other assets', 'pos_oan', 'text', `value="${escHtml(cfg.otherAssetsNote || '')}"`)}${field('Note for other dues', 'pos_odn', 'text', `value="${escHtml(cfg.otherDuesNote || '')}"`)}</div>
    <h3 style="margin:12px 0 2px">Capital</h3>
    <div class="grid cols-2">${field('Capital (Rs)', 'pos_cap', 'number', `step="any" value="${cfg.capital === undefined || cfg.capital === null ? '' : cfg.capital}"`)}${field('Note', 'pos_capn', 'text', `value="${escHtml(cfg.capitalNote || '')}"`)}</div>
    <p class="note" style="margin:0">Type the capital you want to show. The report then shows the profit or loss as net worth minus this capital. Leave it empty to show none.</p>
    <div class="form-actions fy-static"><button class="primary" type="button" id="posSave">Save figures</button></div></div>`;
}
function positionPanel(){
  const date = POS_DATE || todayStr(), r = positionReport(date);
  return `<div class="card"><div class="grid cols-2">${field('Show the position as at', 'pos_date', 'date', `value="${date}"`)}</div></div>${positionReportHtml(r)}${positionFormHtml(r)}`;
}
function positionWire(){
  const pd = document.getElementById('pos_date'); if(pd) pd.onchange = ()=>{ POS_DATE = pd.value || ''; switchTab('position'); };
  const pf = document.getElementById('posPdf'); if(pf) pf.onclick = ()=> positionPdf();
  const sv = document.getElementById('posSave'); if(!sv) return;
  sv.onclick = async ()=>{
    const cfg = posCfg(), n = id=> Number(v(id) || 0), date = POS_DATE || todayStr(), month = String(date).slice(0, 7);
    cfg.saved = true; cfg.yarn = n('pos_yarn'); cfg.bills = n('pos_bills');
    cfg.greyRates = {};
    document.querySelectorAll('[data-q]').forEach(el=>{ const x = Number(el.value); if(x > 0) cfg.greyRates[el.dataset.q] = x; });
    cfg.rent = cfg.rent || {};
    const amt = n('pos_rent'); if(amt > 0) cfg.rent[month] = { amount: amt, paid: v('pos_rentPaid') === 'paid' }; else delete cfg.rent[month];
    cfg.otherAssets = n('pos_oa'); cfg.otherAssetsNote = String(v('pos_oan') || '').trim();
    cfg.otherDues = n('pos_od'); cfg.otherDuesNote = String(v('pos_odn') || '').trim();
    const cap = String(v('pos_cap') || '').trim(); cfg.capital = cap === '' ? '' : Number(cap); cfg.capitalNote = String(v('pos_capn') || '').trim();
    await save(); showToast('Saved'); switchTab('position');
  };
}
function positionPdf(){
  if(typeof window.jspdf === 'undefined'){ showToast('PDF library is still loading \u2014 try again in a moment.'); return; }
  const r = positionReport(POS_DATE || todayStr()), { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const R = n=> (n < 0 ? '-' : '') + 'Rs ' + Math.abs(Math.round(n || 0)).toLocaleString('en-IN'), X1 = 48, X2 = 547;
  let y = 60;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('Business Position', X1, y); y += 18;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text('As at ' + r.date, X1, y); y += 24;
  const row = (label, val, bold)=>{ if(y > 780){ doc.addPage(); y = 56; } doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 11 : 10); doc.text(String(label), X1, y); doc.text(String(val), X2, y, { align: 'right' }); y += bold ? 18 : 15; };
  const head = t=>{ y += 6; doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(t, X1, y); y += 8; doc.line(X1, y, X2, y); y += 14; };
  head('Assets');
  row('Cash and bank', R(r.cash)); row('Receivables', R(r.receivables)); row('Employee loans', R(r.empLoans)); row('Yarn in hand', R(r.yarn)); row('Grey cloth in hand', R(r.greyValue));
  r.grey.forEach(g=> row('   ' + g.name + ': ' + (Math.round(g.meters * 100) / 100) + ' m x ' + (g.rate > 0 ? 'Rs ' + g.rate : 'no value set'), R(g.value)));
  if(r.otherAssets) row('Other assets' + (r.otherAssetsNote ? ' (' + r.otherAssetsNote + ')' : ''), R(r.otherAssets));
  row('Total assets', R(r.assets), true);
  head('Liabilities');
  row('Bills due', R(-r.bills)); if(r.rentAmount) row('Building rent - ' + posMonthLabel(r.month) + (r.rentPaid ? ' (paid, not counted)' : ''), R(-r.rentDue));
  if(r.otherDues) row('Other dues' + (r.otherDuesNote ? ' (' + r.otherDuesNote + ')' : ''), R(-r.otherDues));
  row('Total liabilities', R(-r.liabilities), true);
  y += 10; row('Net worth', R(r.netWorth), true);
  row('Capital' + (r.capitalNote ? ' (' + r.capitalNote + ')' : ''), r.capital === null ? '-' : R(r.capital));
  if(r.profit !== null) row(r.profit >= 0 ? 'Profit over capital' : 'Loss over capital', R(r.profit), true);
  doc.save('Business-Position-' + r.date + '.pdf');
}
