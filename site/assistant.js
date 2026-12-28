/* SellerOne · AI assistant (v3): live-streaming chat with history, Stop, Copy, Regenerate, follow-ups and smart scrolling.
   Talks to /api/chat (Server-Sent Events). Conversations are kept on this device only (localStorage). */
(function () {
  var $ = function (s) {
    return document.querySelector(s);
  };
  var KEY = 's1_chats_v2',
    MAX_CHATS = 30,
    MAX_MSGS = 24;
  var app = $('#asx'),
    main = $('.asx-main'),
    bodyEl = $('#asBody'),
    log = $('#asLog'),
    input = $('#asIn'),
    form = $('#asForm'),
    send = $('#asSend'),
    list = $('#asList'),
    crumb = $('#asCrumb'),
    jump = $('#asJump'),
    fupsEl = $('#asFups');
  var CO = {
    delhivery: ['Delhivery', 'courier-delhivery.png'],
    valmo: ['Valmo', 'courier-valmo.svg'],
    shadowfax: ['Shadowfax', 'courier-shadowfax.png'],
    shiprocket: ['Shiprocket', 'courier-shiprocket.png'],
    indiapost: ['India Post', 'courier-indiapost.png'],
  };
  var WELCOME =
    'Hi! I’m the SellerOne assistant. I can **check where your parcels are**, help you **work out profit and price**, and answer questions about **cropping and sorting labels**.';
  var chats = [],
    cur = null,
    busy = false,
    ctrl = null,
    filter = '',
    stick = true,
    liveUi = null,
    popNext = false;
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var page = function (p) {
    return /\.html$/.test(location.pathname) ? p + '.html' : p;
  };
  var uid = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };
  var ICON = {
    copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
    redo: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/></svg>',
    ok: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>',
  };
  var TRUCK =
    '<svg viewBox="0 0 44 26" width="30" height="18" aria-hidden="true"><rect x="1" y="3" width="26" height="14" rx="3" fill="#fff" stroke="#9db4f4" stroke-width="1.5"/><path d="M27 7h8l6 6v4H27z" fill="#3b6cf4"/><rect x="1" y="16" width="40" height="2.4" fill="#0c1030"/><circle class="w" cx="9" cy="20" r="3.4" fill="#0c1030"/><circle class="w" cx="21" cy="20" r="3.4" fill="#0c1030"/><circle class="w" cx="35" cy="20" r="3.4" fill="#0c1030"/></svg>';

  /* ---------- a small, safe text formatter: **bold**, `code`, lists, links, line breaks ---------- */
  function inline(t, plain) {
    t = esc(t);
    t = t.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    if (plain) return t; // reports made from an uploaded file never contain clickable links
    t = t.replace(/\[([^\]]+)\]\((\/[a-z0-9\-\/#?=&.]*|https:\/\/[^\s)]+)\)/gi, function (m, txt, url) {
      var u = url.charAt(0) === '/' ? page(url.replace(/\/$/, '') || '/') : url;
      return (
        '<a href="' +
        u +
        '"' +
        (url.charAt(0) === '/' ? '' : ' target="_blank" rel="noopener noreferrer"') +
        '>' +
        txt +
        '</a>'
      );
    });
    t = t.replace(
      /(^|[\s(])\/(labels|courier-tracking|meesho-profit-calculator|meesho-gst-return|blog)\b(?![^<]*<\/a>)/g,
      function (m, pre, p) {
        return (
          pre +
          '<a href="' +
          page('/' + p) +
          '">' +
          {
            labels: 'Label tools',
            'courier-tracking': 'Courier tracking',
            'meesho-profit-calculator': 'Profit calculator',
            'meesho-gst-return': 'GST return helper',
            blog: 'Blog',
          }[p] +
          '</a>'
        );
      }
    );
    return t;
  }
  function fmtText(src, plain) {
    var lines = String(src).replace(/\r/g, '').split('\n'),
      out = '',
      l2 = null;
    function close() {
      if (l2) {
        out += '</' + l2 + '>';
        l2 = null;
      }
    }
    lines.forEach(function (l) {
      var ul = /^\s*[-*•]\s+(.*)$/.exec(l),
        ol = /^\s*\d+[.)]\s+(.*)$/.exec(l);
      if (ul || ol) {
        var tag = ul ? 'ul' : 'ol';
        if (l2 !== tag) {
          close();
          out += '<' + tag + '>';
          l2 = tag;
        }
        out += '<li>' + inline((ul || ol)[1], plain) + '</li>';
        return;
      }
      close();
      if (!l.trim()) {
        out += '<div class="gap"></div>';
        return;
      }
      out += '<p>' + inline(l, plain) + '</p>';
    });
    close();
    return out;
  }

  /* ---------- parcel cards ---------- */
  function fmtDate(t) {
    if (!t) return '';
    var d = new Date(t);
    if (isNaN(d.getTime())) return String(t);
    return /^\d{4}-\d{2}-\d{2}$/.test(String(t))
      ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  }
  function tone(c) {
    if (!c.found) return 'none';
    var t = (c.status || '').toLowerCase();
    if (/out for delivery/.test(t)) return 'go';
    if (/undeliver|not delivered|attempt|fail|cancel|lost|damag|refus/.test(t)) return 'bad';
    if (/return|rto/.test(t)) return 'warn';
    if (/deliver/.test(t)) return 'ok';
    return 'go';
  }
  function parcel(c) {
    var co = CO[c.courier] || ['', ''],
      tn = tone(c);
    var head =
      '<div class="top">' +
      (co[1] ? '<img src="' + co[1] + '" width="24" height="24" alt="">' : '') +
      '<b>' +
      esc(c.tracking_number) +
      '</b><span class="chip ' +
      tn +
      '">' +
      esc(c.found ? c.status || 'Status available' : 'Not found') +
      '</span></div>';
    if (!c.found)
      return (
        '<div class="as-parcel ' +
        tn +
        '">' +
        head +
        '<p class="sub">' +
        esc(c.message || 'We could not find this number.') +
        '</p></div>'
      );
    var meta = [];
    if (co[0]) meta.push(esc(co[0]));
    if (c.expected_delivery) meta.push('Expected ' + esc(fmtDate(c.expected_delivery)));
    if (c.last_location) meta.push('Last seen ' + esc(c.last_location));
    var ev = (c.events || [])
      .slice(0, 3)
      .map(function (e) {
        return (
          '<li><b>' +
          esc(e.event || 'Update') +
          '</b><span>' +
          esc([e.location, fmtDate(e.time)].filter(Boolean).join(' · ')) +
          '</span></li>'
        );
      })
      .join('');
    return (
      '<div class="as-parcel ' +
      tn +
      '">' +
      head +
      (meta.length ? '<p class="sub">' + meta.join(' · ') + '</p>' : '') +
      (ev ? '<ol>' + ev + '</ol>' : '') +
      '<a class="more" href="' +
      page('/courier-tracking') +
      '?awb=' +
      encodeURIComponent(c.tracking_number) +
      '">Full history →</a></div>'
    );
  }
  function cardsHtml(cards) {
    return cards && cards.length ? '<div class="as-cards">' + cards.map(parcel).join('') + '</div>' : '';
  }

  /* ---------- generative UI: small interactive apps that open inside the chat ---------- */
  var WLAB = { track: 'Track a parcel', profit: 'Work out profit', price: 'Find the right price' };
  var INTRO = {
    track: 'Sure. Enter your tracking number below and I will check it.',
    profit: 'Let’s work it out. Fill in your numbers below.',
    price: 'Let’s find the right price. Fill in your numbers below.',
  };
  var FIELDS = [
    ['cost', 'Product cost', 'product_cost'],
    ['price', 'Selling price', 'selling_price'],
    ['ship', 'Shipping fee', 'shipping_fee'],
    ['pack', 'Packaging', 'packaging'],
    ['ret', 'Returns %', 'return_rate_percent'],
  ];
  var wIcon = {
    track: '<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7z"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    profit: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    price:
      '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  };
  var TOOLS = {
    labels_trim: [
      'Label cropper',
      'Remove the empty space under every label and invoice.',
      '/labels?task=trim',
      'crop',
    ],
    labels_pickup: [
      'Pickup sorting',
      'Labels grouped by courier, with one PDF per courier.',
      '/labels?task=pickup',
      'crop',
    ],
    labels_sku: ['SKU sorting', 'All labels in one list, SKU from Z to A.', '/labels?task=sku', 'crop'],
    profit: [
      'Profit calculator',
      'Full profit and price calculator for your products.',
      '/meesho-profit-calculator',
      'profit',
    ],
    gst: ['GST return helper', 'Your Meesho GST files as GSTR-1 and GSTR-3B numbers.', '/meesho-gst-return', 'crop'],
    tracking: ['Courier tracking', 'Track many parcels at once, with full history.', '/courier-tracking', 'track'],
    blog: ['Seller guides', 'Simple guides for Meesho and online sellers.', '/blog', 'crop'],
  };
  wIcon.crop =
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>';
  var num = function (v) {
    var k = parseFloat(String(v == null ? '' : v).replace(/[₹,\s%]/g, ''));
    return isFinite(k) && k >= 0 ? k : null;
  };
  var rs = function (v) {
    return (
      '₹' +
      Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: Number(v) % 1 ? 2 : 0 })
    );
  };
  var pc = function (v) {
    return Math.round(Number(v) * 100) / 100 + '%';
  };
  function newU(w, props) {
    var u = { w: w, vals: {} };
    props = props || {};
    if (w === 'link') {
      u.tool = TOOLS[props.tool] ? props.tool : 'labels_trim';
      return u;
    }
    if (w === 'track') {
      u.vals.ids = String(props.value || '');
    } else {
      var v = props.v || {};
      FIELDS.forEach(function (f) {
        if (v[f[2]] != null && isFinite(v[f[2]])) u.vals[f[0]] = String(v[f[2]]);
      });
      if (v.target_margin_percent != null && isFinite(v.target_margin_percent))
        u.vals.margin = String(v.target_margin_percent);
      if (v.gst_rate_percent != null && isFinite(v.gst_rate_percent)) u.vals.gst = String(v.gst_rate_percent);
    }
    return u;
  }
  function wField(name, label, val, pre, ph) {
    return (
      '<label class="f"><span>' +
      label +
      '</span><span class="in">' +
      (pre ? '<i>' + pre + '</i>' : '') +
      '<input name="' +
      name +
      '" type="text" inputmode="decimal" autocomplete="off" value="' +
      esc(val || '') +
      '" placeholder="' +
      esc(ph || '') +
      '"></span></label>'
    );
  }
  function wResult(u) {
    var h = '';
    if (u.err) h += '<p class="err" role="alert">' + esc(u.err) + '</p>';
    if (u.w === 'track') {
      if (u.cards && u.cards.length)
        h +=
          cardsHtml(u.cards) +
          '<div class="acts"><button type="button" class="ghost" data-wask="track">Ask the assistant about this</button><a href="' +
          page('/courier-tracking') +
          '">Track more →</a></div>';
    } else if (u.res) {
      var r = u.res,
        pos = (u.w === 'price' ? r.profit_per_order : r.profit_per_order) >= 0;
      if (u.w === 'price')
        h +=
          '<div class="out"><div class="big"><span>Sell at</span><b>' +
          rs(r.selling_price) +
          '</b></div><div class="kv"><div><span>Profit per order</span><b class="' +
          (pos ? 'pos' : 'neg') +
          '">' +
          rs(r.profit_per_order) +
          '</b></div><div><span>Break-even returns</span><b>' +
          pc(r.breakeven_return_rate_percent) +
          '</b></div></div><p class="note">This price gives you a ' +
          pc(r.target_margin_percent) +
          ' margin after fees, shipping and returns. Above ' +
          pc(r.breakeven_return_rate_percent) +
          ' returns you stop making profit.</p>';
      else
        h +=
          '<div class="out"><div class="big ' +
          (pos ? 'pos' : 'neg') +
          '"><span>Profit per order</span><b>' +
          rs(r.profit_per_order) +
          '</b></div><div class="kv"><div><span>Margin</span><b>' +
          pc(r.margin_percent_on_price) +
          '</b></div><div><span>Break-even returns</span><b>' +
          pc(r.breakeven_return_rate_percent) +
          '</b></div></div><p class="note">A delivered order earns ' +
          rs(r.profit_on_delivered_order) +
          '; a returned one costs you ' +
          rs(Math.abs(r.loss_on_returned_order)) +
          '. Above ' +
          pc(r.breakeven_return_rate_percent) +
          ' returns you stop making profit.</p>';
      h +=
        '<div class="acts"><button type="button" class="ghost" data-wask="calc">Ask the assistant about this</button><a href="' +
        page('/meesho-profit-calculator') +
        '">Open full calculator →</a></div></div>';
    }
    return h;
  }
  function widgetHtml(u, j) {
    var w = u.w,
      v = u.vals || {},
      body;
    if (w === 'link') {
      var T = TOOLS[u.tool] || TOOLS.labels_trim,
        href =
          T[2].charAt(0) === '/'
            ? page(T[2].split('?')[0]) + (T[2].indexOf('?') > 0 ? '?' + T[2].split('?')[1] : '')
            : T[2];
      return (
        '<div class="as-w link' +
        (popNext ? ' pop' : '') +
        '" data-w="link" data-u="' +
        j +
        '"><div class="lk"><span class="ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        (wIcon[T[3]] || wIcon.crop) +
        '</svg></span><div><b>' +
        esc(T[0]) +
        '</b><span>' +
        esc(T[1]) +
        '</span></div><a class="open-btn" href="' +
        href +
        '" target="_blank" rel="noopener">Open<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg></a></div></div>'
      );
    }
    if (w === 'track') {
      body =
        '<form class="bd" novalidate><label class="f"><span>Tracking number</span><span class="in"><input name="ids" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" value="' +
        esc(v.ids || '') +
        '" placeholder="e.g. SF4577197784FPL"></span></label><p class="hint">Delhivery, Valmo, Shadowfax, Shiprocket or India Post. You can add up to 5 numbers.</p><button class="wgo" type="submit">' +
        (u.cards ? 'Check again' : 'Track') +
        '</button></form>';
    } else {
      var gv = v.gst || '5';
      body =
        '<div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="' +
        (w === 'profit') +
        '" data-wtab="profit">Profit</button><button type="button" role="tab" aria-selected="' +
        (w === 'price') +
        '" data-wtab="price">Price</button></div>' +
        '<form class="bd" novalidate><div class="grid">' +
        wField('cost', 'Product cost', v.cost, '₹', 'e.g. 150') +
        (w === 'price'
          ? wField('margin', 'Margin you want', v.margin, '%', 'e.g. 15')
          : wField('price', 'Selling price', v.price, '₹', 'e.g. 249')) +
        wField('ship', 'Shipping fee', v.ship, '₹', 'e.g. 55') +
        wField('pack', 'Packaging', v.pack, '₹', 'e.g. 6') +
        wField('ret', 'Returns', v.ret, '%', 'e.g. 15') +
        '<label class="f"><span>GST</span><span class="in"><select name="gst">' +
        [
          ['5', '5%'],
          ['12', '12%'],
          ['18', '18%'],
          ['0', '0%'],
          ['none', 'Not registered'],
        ]
          .map(function (o) {
            return '<option value="' + o[0] + '"' + (String(gv) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
          })
          .join('') +
        '</select></span></label></div>' +
        '<p class="hint">Prices include GST. Leave shipping, packaging or returns empty if they do not apply.</p><button class="wgo" type="submit">' +
        (u.res ? 'Calculate again' : w === 'price' ? 'Find the price' : 'Calculate') +
        '</button></form>';
    }
    return (
      '<div class="as-w' +
      (popNext ? ' pop' : '') +
      '" data-w="' +
      w +
      '" data-u="' +
      j +
      '"><div class="hd"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      wIcon[w] +
      '</svg><b>' +
      (w === 'track' ? 'Track a parcel' : 'Profit &amp; price') +
      '</b></div>' +
      body +
      '<div class="res" aria-live="polite">' +
      wResult(u) +
      '</div></div>'
    );
  }
  function uiHtml(list) {
    return list && list.length ? '<div class="as-ui">' + list.map(widgetHtml).join('') + '</div>' : '';
  }
  function uOf(el) {
    var wEl = el.closest('.as-w'),
      row = el.closest('.as-msg');
    if (!wEl || !row) return null;
    var j = +wEl.dataset.u,
      list = row.classList.contains('live') ? liveUi || [] : ((cur && cur.messages[+row.dataset.i]) || {}).ui || [];
    return list[j] ? { u: list[j], j: j, wEl: wEl, live: row.classList.contains('live') } : null;
  }
  function repaint(o) {
    o.wEl.outerHTML = widgetHtml(o.u, o.j);
  }
  function postTool(tool, args) {
    return fetch('/api/tool', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tool: tool, args: args }),
    }).then(function (r) {
      return r
        .json()
        .catch(function () {
          return {};
        })
        .then(function (j) {
          if (!r.ok) throw { friendly: j.error };
          return j;
        });
    });
  }
  function runWidget(o, form) {
    var u = o.u,
      fd = new FormData(form),
      btn = form.querySelector('.wgo'),
      fail = function (e) {
        u.err = (e && e.friendly) || 'Sorry, that did not work. Please try again.';
        repaint(o);
      };
    FIELDS.concat([['ids'], ['margin'], ['gst']]).forEach(function (f) {
      if (fd.has(f[0])) u.vals[f[0]] = String(fd.get(f[0]));
    });
    u.err = null;
    if (u.w === 'track') {
      var ids = [];
      String(u.vals.ids || '')
        .split(/[\s,;]+/)
        .forEach(function (x) {
          if (x && ids.indexOf(x) < 0) ids.push(x);
        });
      ids = ids.slice(0, 5);
      if (
        !ids.length ||
        ids.some(function (x) {
          return !/^[A-Za-z0-9_-]{6,40}$/.test(x);
        })
      ) {
        u.err = ids.length
          ? 'That does not look like a tracking number. Please check it and try again.'
          : 'Please enter a tracking number.';
        u.cards = null;
        return repaint(o);
      }
      btn.disabled = true;
      btn.textContent = 'Checking…';
      return postTool('parcel', { ids: ids }).then(function (j) {
        if (j.error) {
          u.err = j.error;
          u.cards = null;
        } else {
          u.cards = (j.cards || []).map(function (c) {
            c.events = (c.events || []).slice(0, 3);
            return c;
          });
        }
        repaint(o);
        if (!o.live) save();
      }, fail);
    }
    var v = u.vals,
      cost = num(v.cost),
      price = num(v.price),
      m = num(v.margin);
    if (!cost || (u.w === 'profit' && !price) || (u.w === 'price' && !m)) {
      u.err =
        u.w === 'profit'
          ? 'Please enter your product cost and selling price.'
          : 'Please enter your product cost and the margin you want.';
      u.res = null;
      return repaint(o);
    }
    var a = {
      product_cost: cost,
      shipping_fee: num(v.ship) || 0,
      packaging: num(v.pack) || 0,
      return_rate_percent: num(v.ret) || 0,
    };
    if (v.gst === 'none') a.gst_registered = false;
    else a.gst_rate_percent = num(v.gst == null || v.gst === '' ? '5' : v.gst);
    if (u.w === 'profit') a.selling_price = price;
    else a.target_margin_percent = m;
    btn.disabled = true;
    btn.textContent = 'Working it out…';
    return postTool(u.w, a).then(function (j) {
      if (j.error) {
        u.err = j.error;
        u.res = null;
      } else u.res = j;
      repaint(o);
      if (!o.live) save();
    }, fail);
  }
  function askAbout(o, kind) {
    var u = o.u,
      t;
    if (kind === 'track') {
      var c =
        (u.cards || []).filter(function (x) {
          return x.found;
        })[0] || (u.cards || [])[0];
      if (!c) return;
      t = c.found
        ? 'What does the status of parcel ' + c.tracking_number + ' mean, and what should I do next?'
        : 'My parcel ' + c.tracking_number + ' was not found. What should I do?';
    } else {
      var r = u.res,
        v = u.vals;
      if (!r) return;
      var base =
        'My product cost is ' +
        rs(num(v.cost)) +
        (num(v.ship) ? ', shipping ' + rs(num(v.ship)) : '') +
        (num(v.pack) ? ', packaging ' + rs(num(v.pack)) : '') +
        (num(v.ret) ? ' and returns are ' + pc(num(v.ret)) : '') +
        '. ';
      t =
        u.w === 'price'
          ? base +
            'At a selling price of ' +
            rs(r.selling_price) +
            ' I make ' +
            rs(r.profit_per_order) +
            ' per order. How can I improve it?'
          : base +
            'At a selling price of ' +
            rs(num(v.price)) +
            ' I make ' +
            rs(r.profit_per_order) +
            ' per order (' +
            pc(r.margin_percent_on_price) +
            ' margin). How can I improve it?';
    }
    submit(t);
  }
  function openWidget(w) {
    if (busy || !WLAB[w]) return;
    if (!cur) {
      cur = { id: uid(), updated: Date.now(), messages: [] };
      chats.unshift(cur);
    }
    cur.messages.push({ role: 'assistant', local: true, content: INTRO[w], ui: [newU(w)] });
    cur.updated = Date.now();
    save();
    stick = true;
    popNext = true;
    show(cur);
    popNext = false;
    closeSide();
    var f = log.querySelector('.as-msg:last-child .as-w input');
    if (f)
      setTimeout(function () {
        try {
          f.focus({ preventScroll: true });
        } catch (e) {
          f.focus();
        }
      }, 50);
  }

  /* ---------- storage: many conversations, device only ---------- */
  function load() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(c) ? c : [];
    } catch (e) {
      return [];
    }
  }
  function save() {
    chats.sort(function (a, b) {
      return b.updated - a.updated;
    });
    chats = chats.slice(0, MAX_CHATS);
    try {
      localStorage.setItem(KEY, JSON.stringify(chats));
    } catch (e) {
      try {
        chats = chats.slice(0, 10);
        localStorage.setItem(KEY, JSON.stringify(chats));
      } catch (x) {}
    }
  }
  var TRACK_LIKE = /\b(?:SF\d{6,}|[A-Z]{2}\d{9}IN|SHK\d{6,}|(?:VL|M)\d{8,}|\d{12,16})\b/i;
  function tagOf(c) {
    var t = c.messages
      .filter(function (m) {
        return m.role === 'user';
      })
      .map(function (m) {
        return m.content;
      })
      .join(' ');
    var ws = c.messages
      .filter(function (m) {
        return m.ui && m.ui.length;
      })
      .map(function (m) {
        return m.ui[0].w;
      })
      .join(' ');
    if (!t && ws) {
      return /track/.test(ws) ? ['PARCEL', 'p'] : ['PROFIT', 'm'];
    }
    if (TRACK_LIKE.test(t) || /\b(parcel|track|awb|courier|delivery|delivered)\b/i.test(t)) return ['PARCEL', 'p'];
    if (/\b(profit|margin|price|cost|gst|return rate)\b/i.test(t)) return ['PROFIT', 'm'];
    if (/\b(label|crop|sort|sku|pdf)\b/i.test(t)) return ['LABELS', 'l'];
    return null;
  }
  var titleOf = function (c) {
    var m = c.messages.filter(function (x) {
      return x.role === 'user';
    })[0];
    if (m) return m.content.replace(/\s+/g, ' ').slice(0, 90);
    var w = c.messages.filter(function (x) {
      return x.ui && x.ui.length;
    })[0];
    return w ? WLAB[w.ui[0].w] || 'New chat' : 'New chat';
  }; // the screen cuts it with an ellipsis, never mid-word

  /* ---------- sidebar ---------- */
  function dayLabel(ts) {
    var d = new Date(ts),
      n = new Date(),
      s = function (x) {
        return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
      };
    var diff = Math.round((s(n) - s(d)) / 86400000);
    return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : 'Earlier';
  }
  function renderList() {
    var q = filter.toLowerCase(),
      items = chats.filter(function (c) {
        return (
          c.messages.length &&
          (!q ||
            titleOf(c).toLowerCase().indexOf(q) >= 0 ||
            c.messages.some(function (m) {
              return m.content.toLowerCase().indexOf(q) >= 0;
            }))
        );
      });
    if (!items.length) {
      list.innerHTML =
        '<p class="empty">' + (q ? 'No chats match “' + esc(filter) + '”.' : 'Your chats will appear here.') + '</p>';
      return;
    }
    var html = '',
      last = '';
    items.forEach(function (c) {
      var g = dayLabel(c.updated),
        tg = tagOf(c);
      if (g !== last) {
        html += '<h4>' + g + '</h4>';
        last = g;
      }
      html +=
        '<div class="row' +
        (cur && cur.id === c.id ? ' on' : '') +
        '"><button type="button" class="open" data-id="' +
        c.id +
        '"' +
        (cur && cur.id === c.id ? ' aria-current="true"' : '') +
        '>' +
        (tg ? '<span class="tag ' + tg[1] + '">' + tg[0] + '</span>' : '') +
        '<span class="ttl">' +
        esc(titleOf(c)) +
        '</span></button><button type="button" class="del" data-del="' +
        c.id +
        '" aria-label="Delete this chat">×</button></div>';
    });
    list.innerHTML = html;
  }

  /* ---------- scrolling that does not fight the reader ---------- */
  function nearBottom() {
    return bodyEl.scrollHeight - bodyEl.scrollTop - bodyEl.clientHeight < 90;
  }
  function toBottom(smooth) {
    bodyEl.scrollTo({ top: bodyEl.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }
  function follow() {
    if (stick) toBottom(false);
    else jump.hidden = false;
  }
  bodyEl.addEventListener('scroll', function () {
    stick = nearBottom();
    if (stick) jump.hidden = true;
  });
  jump.addEventListener('click', function () {
    stick = true;
    jump.hidden = true;
    toBottom(true);
  });

  /* ---------- messages ---------- */
  var AV = '<span class="av"><img src="logo-mark.svg" width="20" height="20" alt=""></span>';
  function actions(isLast) {
    var h =
      '<button type="button" data-act="copy" aria-label="Copy answer">' + ICON.copy + '<span>Copy</span></button>';
    if (isLast && !busy)
      h +=
        '<button type="button" data-act="redo" aria-label="Answer again">' +
        ICON.redo +
        '<span>Regenerate</span></button>';
    return '<div class="as-act">' + h + '</div>';
  }
  function bubble(m, isLast, i) {
    var row = document.createElement('div');
    row.className = 'as-msg ' + m.role + (m.err ? ' err' : '');
    row.dataset.i = i;
    if (m.role === 'user') {
      row.innerHTML = '<div class="bub"><p>' + esc(m.content).replace(/\n/g, '<br>') + '</p></div>';
    } else
      row.innerHTML =
        AV +
        '<div class="bub"><div class="txt">' +
        fmtText(m.content, m.plain) +
        (m.stopped
          ? '<p style="color:#8d97ab;font-size:13px;margin-top:6px">' +
            (m.stopped === 'err' ? 'The answer was cut short. Please try again.' : 'Stopped') +
            '</p>'
          : '') +
        '</div>' +
        cardsHtml(m.cards) +
        uiHtml(m.ui) +
        (m.err ? '' : actions(isLast && !m.local && !m.plain)) +
        '</div>';
    log.appendChild(row);
    return row;
  }
  function followups(m) {
    if (!m || m.err || m.role !== 'assistant' || m.stopped) return [];
    var t = m.tools || [],
      c = m.cards && m.cards[0],
      out = [];
    if (t.indexOf('track_parcel') >= 0 || c) {
      if (c && c.found) {
        out.push({ t: 'What does this status mean?' });
        out.push({ t: 'Track another parcel', fill: 'Tracking number: ' });
      } else out.push({ t: 'Where do I find my tracking number?' });
    }
    if (t.indexOf('calculate_profit') >= 0) {
      out.push({ t: 'What if my returns are 25%?' });
      out.push({ t: 'What price gives me a 15% margin?' });
    }
    if (t.indexOf('suggest_price') >= 0) {
      out.push({ t: 'What if I want a 20% margin?' });
      out.push({ t: 'How can I cut my returns?' });
    }
    return out.slice(0, 3);
  }
  function renderFups(m) {
    var f = busy ? [] : followups(m);
    fupsEl.hidden = !f.length;
    fupsEl.innerHTML = f
      .map(function (x) {
        return (
          '<button type="button" ' +
          (x.fill ? 'data-fill="' + esc(x.fill) + '"' : 'data-send="' + esc(x.t) + '"') +
          '>' +
          esc(x.t) +
          '</button>'
        );
      })
      .join('');
  }
  function show(c) {
    cur = c;
    log.innerHTML = '';
    var has = c && c.messages.length;
    main.classList.toggle('empty', !has);
    fit();
    crumb.textContent = has ? titleOf(c) : 'New chat';
    if (has) {
      if (!c.messages[0].local) {
        var welcome = document.createElement('div');
        welcome.className = 'as-msg assistant';
        welcome.innerHTML = AV + '<div class="bub"><div class="txt">' + fmtText(WELCOME) + '</div></div>';
        log.appendChild(welcome);
      }
      var lastA = -1;
      c.messages.forEach(function (m, i) {
        if (m.role === 'assistant') lastA = i;
      });
      c.messages.forEach(function (m, i) {
        bubble(m, i === lastA, i);
      });
    }
    renderFups(has ? c.messages[c.messages.length - 1] : null);
    renderList();
    if (stick) toBottom(false);
  }
  function newChat() {
    if (busy) return;
    cur = null;
    filter = '';
    $('#asSearch').value = '';
    stick = true;
    show(null);
    closeSide();
    input.value = '';
    fit();
    input.focus();
  }

  /* ---------- Google sign-in (Supabase Auth). Signed-in visitors only; the server checks the login again on every message ---------- */
  var CFG = window.SELLERONE_CONFIG || {},
    sbc = null,
    user = null,
    authReady = false,
    PEND = 's1_pending';
  var modal = $('#asModal'),
    acct = $('#asAcct');
  function sb() {
    if (sbc) return sbc;
    if (!window.supabase || !CFG.supabaseUrl || !CFG.supabaseKey) return null;
    try {
      sbc = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce',
          storageKey: 's1_auth',
        },
      });
    } catch (e) {
      sbc = null;
    }
    return sbc;
  }
  function who(s) {
    if (!s || !s.user) return null;
    var m = s.user.user_metadata || {};
    return {
      id: s.user.id,
      name: m.full_name || m.name || (s.user.email || '').split('@')[0] || 'You',
      email: s.user.email || '',
      pic: m.avatar_url || m.picture || '',
    };
  }
  function renderAuth() {
    if (user) closeModal();
    if (!authReady) {
      acct.innerHTML = '';
      return;
    }
    if (user) {
      var pic = user.pic
        ? '<img src="' + esc(user.pic) + '" width="32" height="32" alt="" referrerpolicy="no-referrer">'
        : '<span class="ph">' + esc((user.name || '?').charAt(0).toUpperCase()) + '</span>';
      acct.innerHTML =
        '<div class="me">' +
        pic +
        '<span class="nm"><b>' +
        esc(user.name) +
        '</b><small>' +
        esc(user.email) +
        '</small></span></div><button type="button" id="asOut">Sign out</button>';
    } else acct.innerHTML = '<button type="button" class="in" id="asIn2">Sign in with Google</button>';
  }
  function signIn() {
    var c = sb();
    if (!c) {
      alert('Sign-in is not available right now. Please try again later.');
      return;
    }
    c.auth
      .signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
      })
      .then(function (r) {
        if (r && r.error) alert('Sign-in did not start. Please try again.');
      });
  }
  function signOut() {
    var c = sb();
    if (!c) return;
    c.auth.signOut().then(function () {
      chats = [];
      cur = null;
      try {
        localStorage.removeItem(KEY);
        sessionStorage.removeItem(PEND);
      } catch (e) {}
      user = null;
      renderAuth();
      show(null);
    }); // chats live on this device, so they go when you sign out
  }
  function needSignIn(text) {
    if (text) {
      try {
        sessionStorage.setItem(PEND, text);
      } catch (e) {}
    }
    openModal();
  }

  /* Google's own sign-in button (Google Identity Services). The result goes to Supabase, so Google shows OUR site address instead of the Supabase one. */
  var GID = CFG.googleClientId,
    gisOn = false,
    gisLoading = false,
    nonceRaw = '';
  function hex(buf) {
    return Array.prototype.map
      .call(new Uint8Array(buf), function (x) {
        return ('0' + x.toString(16)).slice(-2);
      })
      .join('');
  }
  function loadGis() {
    return new Promise(function (ok, no) {
      if (window.google && google.accounts && google.accounts.id) return ok();
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = function () {
        ok();
      };
      s.onerror = function () {
        no();
      };
      document.head.appendChild(s);
      setTimeout(function () {
        no();
      }, 8000);
    });
  }
  function mountGoogle() {
    var slot = $('#sgGoogle'),
      fb = $('#asSignIn');
    if (!GID || !slot || !window.crypto || !crypto.subtle || gisOn || gisLoading) return;
    gisLoading = true;
    loadGis()
      .then(function () {
        var a = new Uint8Array(16);
        crypto.getRandomValues(a);
        nonceRaw = hex(a);
        return crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonceRaw));
      })
      .then(function (h) {
        google.accounts.id.initialize({
          client_id: GID,
          callback: onGoogle,
          nonce: hex(h),
          auto_select: false,
          use_fedcm_for_prompt: true,
          itp_support: true,
        });
        slot.innerHTML = '';
        slot.hidden = false;
        google.accounts.id.renderButton(slot, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          width: Math.max(200, Math.min(380, Math.round(slot.clientWidth || 340))),
        });
        fb.hidden = true;
        gisOn = true;
        gisLoading = false;
      })
      .catch(function () {
        gisLoading = false;
        slot.hidden = true;
        fb.hidden = false;
      }); // Google's script is blocked or offline: the redirect button stays
  }
  function onGoogle(resp) {
    var c = sb(),
      st = $('#sgStatus'),
      slot = $('#sgGoogle');
    if (!c || !resp || !resp.credential) return;
    slot.hidden = true;
    st.textContent = 'Signing you in…';
    st.hidden = false;
    c.auth.signInWithIdToken({ provider: 'google', token: resp.credential, nonce: nonceRaw }).then(
      function (r) {
        if (r && r.error) {
          st.textContent = 'Sign-in did not work. Please try again.';
          gisOn = false;
          setTimeout(function () {
            st.hidden = true;
            mountGoogle();
          }, 1600);
        }
      },
      function () {
        st.textContent = 'Sign-in did not work. Please try again.';
        gisOn = false;
        setTimeout(function () {
          st.hidden = true;
          mountGoogle();
        }, 1600);
      }
    );
  }
  var lastFocus = null;
  function openModal() {
    if (!modal || !modal.hidden) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('sg-open');
    requestAnimationFrame(function () {
      modal.classList.add('on');
      mountGoogle();
      var g = $('#asSignIn');
      if (g && !g.hidden) g.focus();
    });
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.classList.remove('on');
    document.body.classList.remove('sg-open');
    setTimeout(function () {
      modal.hidden = true;
    }, 180);
    try {
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    } catch (e) {}
  }
  function takePending() {
    var t = '';
    try {
      t = sessionStorage.getItem(PEND) || '';
      sessionStorage.removeItem(PEND);
    } catch (e) {}
    return t;
  }
  function token() {
    var c = sb();
    return c
      ? c.auth.getSession().then(function (r) {
          return r && r.data && r.data.session ? r.data.session.access_token : '';
        })
      : Promise.resolve('');
  }
  (function initAuth() {
    var c = sb();
    if (!c) {
      authReady = true;
      user = null;
      renderAuth();
      return;
    }
    c.auth.onAuthStateChange(function (ev, s) {
      user = who(s);
      authReady = true;
      renderAuth();
      if (ev === 'SIGNED_IN' && user) {
        var t = takePending();
        if (t && !busy)
          setTimeout(function () {
            submit(t);
          }, 250);
      }
    });
    c.auth.getSession().then(
      function (r) {
        user = who(r && r.data && r.data.session);
        authReady = true;
        renderAuth();
        if (/[?&]code=/.test(location.search) || /[#&]access_token=/.test(location.hash))
          try {
            history.replaceState(null, '', location.pathname);
          } catch (e) {}
        if (user) {
          var t = takePending();
          if (t && !busy)
            setTimeout(function () {
              submit(t);
            }, 250);
        }
      },
      function () {
        authReady = true;
        renderAuth();
      }
    );
  })();

  /* ---------- sending, streaming, stopping ---------- */
  function setBusy(b) {
    busy = b;
    form.classList.toggle('busy', b);
    input.disabled = false;
    send.disabled = false;
    send.setAttribute('aria-label', b ? 'Stop answering' : 'Send message');
    if (!b) {
      input.focus();
    }
  }
  function fit() {
    input.style.height = 'auto';
    var min = main.classList.contains('empty')
      ? innerWidth > 900 && innerHeight <= 800
        ? 64
        : innerHeight <= 760
          ? 60
          : innerWidth <= 900
            ? 76
            : 96
      : 56;
    input.style.height = Math.min(220, Math.max(min, input.scrollHeight)) + 'px';
  }
  function statusHtml(t) {
    return (
      '<span class="road">' +
      TRUCK +
      '</span><span>' +
      esc(t) +
      '</span><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>'
    );
  }

  function ask(mine, req, statusText) {
    main.classList.remove('empty');
    stick = true;
    show(mine);
    var row = document.createElement('div');
    row.className = 'as-msg assistant live';
    row.innerHTML =
      AV +
      '<div class="bub"><div class="txt"></div><div class="as-cardslot"></div><div class="as-uislot"></div><div class="as-status">' +
      statusHtml(statusText || 'Thinking…') +
      '</div></div>';
    log.appendChild(row);
    toBottom(false);
    fupsEl.hidden = true;
    var txt = row.querySelector('.txt'),
      slot = row.querySelector('.as-cardslot'),
      uislot = row.querySelector('.as-uislot'),
      st = row.querySelector('.as-status');
    var live = { text: '', cards: [], tools: [], ui: [], err: null, done: false };
    liveUi = live.ui;
    function paint() {
      var h = fmtText(live.text, !!req);
      if (live.text && !live.done) h = h.replace(/<\/(p|li)>(?![\s\S]*<\/(p|li)>)/, '<span class="cur"></span></$1>');
      txt.innerHTML = h;
      slot.innerHTML = cardsHtml(live.cards);
      follow();
    }
    function setStatus(t) {
      if (!st.parentNode) row.querySelector('.bub').appendChild(st);
      st.innerHTML = statusHtml(t);
      follow();
    }
    function on(ev) {
      if (ev.type === 'status') {
        if (!live.text) setStatus(ev.text);
      } else if (ev.type === 'delta') {
        if (st.parentNode) st.remove();
        live.text += ev.text;
        paint();
      } else if (ev.type === 'ui') {
        if (live.ui.length < 2) {
          var u = newU(ev.widget, ev.props);
          live.ui.push(u);
          popNext = true;
          uislot.insertAdjacentHTML('beforeend', widgetHtml(u, live.ui.length - 1));
          popNext = false;
          follow();
        }
      } else if (ev.type === 'cards') {
        live.cards = ev.cards || [];
        paint();
      } else if (ev.type === 'done') {
        if (!live.ui.length) {
          var tx = live.text || ev.reply || '';
          var k = /\/labels\b/.test(tx)
            ? /pickup/i.test(tx)
              ? 'labels_pickup'
              : /\bsku\b/i.test(tx)
                ? 'labels_sku'
                : 'labels_trim'
            : /\/meesho-profit-calculator/.test(tx)
              ? 'profit'
              : /\/meesho-gst-return/.test(tx)
                ? 'gst'
                : /\/courier-tracking/.test(tx)
                  ? 'tracking'
                  : /\/blog\b/.test(tx)
                    ? 'blog'
                    : '';
          if (k) {
            var lu = newU('link', { tool: k });
            live.ui.push(lu);
            popNext = true;
            uislot.insertAdjacentHTML('beforeend', widgetHtml(lu, 0));
            popNext = false;
          }
        }
        live.done = true;
        live.tools = ev.tools || [];
        if (ev.cards) live.cards = ev.cards;
        if (ev.reply && !live.text) live.text = ev.reply;
        if (ev.left != null)
          live.text +=
            '\n\nYou have ' + ev.left + ' file ' + (ev.left === 1 ? 'analysis' : 'analyses') + ' left this month.';
      } else if (ev.type === 'error' && ev.code === 'auth_required') {
        authFail = true;
      } else if (ev.type === 'error') {
        live.err = ev.error || 'Sorry, something went wrong. Please try again.';
      }
    }
    ctrl = new AbortController();
    setBusy(true);
    var payload = mine.messages
      .map(function (m) {
        return { role: m.role, content: m.content };
      })
      .filter(function (m) {
        return m.content && !m.local;
      })
      .slice(-12);
    var stopped = false,
      authFail = false;
    return (req ? req(ctrl.signal) : Promise.resolve(null))
      .then(function (p) {
        return token().then(function (tk) {
          return fetch(p ? p.url : '/api/chat', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: tk ? 'Bearer ' + tk : '' },
            body: JSON.stringify(p ? p.body : { stream: true, messages: payload }),
            signal: ctrl.signal,
          });
        });
      })
      .then(function (r) {
        if (!r.ok || !/event-stream/i.test(r.headers.get('content-type') || '')) {
          return r
            .json()
            .catch(function () {
              return {};
            })
            .then(function (j) {
              throw { friendly: j.error || 'Sorry, something went wrong. Please try again.', code: j.code };
            });
        }
        var rd = r.body.getReader(),
          dec = new TextDecoder(),
          buf = '';
        function pump() {
          return rd.read().then(function (x) {
            if (x.done) return;
            buf += dec.decode(x.value, { stream: true });
            var i;
            while ((i = buf.indexOf('\n\n')) >= 0) {
              var chunk = buf.slice(0, i);
              buf = buf.slice(i + 2);
              chunk.split('\n').forEach(function (l) {
                if (l.indexOf('data:') === 0) {
                  try {
                    on(JSON.parse(l.slice(5)));
                  } catch (e) {}
                }
              });
            }
            return pump();
          });
        }
        return pump();
      })
      .catch(function (e) {
        if (e && e.name === 'AbortError') {
          stopped = true;
        } else if (e && e.code === 'auth_required') authFail = true;
        else
          live.err =
            (e && e.friendly) || 'I could not reach the assistant. Please check your connection and try again.';
      })
      .then(function () {
        var m;
        if (authFail) {
          // the login expired or is missing: take the question back and ask for sign-in
          var lastQ = mine.messages.pop();
          user = null;
          mine.updated = Date.now();
          if (!mine.messages.length) {
            chats = chats.filter(function (c) {
              return c !== mine;
            });
            if (cur === mine) cur = null;
          }
          save();
          liveUi = null;
          ctrl = null;
          setBusy(false);
          show(cur);
          needSignIn(lastQ && !lastQ.file && lastQ.content);
          return;
        }
        if (live.err && !live.text) m = { role: 'assistant', content: live.err, err: true };
        else
          m = {
            role: 'assistant',
            content: live.text || '',
            cards: live.cards.slice(0, 5),
            tools: live.tools,
            ui: live.ui.length ? live.ui : undefined,
            stopped: stopped ? 'user' : live.err ? 'err' : undefined,
            plain: req ? true : undefined,
          };
        if (!m.content && !(m.cards && m.cards.length) && !(m.ui && m.ui.length)) {
          mine.messages.pop();
        } // stopped before anything arrived: take the question back
        else mine.messages.push(m);
        mine.messages = mine.messages.slice(-MAX_MSGS);
        mine.updated = Date.now();
        if (!mine.messages.length) {
          chats = chats.filter(function (c) {
            return c !== mine;
          });
          if (cur === mine) cur = null;
        }
        liveUi = null;
        save();
        ctrl = null;
        setBusy(false);
        if (cur === mine || !cur) show(cur);
        else renderList();
      });
  }
  function submit(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    if (!user) {
      needSignIn(text);
      return;
    }
    if (text.length > 800) {
      main.classList.remove('empty');
      var r = document.createElement('div');
      r.className = 'as-msg assistant err';
      r.innerHTML = AV + '<div class="bub">That message is a bit long. Please keep it under 800 characters.</div>';
      log.appendChild(r);
      return;
    }
    if (!cur) {
      cur = { id: uid(), updated: Date.now(), messages: [] };
      chats.unshift(cur);
    }
    cur.messages.push({ role: 'user', content: text });
    cur.updated = Date.now();
    save();
    input.value = '';
    fit();
    ask(cur);
  }
  /* ---------- upload a sales file (the + button) ----------
     The file is read here in the browser, inside a Web Worker. Only a small summary of numbers is sent to the assistant. */
  var MAX_FILE = 5 * 1024 * 1024,
    worker = null,
    plus = $('#asPlus'),
    fileIn = $('#asFile');
  function readFile(f, signal) {
    return new Promise(function (resolve, reject) {
      var w;
      try {
        w = new Worker('insights-worker.js');
      } catch (e) {
        reject({ friendly: 'This browser cannot open files here. Please try another browser.' });
        return;
      }
      worker = w;
      var t = setTimeout(function () {
        end();
        reject({ friendly: 'This file took too long to read. Please try a smaller file.' });
      }, 30000);
      function end() {
        clearTimeout(t);
        w.terminate();
        if (worker === w) worker = null;
      }
      signal.addEventListener('abort', function () {
        end();
        reject({ name: 'AbortError' });
      });
      w.onmessage = function (e) {
        end();
        var d = e.data || {};
        if (d.ok) resolve(d.summary);
        else reject({ friendly: d.error || 'We could not read this file.' });
      };
      w.onerror = function () {
        end();
        reject({ friendly: 'We could not read this file. Please check it and try again.' });
      };
      f.arrayBuffer().then(
        function (buf) {
          w.postMessage({ buffer: buf, name: f.name }, [buf]);
        },
        function () {
          end();
          reject({ friendly: 'We could not open this file.' });
        }
      );
    });
  }
  function takeFile(f) {
    if (busy || !f) return;
    if (!user) {
      needSignIn();
      return;
    }
    if (!cur) {
      cur = { id: uid(), updated: Date.now(), messages: [] };
      chats.unshift(cur);
    }
    var name = String(f.name || 'file')
      .replace(/[^\w.\- ()]/g, '')
      .slice(0, 60);
    cur.messages.push({ role: 'user', content: 'Please analyse my sales file: ' + name, file: true });
    cur.updated = Date.now();
    save();
    ask(
      cur,
      function (signal) {
        if (!f.size) return Promise.reject({ friendly: 'This file is empty.' });
        if (f.size > MAX_FILE)
          return Promise.reject({ friendly: 'This file is larger than 5 MB. Please export a smaller date range.' });
        return readFile(f, signal).then(function (summary) {
          return { url: '/api/insights', body: { summary: summary } };
        });
      },
      'Reading your file…'
    );
  }
  plus.addEventListener('click', function () {
    if (busy) return;
    if (!user) {
      needSignIn();
      return;
    }
    fileIn.click();
  });
  fileIn.addEventListener('change', function () {
    var f = fileIn.files && fileIn.files[0];
    fileIn.value = '';
    takeFile(f);
  });
  ['dragover', 'drop'].forEach(function (n) {
    main.addEventListener(n, function (e) {
      if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') < 0) return;
      e.preventDefault();
      if (n === 'drop') takeFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    });
  });

  function regenerate() {
    if (busy || !cur) return;
    while (
      cur.messages.length &&
      cur.messages[cur.messages.length - 1].role === 'assistant' &&
      !cur.messages[cur.messages.length - 1].local
    )
      cur.messages.pop();
    if (!cur.messages.length || cur.messages[cur.messages.length - 1].role !== 'user') return;
    save();
    ask(cur);
  }
  function stop() {
    if (ctrl) ctrl.abort();
    if (worker) {
      worker.terminate();
      worker = null;
    }
  }

  /* ---------- sidebar open/close ---------- */
  function openSide() {
    app.classList.add('side-open');
  }
  function closeSide() {
    app.classList.remove('side-open');
  }

  /* ---------- events ---------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) stop();
    else submit(input.value);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!busy) submit(input.value);
    }
  });
  input.addEventListener('input', fit);
  $('#asNew').addEventListener('click', newChat);
  $('#asNew2').addEventListener('click', newChat);
  $('#asToggle').addEventListener('click', function () {
    if (matchMedia('(max-width:900px)').matches) app.classList.contains('side-open') ? closeSide() : openSide();
    else app.classList.toggle('collapsed');
  });
  $('#asBack').addEventListener('click', closeSide);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (modal && !modal.hidden) closeModal();
      else if (busy) stop();
      else closeSide();
    } else if (
      e.key === '/' &&
      !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') &&
      !e.metaKey &&
      !e.ctrlKey
    ) {
      e.preventDefault();
      input.focus();
    }
  });
  $('#asSearch').addEventListener('input', function () {
    filter = this.value.trim();
    renderList();
  });
  list.addEventListener('click', function (e) {
    var d = e.target.closest('[data-del]'),
      o = e.target.closest('[data-id]');
    if (d) {
      var id = d.dataset.del;
      chats = chats.filter(function (c) {
        return c.id !== id;
      });
      save();
      if (cur && cur.id === id) {
        cur = null;
        show(null);
      } else renderList();
      return;
    }
    if (o && !busy) {
      var c = chats.filter(function (x) {
        return x.id === o.dataset.id;
      })[0];
      if (c) {
        stick = true;
        show(c);
        closeSide();
        input.focus();
      }
    }
  });
  var wipeT = null;
  $('#asWipe').addEventListener('click', function () {
    if (busy || !chats.length) return;
    var b = this;
    if (!b.dataset.sure) {
      b.dataset.sure = '1';
      b.textContent = 'Tap again to delete all';
      wipeT = setTimeout(function () {
        delete b.dataset.sure;
        b.textContent = 'Clear all';
      }, 3500);
      return;
    }
    clearTimeout(wipeT);
    delete b.dataset.sure;
    b.textContent = 'Clear all';
    chats = [];
    save();
    cur = null;
    show(null);
  });
  function pick(e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.widget) return openWidget(b.dataset.widget);
    if (!user && (b.dataset.fill !== undefined || b.dataset.send)) {
      needSignIn(b.dataset.send || '');
      return;
    }
    if (b.dataset.fill !== undefined) {
      input.value = b.dataset.fill;
      fit();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (b.dataset.send) submit(b.dataset.send);
  }
  modal.addEventListener('click', function (e) {
    if (e.target.closest('#asSignIn')) signIn();
    else if (e.target.closest('#sgClose') || e.target === modal) closeModal();
  });
  acct.addEventListener('click', function (e) {
    if (e.target.closest('#asIn2')) openModal();
    else if (e.target.closest('#asOut')) signOut();
  });
  $('#asSugg').addEventListener('click', pick);
  fupsEl.addEventListener('click', pick);
  log.addEventListener('submit', function (e) {
    var f = e.target.closest('.as-w form');
    if (!f) return;
    e.preventDefault();
    var o = uOf(f);
    if (o) runWidget(o, f);
  });
  log.addEventListener('input', function (e) {
    var t = e.target;
    if (!t.name || !t.closest('.as-w')) return;
    var o = uOf(t);
    if (o) o.u.vals[t.name] = t.value;
  });
  log.addEventListener('change', function (e) {
    var t = e.target;
    if (t.tagName === 'SELECT' && t.closest('.as-w')) {
      var o = uOf(t);
      if (o) {
        o.u.vals[t.name] = t.value;
        if (!o.live) save();
      }
    }
  });
  log.addEventListener('click', function (e) {
    var t = e.target.closest('[data-wtab],[data-wask]');
    if (t) {
      var o = uOf(t);
      if (!o) return;
      if (t.dataset.wtab) {
        if (o.u.w !== t.dataset.wtab) {
          var f = t.closest('.as-w').querySelector('form');
          if (f)
            new FormData(f).forEach(function (v, k) {
              o.u.vals[k] = String(v);
            });
          o.u.w = t.dataset.wtab;
          o.u.res = null;
          o.u.err = null;
          repaint(o);
          if (!o.live) save();
        }
      } else askAbout(o, t.dataset.wask);
      return;
    }
    var b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'redo') return regenerate();
    if (b.dataset.act === 'copy') {
      var row = b.closest('.as-msg'),
        m = cur && cur.messages[+row.dataset.i],
        txt = (m && m.content) || row.querySelector('.txt').innerText;
      var ok = function () {
        b.classList.add('done');
        b.innerHTML = ICON.ok + '<span>Copied</span>';
        setTimeout(function () {
          b.classList.remove('done');
          b.innerHTML = ICON.copy + '<span>Copy</span>';
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(txt).then(ok, function () {});
      else {
        var t = document.createElement('textarea');
        t.value = txt;
        document.body.appendChild(t);
        t.select();
        try {
          document.execCommand('copy');
          ok();
        } catch (x) {}
        t.remove();
      }
    }
  });

  /* the app is exactly as tall as the screen below the top bar */
  function sizeApp() {
    var ab = document.querySelector('.appbar');
    if (ab) document.querySelector('.asx-sec').style.setProperty('--ab', ab.offsetHeight + 'px');
  }
  sizeApp();
  window.addEventListener('resize', sizeApp);

  chats = load().filter(function (c) {
    return c && c.messages && c.messages.length;
  });
  cur = null;
  show(null);
  fit();
  var q = new URLSearchParams(location.search).get('q');
  if (q)
    setTimeout(function () {
      submit(q);
    }, 200);
})();
