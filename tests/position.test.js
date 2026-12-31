'use strict';
/* Business Position (v3.19.18): assets - liabilities = net worth, capital set by the owner, profit = net worth - capital. */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

let ctx;
function load(cfg, patch) {
  const d = Object.assign({
    qualities: [{ id: 'q1', name: 'Q-44' }, { id: 'q2', name: 'Q-46' }], clients: [{ id: 'c1', name: 'Acme' }], employees: [{ id: 'e1', name: 'Ali' }],
    production: [{ id: 'p1', date: '2026-12-01', loom: '1', quality: 'Q-44', qty: 100 }], sale: [{ id: 's1', date: '2026-12-02', client: 'Acme', quality: 'Q-46', qty: 0, amount: 1000000 }],
    recovery: [{ id: 'r1', date: '2026-12-03', client: 'Acme', method: 'Cash', amount: 400000, cheques: [] }], expense: [], family: [], personal: [], warp: [], weft: [],
    wagePayments: [], wageBonuses: [], wageSettlements: [], loanPayments: [{ id: 'l1', date: '2026-12-04', employee: 'Ali', amount: 10000 }], personalLoans: [], ownerLoans: [],
    checkpoints: [], warpBeams: [], looms: [], banks: [], dyeingUnits: [], wageRateHistory: {}, businessInfo: {}, openingBalance: 0, stockValuations: [], fiscalOpenings: {}, positionCfg: cfg || {},
  }, patch || {});
  ctx = vm.createContext({ console, Date, Math, JSON, Object, Array, Set, Map, Number, String, RegExp, Error, isFinite, DATA: d, escHtml: x => String(x), fmtRs: n => 'Rs ' + Math.round(n || 0), fmtQtyMtr: n => String(n),
    fmtRateN: n => 'Rs ' + n, fmtDate: x => x, field: (l, id) => `<input id="${id}">`, todayStr: () => '2026-12-15', v: () => '', showToast() {}, switchTab() {}, save: async () => {},
    document: { querySelectorAll: () => [], getElementById: () => null } });
  vm.runInContext(read('js/calc.js'), ctx); vm.runInContext(read('js/position.js'), ctx);
}
const run = c => JSON.parse(JSON.stringify(vm.runInContext(c, ctx)));
const base = { saved: true, yarn: 20000, bills: 10000, greyRates: { 'Q-44': 50 }, rent: { '2026-12': { amount: 30000, paid: false } }, otherAssets: 1000, otherAssetsNote: 'deposit', otherDues: 2000, capital: 500000, capitalNote: 'my capital' };

describe('business position', () => {
  test('assets, liabilities, net worth, capital and profit add up', () => {
    load(base);
    const r = run("positionReport('2026-12-15')");
    assert.equal(r.cash, 390000);                                                 // 400,000 received less the 10,000 loan paid out
    assert.equal(r.receivables, 600000); assert.equal(r.empLoans, 10000);
    assert.equal(r.greyValue, 5000);                                              // 100 m x Rs 50
    assert.equal(r.assets, 390000 + 600000 + 10000 + 20000 + 5000 + 1000);
    assert.equal(r.rentDue, 30000); assert.equal(r.liabilities, 10000 + 30000 + 2000);
    assert.equal(r.netWorth, r.assets - r.liabilities);
    assert.equal(r.capital, 500000); assert.equal(r.profit, r.netWorth - 500000);
  });
  test('building rent counts only for its own month, and not when marked paid', () => {
    load(base); assert.equal(run("positionReport('2027-01-10')").rentDue, 0);          // no rent entered for January
    load(Object.assign({}, base, { rent: { '2026-12': { amount: 30000, paid: true } } }));
    const r = run("positionReport('2026-12-15')"); assert.equal(r.rentDue, 0); assert.equal(r.rentAmount, 30000); assert.equal(r.rentPaid, true);
  });
  test('the grey cloth value per meter can be corrected any time: a new rate changes the value, a missing rate is flagged', () => {
    load(base); assert.equal(run("positionReport('2026-12-15')").greyValue, 5000);
    load(Object.assign({}, base, { greyRates: { 'Q-44': 80 } })); assert.equal(run("positionReport('2026-12-15')").greyValue, 8000);
    load(Object.assign({}, base, { greyRates: {} })); const r = run("positionReport('2026-12-15')");
    assert.equal(r.greyValue, 0); assert.deepEqual(r.missing, ['Q-44']);
  });
  test('no capital typed: capital and profit are null; capital can be any figure including 0', () => {
    load(Object.assign({}, base, { capital: '' })); const r = run("positionReport('2026-12-15')"); assert.equal(r.capital, null); assert.equal(r.profit, null);
    load(Object.assign({}, base, { capital: 0 })); assert.equal(run("positionReport('2026-12-15')").profit, run("positionReport('2026-12-15')").netWorth);
  });
  test('before the first Save, the figures start from the latest old stock valuation', () => {
    load({}, { stockValuations: [{ id: 'v1', date: '2026-09-30', yarn: 1, bills: 1, greyRates: { 'Q-44': 1 } }, { id: 'v2', date: '2026-11-30', yarn: 7000, bills: 3000, greyRates: { 'Q-44': 60 } }] });
    const r = run("positionReport('2026-12-15')"); assert.equal(r.yarn, 7000); assert.equal(r.bills, 3000); assert.equal(r.greyValue, 6000);
  });
  test('the page and the form render; the report shows the figures', () => {
    load(base);
    const html = vm.runInContext("positionPanel()", ctx);
    assert.match(html, /Business Position/); assert.match(html, /Net worth/); assert.match(html, /id="pos_cap"/); assert.match(html, /id="pos_rent"/); assert.match(html, /not the weavers/);
    assert.match(html, /Profit/);
  });
  test('Save writes every typed figure, including the grey cloth rates, to positionCfg; the old Year Report is gone', () => {
    const src = read('js/position.js');
    assert.match(src, /cfg\.greyRates\[el\.dataset\.q\] = x;/); assert.match(src, /cfg\.rent\[month\] = \{ amount: amt, paid: v\('pos_rentPaid'\) === 'paid' \}/);
    assert.match(src, /cfg\.capital = cap === '' \? '' : Number\(cap\);/);
    assert.equal(fs.existsSync(path.join(__dirname, '..', 'js', 'fiscal.js')), false);
    assert.doesNotMatch(read('js/core.js'), /id:'fiscal'/); assert.match(read('js/core.js'), /id:'position', label:'Business Position'/);
    assert.match(read('js/cloud-sync.js'), /'fiscalOpenings','positionCfg'\]/);
  });
});
