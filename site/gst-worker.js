/* SellerOne · keeps the GST files and does the sums away from the page, so a big file can never freeze it. Nothing is sent anywhere. */
importScripts('insights-core.js', 'gst-rates.js', 'gst-core.js');
var have = {},
  last = null;
function slots() {
  var out = {};
  Object.keys(have).forEach(function (k) {
    out[k] = { name: have[k].name, rows: have[k].rows.length };
  });
  return out;
}
var DO = {
  add: async function (d) {
    var sheets = await SellerInsights.openSheets(d.buffer, d.name, SellerGST.LIMITS);
    sheets
      .map(function (s) {
        return SellerGST.readTable(s.rows, s.name);
      })
      .forEach(function (t) {
        have[t.kind] = t;
      });
    return { slots: slots() };
  },
  sample: function () {
    have = SellerGST.sample();
    return { slots: slots() };
  },
  build: function (d) {
    if (!have.sales) throw Object.assign(new Error(), { friendly: 'Please add the sales file, tcs_sales.xlsx.' });
    last = SellerGST.build(have.sales, have.returns, { digits: d.digits }, GSTRates);
    return { report: last, todo: SellerGST.todo(last) };
  },
  excel: function () {
    return { file: SellerGST.toXlsx(last).buffer };
  },
  reset: function () {
    have = {};
    last = null;
    return { slots: {} };
  },
};
var queue = Promise.resolve();
self.onmessage = function (e) {
  var d = e.data || {};
  queue = queue
    .then(function () {
      return DO[d.type](d);
    })
    .then(
      function (r) {
        self.postMessage(Object.assign({ id: d.id, ok: true }, r), r.file ? [r.file] : []);
      },
      function (err) {
        self.postMessage({
          id: d.id,
          ok: false,
          error:
            (err && err.friendly) ||
            'We could not read this file. Please download it again from Meesho and try once more.',
        });
      }
    );
};
