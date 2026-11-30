/* SellerOne · profit maths for the AI assistant. The same model as the profit calculator page (see profit_ref.py).
   Per order PLACED, expected value. Prices include GST. */
function calc(x) {
  const reg = x.reg !== false,
    gf = reg ? x.gst / 100 : 0,
    sf = reg ? x.sgst / 100 : 0;
  const out = (x.price * gf) / (1 + gf),
    net = x.price - out;
  const itcP = (x.cost * gf) / (1 + gf),
    Cx = x.cost - itcP;
  const Sx = x.ship / (1 + sf),
    itcS = x.ship - Sx;
  const Rx = (x.rship > 0 ? x.rship : x.ship) / (1 + sf);
  const comm = (x.comm / 100) * net;
  const D = net - Cx - Sx - x.pack - x.ads - comm; // profit on a delivered order
  const L = Sx + Rx + x.pack + x.ads + (x.dmg / 100) * Cx; // loss on a returned order
  const r = x.ret / 100,
    profit = (1 - r) * D - r * L;
  return {
    profit,
    margin: x.price ? (profit / x.price) * 100 : 0,
    roi: x.cost ? (profit / x.cost) * 100 : 0,
    delivered: D,
    returned_loss: L,
    breakeven_returns: D > 0 && D + L > 0 ? (D / (D + L)) * 100 : 0,
    gst_collected: out,
    gst_credit: itcP + itcS,
  };
}
function priceFor(target, x) {
  const y = { ...x, price: 0 },
    b = calc(y).profit;
  y.price = 1000;
  const a = (calc(y).profit - b) / 1000,
    t = target / 100;
  if (a <= t) return null;
  const p = b / (t - a);
  return p > 0 ? p : null;
}
const n = (v, d = 0, max = 1e7) => {
  const k = Number(v);
  return Number.isFinite(k) && k >= 0 ? Math.min(k, max) : d;
};
function inputs(a) {
  return {
    cost: n(a.product_cost),
    price: n(a.selling_price),
    ship: n(a.shipping_fee),
    pack: n(a.packaging),
    ads: n(a.ads_per_order),
    gst: n(a.gst_rate_percent, 5, 40),
    sgst: 18,
    reg: a.gst_registered !== false,
    ret: Math.min(n(a.return_rate_percent, 0, 95), 95),
    rship: n(a.return_shipping_fee),
    dmg: Math.min(n(a.unsellable_returns_percent, 0, 100), 100),
    comm: n(a.meesho_fee_percent, 0, 50),
  };
}
const r2 = v => Math.round(v * 100) / 100;
function calculateProfit(a) {
  const x = inputs(a);
  if (!x.cost || !x.price)
    return { error: 'Need at least the product cost and the selling price (both in rupees, GST included).' };
  const c = calc(x);
  return {
    profit_per_order: r2(c.profit),
    margin_percent_on_price: r2(c.margin),
    return_on_cost_percent: r2(c.roi),
    profit_on_delivered_order: r2(c.delivered),
    loss_on_returned_order: r2(-c.returned_loss),
    breakeven_return_rate_percent: r2(c.breakeven_returns),
    assumptions: {
      gst_registered: x.reg,
      gst_rate_percent: x.gst,
      return_rate_percent: x.ret,
      shipping_gst_percent: x.sgst,
    },
  };
}
function suggestPrice(a) {
  const x = inputs(a),
    t = n(a.target_margin_percent, 15, 90);
  if (!x.cost) return { error: 'Need the product cost (rupees, GST included).' };
  const p = priceFor(t, x);
  if (p == null) return { error: 'That margin cannot be reached with these costs and returns.' };
  const c = calc({ ...x, price: p });
  return {
    selling_price: r2(p),
    target_margin_percent: t,
    profit_per_order: r2(c.profit),
    breakeven_return_rate_percent: r2(c.breakeven_returns),
  };
}
module.exports = { calculateProfit, suggestPrice };
