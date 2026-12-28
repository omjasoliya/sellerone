/* GST return helper: sums, checks and the Excel file, using made-up orders only (never put a real seller's files in this repo). */
const assert = require('assert');
const I = require('../site/insights-core.js');
const G = require('../site/gst-core.js');
const R = require('../site/gst-rates.js');

const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const gstin = s => s + [...ABC].find(c => G.validGstin(s + c));
const ME = gstin('24ABCDE1234F1Z');
const ECO = gstin('24ABCDE9999K1C');
const HEAD =
  'gstin,sub_order_num,order_date,hsn_code,quantity,gst_rate,total_taxable_sale_value,tax_amount,total_invoice_value,end_customer_state_new,eco_tcs_gstin,financial_year,month_number'.split(
    ','
  );
let n = 0;
const row = (o = {}) => {
  const rate = o.rate ?? 5;
  const taxable = o.taxable ?? 100;
  const tax = o.tax ?? (taxable * rate) / 100;
  const d = o.date || '2026-11-10';
  return [
    o.gstin || ME,
    o.order || 'A' + ++n,
    d,
    o.hsn || '610910',
    String(o.qty ?? 1),
    rate.toFixed(2),
    String(taxable),
    String(tax),
    String(o.invoice ?? taxable + tax),
    o.state || 'MAHARASHTRA',
    o.eco || ECO,
    String(o.fy || 2026),
    String(o.month || 11),
  ];
};
const file = (rows, returns) =>
  G.readTable(
    [returns ? HEAD.concat('cancel_return_date') : HEAD].concat(rows.map(r => (returns ? r.concat('2026-11-20') : r))),
    returns ? 'tcs_sales_return.xlsx' : 'tcs_sales.xlsx'
  );
const report = (s, t, opt) => G.build(file(s), t && file(t, true), opt, R);
const titles = r => r.warnings.map(w => w.level + ': ' + w.title);
const has = (r, re) => titles(r).some(t => re.test(t));

