/* SellerOne · courier tracking page (Delhivery and Valmo). Asks our relay (/api/track) for each tracking number and shows the answer.
   The courier's answer format is not publicly documented, so every field is read defensively and the raw answer is available. */
(function () {
  var $ = function (s) {
    return document.querySelector(s);
  };
  var MIN_ANIM = 1500,
    MAX_IDS = 30,
    CONC = 3,
    RKEY = 's1_track_recent';
  var MSGS = [
    'Asking Delhivery for the latest scan…',
    'Following your parcel along its route…',
    'Reading the tracking events…',
  ];
  var CO = {
    delhivery: ['Delhivery', 'courier-delhivery.png'],
    valmo: ['Valmo', 'courier-valmo.svg'],
    shadowfax: ['Shadowfax', 'courier-shadowfax.png'],
    shiprocket: ['Shiprocket', 'courier-shiprocket.png'],
    indiapost: ['India Post', 'courier-indiapost.png'],
  };
  var STEPS = ['Picked up', 'In transit', 'Out for delivery', 'Delivered'];
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var DEBUG = /[?&]debug=1\b/.test(location.search); // raw courier data is shown only with ?debug=1 (for support)
  var busy = false,
    msgT = null,
    last = { ids: [], res: [] },
    filter = 'all';

  /* ---------- reading the courier's answer ---------- */
  var P = ParcelCore,
    pick = P.pick,
    deepPick = P.deepPick,
    collect = P.collect,
    statusOf = P.statusOf,
    tone = P.tone,
    stepOf = P.stepOf,
    pickDate = P.pickDate,
    route = P.route,
    summarize = P.summarize; /* shared with the AI assistant: parcel-core.js */
  function fmt(t) {
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(t))) {
      var p = String(t).split('-'),
        dd = new Date(+p[0], +p[1] - 1, +p[2]);
      return dd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } // date only: no made-up time
    var d = new Date(t);
    if (isNaN(d.getTime())) return String(t);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
  /* ---------- cards ---------- */
  var MINI =
    '<svg viewBox="0 0 44 26" width="34" height="20" aria-hidden="true"><rect x="1" y="3" width="26" height="14" rx="3" fill="#fff" stroke="#9db4f4" stroke-width="1.5"/><path d="M27 7h8l6 6v4H27z" fill="#3b6cf4"/><rect x="1" y="16" width="40" height="2.4" fill="#0c1030"/><circle cx="9" cy="20" r="3.4" fill="#0c1030"/><circle cx="21" cy="20" r="3.4" fill="#0c1030"/><circle cx="35" cy="20" r="3.4" fill="#0c1030"/></svg>';
  function progress(i) {
    var nodes = STEPS.map(function (n, k) {
      return (
        '<li class="' +
        (k < i ? 'done' : k === i ? 'now' : '') +
        '"><span class="n"></span><span class="l">' +
        n +
        '</span></li>'
      );
    }).join('');
    return (
      '<div class="tk-prog" data-i="' +
      i +
      '" style="--i:0" role="img" aria-label="Parcel progress: ' +
      STEPS[i] +
      '"><div class="bar"><div class="fill"></div></div><div class="rig">' +
      MINI +
      '</div><ol>' +
      nodes +
      '</ol></div>'
    );
  }
  function co(s) {
    var c = CO[s.courier];
    if (!c) return '';
    return ' <span class="tk-co"><img src="' + c[1] + '" width="16" height="16" alt="">' + c[0] + '</span>';
  }
  function card(s) {
    if (!s.raw)
      return (
        '<article class="tk-res ' +
        s.tone +
        '" data-group="' +
        s.group +
        '"><header><b>' +
        esc(s.id) +
        co(s) +
        '</b><span class="tk-chip ' +
        s.tone +
        '">' +
        esc(s.head) +
        '</span></header><p class="tk-msg">' +
        esc(s.msg) +
        '</p><div class="tk-acts"><button type="button" class="tk-again" data-id="' +
        esc(s.id) +
        '">Check again</button></div></article>'
      );
    var meta = [];
    if (s.when) meta.push('<span><i>Updated</i>' + esc(fmt(s.when)) + '</span>');
    if (s.where) meta.push('<span><i>Last seen</i>' + esc(s.where) + '</span>');
    if (s.carrier) meta.push('<span><i>Carrier</i>' + esc(s.carrier) + '</span>');
    if (s.service) meta.push('<span><i>Service</i>' + esc(s.service) + '</span>');
    if (s.route) meta.push('<span><i>Route</i>' + esc(s.route) + '</span>');
    if (s.edd) meta.push('<span><i>Expected</i>' + esc(fmt(s.edd)) + '</span>');
    var steps = s.scans
      .map(function (x, i) {
        return (
          '<li class="' +
          (i === 0 ? 'now' : '') +
          '"><span class="tk-dot"></span><div><b>' +
          esc(x.what || 'Update') +
          '</b>' +
          (x.where ? '<em>' + esc(x.where) + '</em>' : '') +
          (x.note ? '<p>' + esc(x.note) + '</p>' : '') +
          (x.time ? '<time>' + esc(fmt(x.time)) + '</time>' : '') +
          '</div></li>'
        );
      })
      .join('');
    return (
      '<article class="tk-res ' +
      s.tone +
      '" data-group="' +
      s.group +
      '"><header><b>' +
      esc(s.awb) +
      co(s) +
      '</b><span class="tk-chip ' +
      s.tone +
      '">' +
      esc(s.head) +
      '</span></header>' +
      (s.step >= 0 && s.tone !== 'bad' && s.tone !== 'warn' ? progress(s.step) : '') +
      (s.tone === 'warn' ? '<p class="tk-msg warn">This parcel is on its way back to the sender.</p>' : '') +
      (s.tone === 'bad'
        ? '<p class="tk-msg bad">There was a problem with this delivery. Check the latest update below.</p>'
        : '') +
      (s.note ? '<p class="tk-msg">' + esc(s.note) + '</p>' : '') +
      (meta.length ? '<div class="tk-meta">' + meta.join('') + '</div>' : '') +
      (steps
        ? '<details class="tk-hist" ' +
          (s.scans.length <= 4 ? 'open' : '') +
          '><summary>Tracking history (' +
          s.scans.length +
          ')</summary><ol>' +
          steps +
          '</ol></details>'
        : '') +
      '<div class="tk-acts"><button type="button" class="tk-again" data-id="' +
      esc(s.id) +
      '">Check again</button></div>' +
      (DEBUG
        ? '<details class="tk-raw"><summary>Debug: raw answer</summary><pre>' +
          esc(JSON.stringify(s.raw, null, 1).slice(0, 6000)) +
          '</pre></details>'
        : '') +
      '</article>'
    );
  }
  function animateProgress(root) {
    var els = (root || document).querySelectorAll('.tk-prog');
    if (!els.length) return;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        Array.prototype.forEach.call(els, function (e) {
          e.style.setProperty('--i', e.dataset.i);
        });
      });
    });
  }

  /* ---------- summary strip, filters, CSV, link ---------- */
  var GROUPS = [
    ['all', 'All'],
    ['delivered', 'Delivered'],
    ['moving', 'On the way'],
    ['attention', 'Needs attention'],
    ['none', 'Not found'],
    ['error', 'Could not check'],
  ];
  function renderSummary(sums) {
    var box = $('#tkSum');
    if (
      sums.length < 2 &&
      !sums.some(function (s) {
        return s.raw;
      })
    ) {
      box.hidden = true;
      return;
    }
    var cnt = { all: sums.length };
    sums.forEach(function (s) {
      cnt[s.group] = (cnt[s.group] || 0) + 1;
    });
    box.hidden = false;
    box.innerHTML =
      '<div class="tk-chips" role="group" aria-label="Filter results">' +
      GROUPS.filter(function (g) {
        return g[0] === 'all' || cnt[g[0]];
      })
        .map(function (g) {
          return (
            '<button type="button" class="tk-f' +
            (filter === g[0] ? ' on' : '') +
            '" data-f="' +
            g[0] +
            '">' +
            g[1] +
            ' <b>' +
            (cnt[g[0]] || 0) +
            '</b></button>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="tk-tools"><button type="button" id="tkLink">Copy link</button><button type="button" id="tkCsv">Download CSV</button></div>';
    applyFilter();
  }
  function applyFilter() {
    Array.prototype.forEach.call(document.querySelectorAll('#tkOut .tk-res'), function (a) {
      a.hidden = !(filter === 'all' || a.dataset.group === filter);
    });
  }
  function csvCell(v) {
    v = v == null ? '' : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function downloadCsv() {
    var rows = [
      ['Tracking number', 'Courier', 'Status', 'Last update', 'Last location', 'Expected delivery', 'Route'],
    ].concat(
      last.sums.map(function (s) {
        return [
          s.awb || s.id,
          (CO[s.courier] || CO.delhivery)[0],
          s.head,
          s.when ? fmt(s.when) : '',
          s.where || '',
          s.edd ? fmt(s.edd) : '',
          s.route || '',
        ];
      })
    );
    var blob = new Blob(
      [
        '﻿' +
          rows
            .map(function (r) {
              return r.map(csvCell).join(',');
            })
            .join('\n'),
      ],
      { type: 'text/csv;charset=utf-8' }
    );
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'courier-tracking.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 3000);
  }
  function shareUrl() {
    return location.origin + location.pathname + '?awb=' + encodeURIComponent(last.ids.join(','));
  }
  function copyLink() {
    var u = shareUrl(),
      done = function () {
        toast('Link copied');
      };
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(u).then(done, function () {
        prompt('Copy this link', u);
      });
    else prompt('Copy this link', u);
  }
  var tt;
  function toast(m) {
    var t = $('#tkToast');
    t.textContent = m;
    t.classList.add('show');
    clearTimeout(tt);
    tt = setTimeout(function () {
      t.classList.remove('show');
    }, 2000);
  }

  /* ---------- recent numbers (kept on this device only) ---------- */
  function recents() {
    try {
      var r = JSON.parse(localStorage.getItem(RKEY) || '[]');
      return Array.isArray(r) ? r : [];
    } catch (e) {
      return [];
    }
  }
  function remember(list) {
    try {
      var r = recents();
      list.forEach(function (x) {
        r = r.filter(function (y) {
          return y !== x;
        });
        r.unshift(x);
      });
      localStorage.setItem(RKEY, JSON.stringify(r.slice(0, 8)));
    } catch (e) {}
    renderRecent();
  }
  function renderRecent() {
    var r = recents(),
      b = $('#tkRecent');
    if (!r.length) {
      b.innerHTML = '';
      return;
    }
    b.innerHTML =
      '<span class="cap">Recent</span>' +
      r
        .map(function (x) {
          return '<button type="button" data-add="' + esc(x) + '">' + esc(x) + '</button>';
        })
        .join('') +
      '<button type="button" class="x" id="tkForget">Clear list</button>';
  }

  /* ---------- checking ---------- */
  var mode = 'auto';
  function couriersFor(id) {
    if (mode !== 'auto') return [mode];
    if (/^SF\d{6,}[A-Z]{0,4}$/i.test(id)) return ['shadowfax'];
    if (/^[A-Z]{2}\d{9}IN$/i.test(id)) return ['indiapost'];
    if (/^SHK\d{6,}$/i.test(id)) return ['shiprocket'];
    if (/^(VL|M)\d{6,}$/i.test(id)) return ['valmo'];
    if (/^\d{10,16}$/.test(id)) return ['delhivery', 'shiprocket']; // Shiprocket tracks many couriers' numbers, so it is the fallback
    return ['delhivery', 'valmo', 'shadowfax', 'shiprocket', 'indiapost']; // cannot tell from the shape: try each courier in turn
  }
  function found(c, r) {
    return c === 'delhivery' ? !r.error && r.data && r.data.length > 0 : !r.error && r.success !== false;
  }
  function askOne(id, c) {
    return fetch('/api/track?courier=' + c + '&id=' + encodeURIComponent(id), {
      headers: { accept: 'application/json' },
    })
      .then(function (r) {
        return r
          .json()
          .catch(function () {
            return {};
          })
          .then(function (j) {
            if (!r.ok || j.error) return { error: j.error || 'The courier could not be reached. Please try again.' };
            return j;
          });
      })
      .catch(function () {
        return { error: 'We could not reach the tracking service. Please check your connection and try again.' };
      });
  }
  function ask(id) {
    var list = couriersFor(id),
      i = 0;
    function step() {
      var c = list[i++];
      return askOne(id, c).then(function (r) {
        r.courier = c;
        if (found(c, r) || i >= list.length) return r;
        return step();
      });
    }
    return step().then(function (r) {
      if (!found(r.courier, r) && list.length > 1) r.courier = list[0];
      return r;
    });
  }
  function ids() {
    var seen = {},
      out = [];
    ($('#tkIds').value || '').split(/[\s,;]+/).forEach(function (x) {
      x = x.trim();
      if (x && !seen[x]) {
        seen[x] = 1;
        out.push(x);
      }
    });
    return out;
  }
  function stage(on) {
    var s = $('#tkStage');
    s.hidden = !on;
    $('#tkGo').disabled = on;
    $('#tkGo').textContent = on ? 'Checking…' : 'Track';
    clearInterval(msgT);
    if (on) {
      var i = 0,
        el = $('#tkMsg');
      el.textContent = MSGS[0];
      msgT = setInterval(function () {
        i = (i + 1) % MSGS.length;
        el.textContent = MSGS[i];
      }, 1700);
    }
  }
  function go() {
    if (busy) return;
    var list = ids(),
      err = $('#tkErr');
    err.textContent = '';
    if (!list.length) {
      err.textContent = 'Enter at least one tracking number.';
      $('#tkIds').focus();
      return;
    }
    var bad = list.filter(function (x) {
      return !/^[A-Za-z0-9_-]{6,40}$/.test(x);
    });
    if (bad.length) {
      err.textContent = 'This does not look like a tracking number: ' + bad[0].slice(0, 30);
      return;
    }
    if (list.length > MAX_IDS) {
      err.textContent =
        'Please check up to ' + MAX_IDS + ' numbers at a time. Only the first ' + MAX_IDS + ' will be checked.';
      list = list.slice(0, MAX_IDS);
    }
    busy = true;
    filter = 'all';
    $('#tkOut').innerHTML = '';
    $('#tkSum').hidden = true;
    stage(true);
    var t0 = Date.now(),
      results = new Array(list.length),
      next = 0;
    function worker() {
      var i = next++;
      if (i >= list.length) return Promise.resolve();
      return ask(list[i]).then(function (r) {
        results[i] = r;
        return worker();
      });
    }
    var ws = [];
    for (var k = 0; k < CONC; k++) ws.push(worker());
    Promise.all(ws).then(function () {
      var wait = Math.max(0, MIN_ANIM - (Date.now() - t0));
      setTimeout(function () {
        stage(false);
        busy = false;
        var sums = list.map(function (id, i) {
          return summarize(id, results[i] || { error: 'No answer.' });
        });
        last = { ids: list, res: results, sums: sums };
        $('#tkOut').innerHTML = sums.map(card).join('');
        renderSummary(sums);
        animateProgress($('#tkOut'));
        remember(
          sums
            .filter(function (s) {
              return s.raw;
            })
            .map(function (s) {
              return s.id;
            })
            .reverse()
        );
        var f = $('#tkOut').firstElementChild;
        if (f)
          f.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
            block: 'nearest',
          });
      }, wait);
    });
  }
  function again(id, btn) {
    btn.disabled = true;
    btn.textContent = 'Checking…';
    ask(id).then(function (r) {
      var s = summarize(id, r),
        i = last.ids.indexOf(id);
      if (i >= 0) {
        last.sums[i] = s;
        last.res[i] = r;
      }
      var old = btn.closest('.tk-res'),
        t = document.createElement('div');
      t.innerHTML = card(s);
      var n = t.firstElementChild;
      old.parentNode.replaceChild(n, old);
      animateProgress(n);
      renderSummary(last.sums);
    });
  }

  /* search bar: grows with pasted lines, shows the clear button when there is text */
  function fit() {
    var t = $('#tkIds');
    t.style.height = '58px';
    if (t.value) t.style.height = Math.min(168, Math.max(58, t.scrollHeight)) + 'px';
    $('#tkClear').hidden = !t.value;
  }
  /* ---------- events ---------- */
  $('#tkGo').addEventListener('click', go);
  $('#tkIds').addEventListener('input', fit);
  $('#tkIds').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      go();
    }
  });
  $('#tkClear').addEventListener('click', function () {
    $('#tkIds').value = '';
    fit();
    $('#tkOut').innerHTML = '';
    $('#tkSum').hidden = true;
    $('#tkErr').textContent = '';
    $('#tkIds').focus();
  });
  document.addEventListener('click', function (e) {
    var t = e.target;
    var cb = t.closest('#tkCourier [data-c]');
    if (cb) {
      mode = cb.dataset.c;
      Array.prototype.forEach.call(document.querySelectorAll('#tkCourier [data-c]'), function (b) {
        b.classList.toggle('on', b === cb);
        b.setAttribute('aria-pressed', b === cb);
      });
      return;
    }
    if (t.closest('.tk-again')) return again(t.closest('.tk-again').dataset.id, t.closest('.tk-again'));
    var f = t.closest('.tk-f');
    if (f) {
      filter = f.dataset.f;
      Array.prototype.forEach.call(document.querySelectorAll('.tk-f'), function (b) {
        b.classList.toggle('on', b === f);
      });
      return applyFilter();
    }
    if (t.closest('#tkCsv')) return downloadCsv();
    if (t.closest('#tkLink')) return copyLink();
    var a = t.closest('[data-add]');
    if (a) {
      var v = $('#tkIds').value.trim();
      $('#tkIds').value = (v ? v + '\n' : '') + a.dataset.add;
      fit();
      return;
    }
    if (t.closest('#tkForget')) {
      try {
        localStorage.removeItem(RKEY);
      } catch (x) {}
      renderRecent();
    }
  });
  renderRecent();
  var q = new URLSearchParams(location.search).get('awb');
  if (q) {
    $('#tkIds').value = q
      .split(/[\s,;]+/)
      .filter(Boolean)
      .slice(0, MAX_IDS)
      .join('\n');
    fit();
    setTimeout(go, 150);
  }
  window.TrackPage = {
    summarize: summarize,
    card: card,
    stepOf: stepOf,
    tone: tone,
    statusOf: statusOf,
    collect: collect,
  };
})();
