/* SellerOne · runs the sales file reader away from the page, so a heavy or broken file can never freeze it. */
importScripts('insights-core.js');
self.onmessage = function (e) {
  var d = e.data || {};
  SellerInsights.analyze(d.buffer, d.name).then(
    function (summary) {
      self.postMessage({ ok: true, summary: summary });
    },
    function (err) {
      self.postMessage({
        ok: false,
        error: (err && err.friendly) || 'We could not read this file. Please check it and try again.',
      });
    }
  );
};