const tests = {
  'adds up by state, takes returns off and splits the tax'() {
    const r = report(
      [
        row({ taxable: 200, state: 'GUJARAT' }),
        row({ taxable: 100 }),
        row({ taxable: 300, state: 'ANDAMAN & NICOBAR ISLANDS' }),
        row({ taxable: 50, state: 'ANDAMAN AND NICOBAR ISLANDS' }),
      ],
      [row({ taxable: 40 })]
    );
    assert.deepStrictEqual(
      r.table7.map(x => [x.code, x.taxable, x.igst, x.cgst, x.sgst]),
      [
        ['24', 200, 0, 5, 5],
        ['27', 60, 3, 0, 0],
        ['35', 350, 17.5, 0, 0],
      ]
    );
    assert.deepStrictEqual([r.net, r.gst, r.tcs], [610, 30.5, 3.05]);
    assert.strictEqual(r.table14[0].taxable, 610);
    assert.deepStrictEqual(
      [r.period.label, r.due.gstr1, r.due.gstr3b],
      ['November 2026', '11 December 2026', '20 December 2026']
    );
  },
  'groups product codes by 4 or 6 digits'() {
    const s = [row({ hsn: '392410' }), row({ hsn: '392490' })];
    assert.strictEqual(report(s, null, { digits: 4 }).table12.length, 1);
    assert.strictEqual(report(s, null, { digits: 6 }).table12.length, 2);
  },
  'finds rates the official list does not show'() {
    const r = report([row({ hsn: '392410', taxable: 1000 })], []);
    assert(has(r, /^bad: Product code 392410: 5% may be the wrong rate/), titles(r).join('\n'));
    assert.strictEqual(r.risk.amount, 110.17); // 1050 x 18/118 - 50
    assert(has(report([row({ hsn: '340211' })], []), /^check: Product code 340211: make sure 5%/));
    assert(!report([row({ hsn: '392410', rate: 18 })], []).risk);
    assert(!report([row({ hsn: '821192', rate: 18 })], []).risk);
  },
  'knows that clothing and shoes depend on the price'() {
    for (const hsn of ['610910', '620442', '630493', '640299']) {
      assert.deepStrictEqual(titles(report([row({ hsn })], [])), [], hsn);
      assert(has(report([row({ hsn, taxable: 3000 })], []), /may need 18%/), hsn);
      assert(has(report([row({ hsn, rate: 18 })], []), /too much GST/), hsn);
      assert.deepStrictEqual(titles(report([row({ hsn, rate: 18, taxable: 3000 })], [])), [], hsn);
    }
  },
  'does not check rates it cannot be sure about'() {
    const r = report([row({ hsn: '240220', rate: 40 })], []);
    assert(has(r, /^info: We could not check the rate/));
    assert(
      has(report([row({ month: 8, date: '2025-08-05', fy: 2025, hsn: '392410' })], []), /^info: Rates were not checked/)
    );
  },
  'spots double orders, wrong sums, unknown states and missing returns'() {
    assert(has(report([row({ order: 'X' }), row({ order: 'X' })], []), /1 order listed twice as sold/));
    assert(has(report([row({ tax: 9 })], []), /tax does not add up on 1 row/));
    assert(has(report([row({ state: 'NARNIA' })], []), /could not recognise 1 state/));
    assert(has(report([row()]), /No returns file added/));
    assert(has(report([row()], [row({ taxable: 500 })]), /More came back than you sold in 1 state/));
    assert(
      has(
        report([row({ gstin: ME.slice(0, 14) + (ME[14] === '0' ? '1' : '0') })], []),
        /GSTIN in these files does not look right/
      )
    );
  },
  'counts price adjustments, and does not call them double orders'() {
    const r = report([row({ order: 'Y' }), row({ order: 'Y', qty: 0, taxable: -10 })], []);
    assert.strictEqual(r.net, 90);
    assert.strictEqual(r.counts.sales, 1);
    assert.deepStrictEqual(titles(r), ['info: 1 price adjustment from Meesho']);
  },
  'keeps large invoices to other states out of Table 7'() {
    const r = report(
      [
        row({ taxable: 200000, rate: 18, hsn: '851712' }),
        row({ taxable: 200000, rate: 18, hsn: '851712', state: 'GUJARAT' }),
        row(),
      ],
      []
    );
    assert.deepStrictEqual(
      r.table7.map(x => x.taxable),
      [200000, 100]
    );
    assert.strictEqual(r.table5.taxable, 200000);
    assert.strictEqual(r.net, 400100);
    assert.strictEqual(r.gst, 72005);
    assert(has(r, /1 sale above ₹1 lakh/));
  },
  'January belongs to the right year'() {
    const r = report(
      [row({ month: 1, date: '2027-01-04', fy: 2026 }), row({ month: 1, date: '2026-12-30', fy: 2026 })],
      []
    );
    assert.strictEqual(r.period.label, 'January 2027');
    assert.strictEqual(report([row({ month: 12, date: '2026-12-02' })], []).due.gstr1, '11 January 2027');
  },
  'refuses files that do not belong together'() {
    const no = (f, re) => assert.throws(f, e => re.test(e.friendly || ''));
    no(
      () => report([row()], [row({ month: 10, date: '2026-10-05' })]),
      /sales file is for November 2026 but the returns file is for October 2026/
    );
    no(() => report([row(), row({ gstin: gstin('27ABCDE1234F1Z') })], []), /more than one GSTIN/);
    no(() => report([row(), row({ month: 10 })], []), /more than one month/);
    no(() => G.readTable([['a', 'b']], 'x.xlsx'), /not one of Meesho/);
    no(() => G.readTable([HEAD.filter(h => h !== 'gst_rate')], 'x.xlsx'), /missing these columns: gst_rate/);
    no(() => file([row({ taxable: 'abc', tax: 1, invoice: 1 })]), /1 row with a missing or unreadable amount/);
  },
  async 'writes an Excel file that opens again with the same numbers'() {
    const s = G.sample();
    const r = G.build(s.sales, s.returns, {}, R);
    const x = G.toXlsx(r);
    const [sheet] = await I.openSheets(x.slice().buffer, 'out.xlsx', G.LIMITS); // reads the longest sheet, the summary
    const net = sheet.rows.find(l => l[0] === 'Net taxable sales');
    assert(net && net[1] === r.net, JSON.stringify(net));
    const text = Buffer.from(x).toString('utf8');
    assert(text.includes('GSTR-1 Table 12') && !/<f>/.test(text));
    assert(text.includes('<v>' + r.total7.taxable + '</v>') && text.includes('<v>' + r.total12.igst + '</v>'));
  },
  async 'opens the .zip as it comes from Meesho, and refuses other files'() {
    const no = (b, name, re) =>
      assert.rejects(I.openSheets(new Uint8Array(b).buffer, name, G.LIMITS), e => re.test(e.friendly || ''));
    await no([], 'a.xlsx', /empty/);
    await no([1, 2, 3, 4], 'a.xlsx', /damaged/);
    await no([1, 2, 3, 4], 'a.pdf', /Excel/);
  },
  'the picture on the home page shows the same numbers as the example'() {
    const s = G.sample();
    const r = G.build(s.sales, s.returns, {}, R);
    const band = require('fs').readFileSync(require('path').join(__dirname, '../build/build.py'), 'utf8');
    const rows = band.slice(band.indexOf('GST_ROWS = ['), band.indexOf('GST_BAND = '));
    const states = new Set(r.table7.map(x => x.state)).size;
    for (const v of [r.net, r.gst].map(x => '&#8377;' + x.toLocaleString('en-IN')))
      assert(rows.includes('"' + v + '"'), v + ' is not on the home page');
    assert(rows.includes('"' + states + ' states"') && rows.includes('"' + r.table12.length + ' codes"'));
  },
  'the rate list is complete and well formed'() {
    assert(R.rows.length > 1300);
    const rates = new Set([0, 0.25, 1.5, 3, 5, 6, 12, 18, 40]);
    for (const [rate, codes, what] of R.rows) {
      assert(rates.has(rate), rate);
      assert(/^(!?\d{2,8}|\d{4}-\d{4})( (!?\d{2,8}|\d{4}-\d{4}))*$/.test(codes), codes);
      assert(what.length > 3, codes);
    }
  },
};

(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try {
      await fn();
      console.log('PASS gst: ' + name);
    } catch (e) {
      bad++;
      console.log('FAIL gst: ' + name + '\n     ' + e.message);
    }
  }
  process.exit(bad ? 1 : 0);
})();
