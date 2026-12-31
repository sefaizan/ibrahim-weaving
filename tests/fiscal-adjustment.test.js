'use strict';
/* Year Report > Opening position > Adjustment (v3.19.16): a signed amount with a note that is part of the opening capital. */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

let ctx;
function load(patch) {
  const d = Object.assign({
    qualities: [{ id: 'q1', name: 'Q-44' }], clients: [{ id: 'c1', name: 'Acme' }], employees: [], production: [], sale: [], recovery: [], expense: [], family: [], personal: [],
    warp: [], weft: [], wagePayments: [], wageBonuses: [], wageSettlements: [], loanPayments: [], personalLoans: [], ownerLoans: [], checkpoints: [], warpBeams: [], looms: [], banks: [],
    dyeingUnits: [], wageRateHistory: {}, businessInfo: {}, openingBalance: 0, stockValuations: [], fiscalOpenings: {},
  }, patch || {});
  ctx = vm.createContext({ console, Date, Math, JSON, Object, Array, Set, Map, Number, String, RegExp, Error, DATA: d, escHtml: x => String(x), fmtRs: n => 'Rs ' + Math.round(n || 0),
    fmtDate: x => x, field: (l, id) => `<input id="${id}">`, todayStr: () => '2026-12-31', v: () => '', uid: () => 'u', showToast() {}, switchTab() {}, save: async () => {}, wireDelete() {},
    document: { querySelectorAll: () => [], getElementById: () => null } });
  vm.runInContext(read('js/calc.js'), ctx); vm.runInContext(read('js/fiscal.js'), ctx);
}
const run = c => JSON.parse(JSON.stringify(vm.runInContext(c, ctx)));
const ledger = adj => ({
  sale: [{ id: 's1', date: '2026-05-01', client: 'Acme', quality: 'Q-44', qty: 10, amount: 1000000 }],
  recovery: [{ id: 'r1', date: '2026-06-01', client: 'Acme', method: 'Cash', amount: 1000000, cheques: [] }],
  fiscalOpenings: { 2027: Object.assign({ date: '2027-01-01', cash: 1000000, yarn: 0, bills: 0, receivables: {}, empLoans: {}, grey: [] }, adj) },
});

describe('opening position adjustment', () => {
  test('a "take out" adjustment lowers the opening capital; "add" raises it; none changes nothing', () => {
    load(ledger({ adjustment: -200000, adjNote: '2026 profit set aside' }));
    assert.equal(run("fiscalOpeningTotals(DATA.fiscalOpenings['2027']).total"), 800000);
    assert.equal(run("fiscalOpeningCapital('2027-01-01')"), 800000);
    load(ledger({ adjustment: 50000 })); assert.equal(run("fiscalOpeningCapital('2027-01-01')"), 1050000);
    load(ledger({})); assert.equal(run("fiscalOpeningCapital('2027-01-01')"), 1000000);
  });
  test('the report carries the adjustment and its note, and the check can be read with and without it', () => {
    load(ledger({ adjustment: -200000, adjNote: '2026 profit set aside' }));
    const r = run("fiscalReport('2027-01-01', '2027-03-31')");
    assert.equal(r.openingAdj, -200000); assert.equal(r.openingAdjNote, '2026 profit set aside');
    assert.equal(r.checkExAdj, r.check + r.openingAdj);
    const html = vm.runInContext("fiscalReportHtml({ from: '2027-01-01', to: '2027-03-31', label: 'Q1 2027' })", ctx);
    assert.match(html, /incl\. adjustment \(2026 profit set aside\)/); assert.match(html, /Check without the opening adjustment/);
    load(ledger({})); assert.equal(run("fiscalReport('2027-01-01', '2027-03-31')").openingAdj, 0);
  });
  test('the carry-over check accepts an opening that differs from last year\'s closing by exactly the adjustment', () => {
    load(ledger({ adjustment: -200000, adjNote: 'profit set aside' }));
    const html = vm.runInContext("fiscalCarryCheckHtml(2027, DATA.fiscalOpenings['2027'])", ctx);
    assert.match(html, /Matches/); assert.match(html, /after your adjustment of \u2212Rs 200000 \(profit set aside\)/);
    load(ledger({ cash: 900000, adjustment: -100000 }));                                                  // opening 800,000 vs closing 1,000,000: only 100,000 is explained
    assert.match(vm.runInContext("fiscalCarryCheckHtml(2027, DATA.fiscalOpenings['2027'])", ctx), /Differs by/);
  });
  test('the card has the direction, amount and note, shows saved values, and the figure is read back signed', () => {
    load(ledger({ adjustment: -200000, adjNote: 'profit set aside' }));
    const html = vm.runInContext('fiscalOpeningCardHtml(2027)', ctx);
    assert.match(html, /id="fo_adjdir"/); assert.match(html, /<option value="out" selected>/); assert.match(html, /id="fo_adjnote"[^>]*>profit set aside<\/textarea>/);
    assert.match(html, /adjustment Rs 200000\)/);
    const src = read('js/fiscal.js');
    assert.match(src, /op\.adjustment = \(dirEl && dirEl\.value === 'in'\) \? amt : -amt;/);
    load(ledger({ adjustment: 50000 })); assert.match(vm.runInContext('fiscalOpeningCardHtml(2027)', ctx), /<option value="in" selected>/);
  });
});
