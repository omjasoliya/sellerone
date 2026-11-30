/* SellerOne · Profit calculator. Everything runs in the browser; nothing is sent anywhere.
   Model (per order placed, expected value): see build/profit_ref.py for the same maths in Python. */
(function () {
  var $ = function (s) {
      return document.querySelector(s);
    },
    $$ = function (s) {
      return Array.prototype.slice.call(document.querySelectorAll(s));
    };
  var DEF = {
    cost: 150,
    price: 249,
    ship: 55,
    pack: 6,
    ads: 0,
    gst: 5,
    reg: 1,
    ret: 15,
    rship: '',
    dmg: 0,
    comm: 0,
    orders: 100,
    sgst: 18,
    target: 15,
  };
  var IDS = ['cost', 'price', 'ship', 'pack', 'ads', 'gst', 'ret', 'rship', 'dmg', 'comm', 'orders', 'sgst', 'target'];
  var KEY = 's1_profit_v1';
  var st = {};

  /* ---------- maths ---------- */
  function calc(x) {
    var gf = x.reg ? x.gst / 100 : 0,
      sf = x.reg ? x.sgst / 100 : 0;
    var out = (x.price * gf) / (1 + gf),
      net = x.price - out;
    var itcP = (x.cost * gf) / (1 + gf),
      Cx = x.cost - itcP;
    var Sx = x.ship / (1 + sf),
      itcS = x.ship - Sx;
    var Rx = (x.rship > 0 ? x.rship : x.ship) / (1 + sf);
    var comm = (x.comm / 100) * net;
    var D = net - Cx - Sx - x.pack - x.ads - comm; // profit on a delivered order
    var L = Sx + Rx + x.pack + x.ads + (x.dmg / 100) * Cx; // loss on a returned order
    var r = x.ret / 100,
      profit = (1 - r) * D - r * L;
    return {
      out: out,
      net: net,
      itcP: itcP,
      itcS: itcS,
      Cx: Cx,
      Sx: Sx,
      Rx: Rx,
      comm: comm,
      D: D,
      L: L,
      r: r,
      profit: profit,
      margin: x.price ? (profit / x.price) * 100 : 0,
      roi: x.cost ? (profit / x.cost) * 100 : 0,
      be: D > 0 && D + L > 0 ? (D / (D + L)) * 100 : 0,
      gstNet: out - itcP - itcS,
    };
  }
  function priceFor(target, x) {
    var y = Object.assign({}, x);
    y.price = 0;
    var b = calc(y).profit;
    y.price = 1000;
    var a = (calc(y).profit - b) / 1000,
      t = target / 100;
    if (a <= t) return null;
    var p = b / (t - a);
    return p > 0 ? p : null;
  }

  /* ---------- formatting ---------- */
  var inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  function money(v, dec) {
    var s = (dec === 0 ? inr0 : inr).format(Math.abs(v));
    return (v < 0 ? '−' : '') + '₹' + s;
  }
  function pct(v) {
    return (v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%';
  }
  var esc = function (s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  /* ---------- read / write inputs ---------- */
  function num(v) {
    var n = parseFloat(String(v).replace(/,/g, ''));
    return isFinite(n) && n > 0 ? n : 0;
  }
  function read() {
    var x = { reg: st.reg ? 1 : 0 };
    IDS.forEach(function (id) {
      var el = $('#' + id);
      x[id] = el ? num(el.value) : 0;
    });
    if (x.ret > 95) x.ret = 95;
    if (x.dmg > 100) x.dmg = 100;
    return x;
  }
  function write(v) {
    IDS.forEach(function (id) {
      var el = $('#' + id);
      if (el) el.value = v[id] === '' || v[id] == null ? '' : v[id];
    });
    st.reg = v.reg ? 1 : 0;
    sync();
  }
  function sync() {
    $$('.pc-seg [data-reg]').forEach(function (b) {
      var on = +b.dataset.reg === st.reg;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    $$('.pc-chip[data-gst]').forEach(function (b) {
      b.classList.toggle('on', num($('#gst').value) === +b.dataset.gst);
    });
    $('#gstBox').classList.toggle('off', !st.reg);
    var r = $('#retR');
    if (r) r.value = Math.min(60, num($('#ret').value));
    $('#retOut').textContent = num($('#ret').value) + '%';
  }
  function save() {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify(
          Object.assign(
            { reg: st.reg },
            (function () {
              var o = {};
              IDS.forEach(function (i) {
                o[i] = $('#' + i).value;
              });
              return o;
            })()
          )
        )
      );
    } catch (e) {}
  }
  function load() {
    var v = Object.assign({}, DEF),
      h = location.hash.replace(/^#/, '');
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s) v = Object.assign(v, s);
    } catch (e) {}
    if (h) {
      var p = new URLSearchParams(h);
      IDS.concat(['reg']).forEach(function (k) {
        if (p.has(k)) v[k] = p.get(k);
      });
      v.reg = +v.reg;
    }
    return v;
  }

  /* ---------- render ---------- */
  var SEG = [
    ['prod', 'Product', '#1e2a5a'],
    ['ship', 'Shipping', '#3b6cf4'],
    ['pack', 'Packaging', '#7aa2ff'],
    ['ads', 'Ads', '#8b5cf6'],
    ['comm', 'Meesho fee', '#f59e0b'],
    ['ret', 'Return losses', '#ef4444'],
    ['profit', 'Your profit', '#16a34a'],
  ];
  function verdict(m) {
    return m < 0
      ? ['Losing money', 'bad']
      : m < 5
        ? ['Very thin', 'warn']
        : m < 12
          ? ['Okay', 'mid']
          : m < 20
            ? ['Healthy', 'good']
            : ['Strong', 'great'];
  }
  function render() {
    var x = read(),
      c = calc(x),
      r = c.r;
    var v = verdict(c.margin);
    $('#resProfit').textContent = money(c.profit);
    $('#resProfit').className = 'pc-big ' + (c.profit < 0 ? 'neg' : 'pos');
    $('#resMargin').textContent = pct(c.margin);
    $('#resRoi').textContent = pct(c.roi);
    var vd = $('#resVerdict');
    vd.textContent = v[0];
    vd.className = 'pc-verdict ' + v[1];
    $('#resMonthly').innerHTML = x.orders
      ? 'About <b>' + money(c.profit * x.orders, 0) + '</b> a month at ' + inr0.format(x.orders) + ' orders'
      : 'Add your monthly orders to see a monthly figure';
    var cb = $('#barProfit');
    if (cb) cb.textContent = money(c.profit) + ' · ' + pct(c.margin) + ' margin';
    var bar = $('#pcBar');
    if (bar) bar.className = 'pc-bar ' + (c.profit < 0 ? 'neg' : '');

    // money flow (ex-GST, expected per order)
    var rev = (1 - r) * c.net;
    var seg = {
      prod: (1 - r) * c.Cx + ((r * x.dmg) / 100) * c.Cx,
      ship: (1 - r) * c.Sx,
      pack: x.pack,
      ads: x.ads,
      comm: (1 - r) * c.comm,
      ret: r * (c.Sx + c.Rx),
      profit: Math.max(0, c.profit),
    };
    var cost = seg.prod + seg.ship + seg.pack + seg.ads + seg.comm + seg.ret,
      total = Math.max(rev, cost + seg.profit, 0.0001);
    $('#flow').innerHTML = SEG.map(function (s) {
      var w = (seg[s[0]] / total) * 100;
      return w > 0.15
        ? '<i style="width:' + w + '%;background:' + s[2] + '" title="' + s[1] + ': ' + money(seg[s[0]]) + '"></i>'
        : '';
    }).join('');
    $('#flowNote').textContent =
      c.profit < 0
        ? 'Costs are higher than what you keep from sales. This price loses money.'
        : 'Money you actually receive per order placed, after returns, before your profit is counted.';
    $('#legend').innerHTML =
      SEG.map(function (s) {
        var val = seg[s[0]];
        return (
          '<li><span class="sw" style="background:' +
          s[2] +
          '"></span><span class="nm">' +
          s[1] +
          '</span><b>' +
          money(val) +
          '</b></li>'
        );
      }).join('') +
      (c.profit < 0
        ? '<li class="loss"><span class="sw" style="background:#16a34a"></span><span class="nm">Shortfall</span><b>' +
          money(c.profit) +
          '</b></li>'
        : '');

    // tax + per delivered order
    var rows = [];
    if (st.reg) {
      rows.push(['GST you collect in the price', money(c.out)]);
      rows.push(['Credit on product purchase', money(-c.itcP)]);
      rows.push(['Credit on shipping', money(-c.itcS)]);
      rows.push([
        c.gstNet >= 0 ? 'GST left to pay per delivered order' : 'GST credit left per delivered order',
        money(Math.abs(c.gstNet)),
        c.gstNet < 0 ? 'ok' : '',
      ]);
    } else rows.push(['GST', 'Not collected (not registered)']);
    rows.push(['Profit on a delivered order', money(c.D), c.D < 0 ? 'bad' : '']);
    rows.push(['Loss on a returned order', money(-c.L), 'bad']);
    $('#tax').innerHTML = rows
      .map(function (r) {
        return '<tr class="' + (r[2] || '') + '"><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>';
      })
      .join('');

    // break-even returns
    var be = $('#resBe');
    if (c.D <= 0) be.innerHTML = '<b>0%</b> You lose money even if no order is returned.';
    else
      be.innerHTML =
        '<b>' +
        c.be.toFixed(1) +
        '%</b> is the most returns you can have before you stop making money.' +
        (x.ret > c.be ? ' You are above it.' : '');
    be.className = 'pc-be ' + (c.D <= 0 || x.ret > c.be ? 'bad' : 'ok');

    // price solver
    var t = x.target,
      p = priceFor(t, x),
      ps = $('#solve');
    if (!t) ps.innerHTML = '<span class="muted">Enter a target margin above 0.</span>';
    else if (p == null)
      ps.innerHTML = '<span class="muted">A ' + t + '% margin is not reachable with these costs and returns.</span>';
    else
      ps.innerHTML =
        'Set your selling price to <b>' +
        money(p) +
        '</b> for a ' +
        t +
        '% margin. <button type="button" class="pc-link" data-useprice="' +
        p.toFixed(2) +
        '">Use this price</button>';

    // sensitivity
    var rr = [0, 10, 20, 30, 40];
    if (rr.indexOf(x.ret) < 0) {
      rr.push(x.ret);
      rr.sort(function (p, q) {
        return p - q;
      });
    }
    $('#sens').innerHTML = rr
      .map(function (v) {
        var y = Object.assign({}, x, { ret: v }),
          k = calc(y);
        return (
          '<tr class="' +
          (v === x.ret ? 'cur ' : '') +
          (k.profit < 0 ? 'bad' : '') +
          '"><td>' +
          v +
          '% returned' +
          (v === x.ret ? ' (yours)' : '') +
          '</td><td>' +
          money(k.profit) +
          '</td><td>' +
          pct(k.margin) +
          '</td></tr>'
        );
      })
      .join('');
    save();
  }

  /* ---------- events ---------- */
  function bind() {
    IDS.forEach(function (id) {
      var el = $('#' + id);
      if (el)
        el.addEventListener('input', function () {
          sync();
          render();
        });
    });
    $$('.pc-seg [data-reg]').forEach(function (b) {
      b.addEventListener('click', function () {
        st.reg = +b.dataset.reg;
        sync();
        render();
      });
    });
    $$('.pc-chip[data-gst]').forEach(function (b) {
      b.addEventListener('click', function () {
        $('#gst').value = b.dataset.gst;
        sync();
        render();
      });
    });
    $('#retR').addEventListener('input', function () {
      $('#ret').value = this.value;
      sync();
      render();
    });
    $('#pcReset').addEventListener('click', function () {
      write(DEF);
      render();
      toast('Back to the example numbers');
    });
    $('#pcCopy').addEventListener('click', function () {
      var p = new URLSearchParams();
      IDS.forEach(function (i) {
        p.set(i, $('#' + i).value);
      });
      p.set('reg', st.reg);
      var url = location.origin + location.pathname + '#' + p.toString();
      var done = function () {
        toast('Link copied. Your numbers are inside it.');
      };
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(url).then(done, function () {
          prompt('Copy this link', url);
        });
      else {
        prompt('Copy this link', url);
      }
      history.replaceState(null, '', '#' + p.toString());
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-useprice]');
      if (b) {
        $('#price').value = b.dataset.useprice;
        render();
        toast('Selling price updated');
      }
    });
    var bar = $('#pcBar');
    if (bar)
      bar.addEventListener('click', function () {
        $('#pcRes').scrollIntoView({
          behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
          block: 'start',
        });
      });
  }
  var tt;
  function toast(m) {
    var t = $('#pcToast');
    t.textContent = m;
    t.classList.add('show');
    clearTimeout(tt);
    tt = setTimeout(function () {
      t.classList.remove('show');
    }, 2200);
  }

  st.reg = 1;
  bind();
  write(load());
  render();
  window.ProfitCalc = { calc: calc, priceFor: priceFor };
})();
