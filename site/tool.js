/* SellerOne · Competitor Analyzer (talks to /api/* served by server.py) */
(function () {
  var $ = function (s) {
    return document.querySelector(s);
  };
  var NAMES = { meesho: 'Meesho', flipkart: 'Flipkart' },
    PLAT = (function () {
      var p = (function () {
        try {
          return JSON.parse(localStorage.getItem('plat') || 'null');
        } catch (e) {
          return null;
        }
      })();
      return NAMES[p] ? p : 'meesho';
    })();
  var COLS = [];
  function colsFor(rows) {
    var disc = rows.some(function (r) {
      return r.mrp || r.off;
    });
    return [
      ['#', null, 'i ci'],
      ['Product', 'title', ''],
      ['Search', 'query', 'cq'],
      ['Size', 'size', 'cs'],
      ['Price', 'price', 'n'],
    ]
      .concat(
        disc
          ? [
              ['MRP', 'mrp', 'n'],
              ['Off', 'off', 'n'],
            ]
          : []
      )
      .concat([
        ['Rating', 'rating', 'n'],
        [PLAT === 'flipkart' ? 'Ratings' : 'Reviews', 'reviews', 'n'],
        ['', null, ''],
      ]);
  }
  var EXAMPLES = ['steel water bottle', 'lunch box', 'yoga mat', 'led bulb pack of 4'];
  var BASE = '',
    HOSTED = !/^(localhost|127\.0\.0\.1)$/.test(location.hostname); // on the live site a Google login is needed; on your own computer the page talks to its own server
  var ALL = [],
    terms = [],
    sort = { k: 'reviews', d: -1 },
    hidden = 0,
    relaxed = false,
    tmr = null,
    HIST = [],
    busy = false;
  var num = function (s) {
    return parseFloat(String(s || '').replace(/,/g, '')) || 0;
  };
  var rx = function (s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  };
  var stem = function (w) {
    return w.length > 3 ? w.replace(/s$/, '') : w;
  };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var fmt = function (n) {
    return n.toLocaleString('en-IN');
  };
  var ago = function (ts) {
    var s = Math.max(1, Math.floor(Date.now() / 1000 - ts));
    if (s < 60) return s + ' secs ago';
    var m = Math.floor(s / 60);
    if (m < 60) return m + ' min' + (m > 1 ? 's' : '') + ' ago';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' hour' + (h > 1 ? 's' : '') + ' ago';
    var d = Math.floor(h / 24);
    return d + ' day' + (d > 1 ? 's' : '') + ' ago';
  };
  var store = {
    get: function (k) {
      try {
        return JSON.parse(localStorage.getItem(k) || 'null');
      } catch (e) {
        return null;
      }
    },
    set: function (k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    },
  };
  var main = $('#results');

  /* ---------- options ---------- */
  function osum() {
    var ex = $('#ex').value.trim();
    $('#osum').textContent =
      $('#lim').value + ' results · ' + $('#m').selectedOptions[0].text + (ex ? ' · excluding ' + ex : '');
  }
  function collapseOpts() {
    if (innerWidth <= 1100) $('#opts').classList.add('collapsed');
    else $('#opts').classList.remove('collapsed');
  }

  /* ---------- history ---------- */
  function label(i) {
    return i.queries.length ? i.queries.join(' · ') : i.id.replace(/_\d{8}_\d{6}$/, '').replace(/_/g, ' ');
  }
  function loadHist() {
    if (HOSTED) {
      HIST = [];
      $('#sideHist').innerHTML = '';
      return Promise.resolve();
    } // the shared server keeps no lists of other people's searches
    return fetch('/api/history')
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        HIST = j.items || [];
      })
      .catch(function () {
        HIST = [];
      })
      .then(function () {
        var tot = HIST.reduce(function (s, i) {
          return s + i.count;
        }, 0);

        $('#sideHist').innerHTML = HIST.length
          ? '<h3>Recent searches</h3>' +
            HIST.slice(0, 6)
              .map(function (i) {
                return (
                  '<button class="ap-sh-row" data-id="' +
                  esc(i.id) +
                  '" data-q="' +
                  esc(label(i)) +
                  '"><span class="a">' +
                  esc(label(i)) +
                  '</span><span class="b">' +
                  fmt(i.count) +
                  ' listings · ' +
                  ago(i.ts) +
                  '</span></button>'
                );
              })
              .join('')
          : '';
        document.querySelectorAll('.ap-sh-row').forEach(function (r) {
          r.onclick = function () {
            openSaved(r.dataset.id, r.dataset.q);
          };
        });
      });
  }
  function openSaved(id, q) {
    q = q || '';
    fetch('/api/load?id=' + encodeURIComponent(id))
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        ALL = j.rows || [];
        if (ALL[0] && NAMES[ALL[0].platform]) setPlat(ALL[0].platform, true);
        if (!q && ALL[0]) q = ALL[0].query || '';
        terms = q ? q.split(' · ') : [];
        $('#q').value = terms.join(', ');
        banner('');
        setState('');
        render();
        jump();
      })
      .catch(function () {});
  }
  function examples() {
    var rec = store.get('recent') || [],
      list = (rec.length ? rec : EXAMPLES).slice(0, 4);
    $('#eg').innerHTML =
      (rec.length ? 'Recent — ' : 'Try — ') +
      list
        .map(function (t) {
          return '<button type="button" data-t="' + esc(t) + '">' + esc(t) + '</button>';
        })
        .join('<i>·</i>');
    document.querySelectorAll('#eg button').forEach(function (b) {
      b.onclick = function () {
        $('#q').value = b.dataset.t;
        run($('#q').value);
      };
    });
  }

  /* ---------- table ---------- */
  function isRel(r, mode) {
    var s = r.slug.toLowerCase();
    var ex = $('#ex')
      .value.split(',')
      .map(function (x) {
        return x.trim();
      })
      .filter(Boolean);
    if (
      ex.some(function (e) {
        return new RegExp('\\b' + rx(e), 'i').test(s);
      })
    )
      return false;
    if (mode === 'off' || !(r.query || terms[0])) return true;
    var t = (r.query || terms[0] || '').toLowerCase().split(/\s+/).filter(Boolean).map(stem);
    return mode === 'any'
      ? t.some(function (x) {
          return s.indexOf(x) > -1;
        })
      : t.every(function (x) {
          return s.indexOf(x) > -1;
        });
  }
  function view() {
    var mode = $('#m').value,
      tf = $('#tf').value.trim().toLowerCase();
    var rows = ALL.filter(function (r) {
      return isRel(r, mode);
    });
    relaxed = false;
    // nothing matched the words? show the listings that were being hidden instead of an empty table
    if (!rows.length && ALL.length && mode !== 'off') {
      var all = ALL.filter(function (r) {
        return isRel(r, 'off');
      });
      if (all.length) {
        rows = all;
        relaxed = true;
      }
    }
    hidden = relaxed ? 0 : ALL.length - rows.length;
    if (tf)
      rows = rows.filter(function (r) {
        return (r.slug + ' ' + (r.query || '')).toLowerCase().indexOf(tf) > -1;
      });
    var c = {};
    rows.forEach(function (r) {
      c[r.slug] = (c[r.slug] || 0) + 1;
    });
    rows.forEach(function (r) {
      r.dup = c[r.slug];
    });
    var k = sort.k,
      isN = ['price', 'mrp', 'off', 'rating', 'reviews'].indexOf(k) > -1;
    rows.sort(function (a, b) {
      return sort.d * (isN ? num(a[k]) - num(b[k]) : String(a[k] || '').localeCompare(String(b[k] || '')));
    });
    return rows;
  }
  function summary(rows) {
    if (!rows.length) {
      $('#sum').innerHTML = '';
      return;
    }
    var p = rows
        .map(function (r) {
          return num(r.price);
        })
        .filter(Boolean),
      rt = rows
        .map(function (r) {
          return num(r.rating);
        })
        .filter(Boolean);
    var avg = function (a) {
      return a.length
        ? a.reduce(function (x, y) {
            return x + y;
          }, 0) / a.length
        : 0;
    };
    var cu = (rows[0] && rows[0].cur) || '₹';
    var it = [
      ['Products', fmt(rows.length)],
      ['Average price', cu + Math.round(avg(p))],
      ['Price range', p.length ? cu + Math.min.apply(null, p) + ' – ' + cu + Math.max.apply(null, p) : '–'],
      ['Average rating', rt.length ? avg(rt).toFixed(2) : '–'],
      [
        PLAT === 'flipkart' ? 'Total ratings' : 'Total reviews',
        fmt(
          rows.reduce(function (s, r) {
            return s + num(r.reviews);
          }, 0)
        ),
      ],
    ];
    var offs = rows
      .map(function (r) {
        return num(r.off);
      })
      .filter(Boolean);
    if (offs.length) it.push(['Average discount', Math.round(avg(offs)) + '%']);
    else
      it.push([
        PLAT === 'meesho' ? 'Suppliers' : 'Sponsored / ads',
        rows.filter(function (r) {
          return r.tag;
        }).length,
      ]);
    $('#sum').innerHTML = it
      .map(function (x) {
        return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>';
      })
      .join('');
  }
  function head() {
    $('#hd2').innerHTML = COLS.map(function (c) {
      var l = c[0],
        k = c[1],
        cl = c[2];
      return (
        '<th class="' +
        cl +
        ' ' +
        (sort.k === k ? 'on' : '') +
        '" ' +
        (k ? 'data-k="' + k + '"' : '') +
        '>' +
        l +
        (sort.k === k ? ' <i>' + (sort.d > 0 ? '↑' : '↓') + '</i>' : '') +
        '</th>'
      );
    }).join('');
  }
  /* phone layout has no table headers, so sorting lives in a small menu */
  function sortMenu() {
    var sel = $('#sortm');
    if (!sel) return;
    var has = function (k) {
      return COLS.some(function (c) {
        return c[1] === k;
      });
    };
    var opts = [
      ['reviews', -1, PLAT === 'flipkart' ? 'Most ratings' : 'Most reviews'],
      ['rating', -1, 'Highest rating'],
      ['price', 1, 'Price: low to high'],
      ['price', -1, 'Price: high to low'],
      ['off', -1, 'Biggest discount'],
      ['title', 1, 'Name A–Z'],
    ].filter(function (o) {
      return has(o[0]);
    });
    sel.innerHTML = opts
      .map(function (o) {
        var on = sort.k === o[0] && sort.d === o[1];
        return '<option value="' + o[0] + ':' + o[1] + '"' + (on ? ' selected' : '') + '>' + o[2] + '</option>';
      })
      .join('');
    if (
      !opts.some(function (o) {
        return sort.k === o[0] && sort.d === o[1];
      })
    )
      sel.selectedIndex = -1;
    sel.onchange = function () {
      var v = sel.value.split(':');
      sort = { k: v[0], d: +v[1] };
      render();
    };
  }
  function bind() {
    document.querySelectorAll('.ap th[data-k]').forEach(function (th) {
      th.onclick = function () {
        var k = th.dataset.k;
        sort = sort.k === k ? { k: k, d: -sort.d } : { k: k, d: -1 };
        render();
      };
    });
  }
  function render() {
    var rows0 = view();
    COLS = colsFor(ALL);
    head();
    sortMenu();
    var rows = rows0;
    window.__out = rows;
    summary(rows);
    document.querySelector('.ap table').classList.toggle('wide', COLS.length > 8);
    document.querySelector('.ap table').classList.toggle(
      'sq',
      new Set(
        rows.map(function (r) {
          return r.query || '';
        })
      ).size <= 1
    );
    $('#cnt').innerHTML = ALL.length
      ? '<b>' +
        rows.length +
        '</b> results' +
        (relaxed
          ? ' · no exact matches for “' + esc(terms.join(', ')) + '”, showing everything found'
          : hidden && $('#m').value !== 'off'
            ? ' · ' + hidden + ' hidden by matching<a id="sa">Show all</a>'
            : '') +
        (PLAT === 'flipkart' &&
        rows.some(function (r) {
          return !r.rating;
        })
          ? ' · Flipkart ratings are shown where we could find them'
          : '')
      : '';
    var sa = $('#sa');
    if (sa)
      sa.onclick = function () {
        $('#m').value = 'off';
        osum();
        render();
      };
    if (!rows.length) {
      $('#tb').innerHTML =
        '<tr><td colspan="' +
        COLS.length +
        '" class="empty">' +
        (ALL.length ? 'No results match your filters.' : 'No products found. Try a simpler search term.') +
        '</td></tr>';
      bind();
      return;
    }
    $('#tb').innerHTML = rows
      .map(function (r, i) {
        var rt = num(r.rating),
          c = rt >= 4 ? 'var(--ap-good)' : rt >= 3.5 ? 'var(--ap-mid)' : 'var(--ap-bad)';
        return (
          '<tr><td class="i ci pm">' +
          (i + 1) +
          '</td>' +
          '<td class="pt"><a href="' +
          esc(r.url) +
          '" target="_blank" rel="noopener" title="' +
          esc(r.slug) +
          '">' +
          esc(r.title) +
          '</a></td>' +
          '<td class="pm cq" data-l="Search" title="' +
          esc(r.query || '') +
          '">' +
          esc(r.query || '–') +
          '</td>' +
          '<td class="pm cs" data-l="Size">' +
          (esc(r.size) || '–') +
          '</td>' +
          '<td class="n" data-l="Price">' +
          (r.price ? esc(r.cur || '₹') + esc(r.price) : '–') +
          '</td>' +
          (COLS.length > 8
            ? '<td class="n pm" data-l="MRP">' +
              (r.mrp ? esc(r.cur || '₹') + esc(r.mrp) : '–') +
              '</td><td class="n" data-l="Off">' +
              (num(r.off) ? '<span class="ap-off">' + num(r.off) + '%</span>' : '–') +
              '</td>'
            : '') +
          '<td class="n" data-l="Rating">' +
          (rt ? '<span class="ap-rd" style="background:' + c + '"></span>' + rt.toFixed(1) : '–') +
          '</td>' +
          '<td class="n" data-l="' +
          (PLAT === 'flipkart' ? 'Ratings' : 'Reviews') +
          '">' +
          (num(r.reviews) ? fmt(num(r.reviews)) : '–') +
          '</td>' +
          '<td class="pm">' +
          (r.tag ? '<span class="ap-flag sup">' + esc(r.tag) + '</span>' : '') +
          (r.dup > 1 ? '<span class="ap-flag">×' + r.dup + '</span>' : '') +
          '</td></tr>'
        );
      })
      .join('');
    document.querySelectorAll('#tb td').forEach(function (td) {
      if (td.textContent.trim() === '–') td.classList.add('nil');
    });
    bind();
  }
  /* ---------- state / loading ---------- */
  function setState(s) {
    main.classList.remove('is-empty', 'is-busy', 'is-partial');
    if (s) main.classList.add(s);
  }
  function jump() {
    var y = main.getBoundingClientRect().top + scrollY - 16;
    scrollTo({ top: y, behavior: 'smooth' });
  }
  function friendly(e) {
    var m = String((e && e.message) || '');
    if (/Failed to fetch|NetworkError|Load failed/i.test(m))
      return 'We couldn’t reach the server. Please check your connection and try again.';
    if (!m || /^Server returned|connection closed|JSON|Unexpected|undefined|TypeError/i.test(m))
      return 'We couldn’t finish that search. Please try again.';
    return m;
  }
  function signErr() {
    var e = new Error('Please sign in with Google to search.');
    e.signin = true;
    return e;
  }
  function bannerSignIn(text) {
    var b = $('#bn');
    b.className = 'ap-banner show ap-bn-in';
    b.textContent = '';
    var t = document.createElement('span');
    t.textContent = 'Please sign in with Google to search.';
    var k = document.createElement('button');
    k.type = 'button';
    k.className = 'ap-bn-btn';
    k.textContent = 'Sign in with Google';
    k.onclick = function () {
      window.S1Auth &&
        window.S1Auth.need().then(function (tk) {
          if (tk) {
            banner('');
            run(text);
          }
        });
    };
    b.appendChild(t);
    b.appendChild(k);
  }
  function banner(m) {
    var b = $('#bn');
    b.textContent = m || '';
    b.className = 'ap-banner' + (m ? ' show' : '');
  }
  /* loader: plain-language lines that follow the real stages */
  var RATING_TEXT = 'Your results are ready. Adding Flipkart ratings for the top ones…';
  var L = { stage: 1, partial: false, qi: 1, n: 1, q: '' };
  function say(t) {
    var el = $('#say');
    if (el.textContent === t) return;
    el.classList.add('swap');
    setTimeout(function () {
      el.textContent = t;
      el.classList.remove('swap');
    }, 220);
  }
  function lineFor() {
    var of = L.n > 1 ? ' (' + L.qi + ' of ' + L.n + ')' : '';
    if (L.stage === 1) return 'Opening ' + NAMES[PLAT] + '…';
    if (L.stage === 2) return 'Looking up “' + L.q + '”' + of + '…';
    return 'Sorting the best ones to the top…';
  }
  function onStep(msg) {
    if (/wrapping up/i.test(msg)) {
      say(msg);
      return;
    }
    var m = /^\((\d+)\/(\d+)\)\s*/.exec(msg);
    if (m) {
      L.qi = +m[1];
      L.n = +m[2];
    }
    L.q = msg.replace(/^\(\d+\/\d+\)\s*/, '').split(':')[0];
    if (/loading results/i.test(msg)) {
      L.stage = Math.max(L.stage, 2);
    } else if (/: \d+ found/.test(msg)) {
      L.stage = 3;
    }
    say(lineFor());
    if (/checking ratings/i.test(msg)) {
      L.rating = true;
      $('#moret').textContent = RATING_TEXT;
    } else L.rating = false;
  }
  function onPartial(rows) {
    ALL = rows;
    L.partial = true;
    setState('is-partial');
    render();
    var k = (window.__out || []).length;
    $('#moret').textContent = L.rating
      ? RATING_TEXT
      : 'Here are the first ' + k + ' result' + (k === 1 ? '' : 's') + '. We’re still looking for more…';
  }
  function startLoad(n, qs) {
    setState('is-busy');
    L = { stage: 1, partial: false, qi: 1, n: n, q: qs[0] };
    $('#say').textContent = 'Opening ' + NAMES[PLAT] + '…';
    $('#say').classList.remove('swap');
  }
  function stopLoad() {
    setState('');
  }

  /* ---------- run ---------- */
  function run(text) {
    if (busy) return;
    var lines = String(text || '')
      .split(/[,\n]/)
      .map(function (s) {
        return s.trim();
      })
      .filter(Boolean);
    if (!lines.length) {
      $('#q').focus();
      return;
    }
    terms = lines;
    $('#q').value = lines.join(', ');
    busy = true;
    banner('');
    startLoad(lines.length, lines);
    $('#go').disabled = true;
    jump();
    var url =
      BASE +
      '/api/search?stream=1&platform=' +
      PLAT +
      '&q=' +
      encodeURIComponent(lines.join('\n')) +
      '&limit=' +
      $('#lim').value;
    function go(tk, again) {
      return fetch(url, tk ? { headers: { Authorization: 'Bearer ' + tk } } : {}).then(function (r) {
        if (r.status === 401 && HOSTED && !again && window.S1Auth)
          return window.S1Auth.need().then(function (t2) {
            if (!t2) throw signErr();
            return go(t2, true);
          });
        return r;
      });
    }
    (HOSTED && window.S1Auth ? window.S1Auth.need() : Promise.resolve(''))
      .then(function (tk) {
        if (HOSTED && !tk) throw signErr();
        return go(tk, false);
      })
      .then(function (r) {
        if (!r.ok)
          return r
            .json()
            .catch(function () {
              return {};
            })
            .then(function (j) {
              throw new Error(j.error || 'Server returned ' + r.status);
            });
        var rd = r.body.getReader(),
          dec = new TextDecoder(),
          buf = '',
          done = null,
          cancelled = false;
        function pump() {
          return rd.read().then(function (x) {
            if (x.done) return;
            buf += dec.decode(x.value, { stream: true });
            var i;
            while ((i = buf.indexOf('\n')) >= 0) {
              var ln = buf.slice(0, i).trim();
              buf = buf.slice(i + 1);
              if (!ln) continue;
              var m = JSON.parse(ln);
              if (m.step) onStep(m.step);
              if (m.partial) onPartial(m.partial);
              if (m.error) throw new Error(m.error);
              if (m.cancelled) cancelled = true;
              if (m.done) done = m.done;
            }
            return pump();
          });
        }
        return pump().then(function () {
          if (cancelled) return { cancelled: true };
          if (!done) throw new Error('The connection closed before results arrived');
          return done;
        });
      })
      .then(function (done) {
        if (done.cancelled) {
          var k = L.partial && ALL.length;
          stopLoad();
          setState(k ? '' : 'is-empty');
          if (k) render();
          return;
        }
        ALL = done.rows;
        store.set('recent', Array.from(new Set(lines.concat(store.get('recent') || []))).slice(0, 8));
        stopLoad();
        render();
        loadHist();
        examples();
        if (done.left != null && done.left <= 5 && ALL.length)
          banner(
            done.left === 0
              ? 'That was your last search for today. It resets at midnight.'
              : done.left + ' search' + (done.left === 1 ? '' : 'es') + ' left today.'
          );
        if (!ALL.length)
          banner('No products came back. The site may be blocking this server, or the term is too specific.');
      })
      .catch(function (e) {
        var kept = L.partial && ALL.length;
        stopLoad();
        if (!kept) ALL = [];
        setState(ALL.length ? '' : 'is-empty');
        if (ALL.length) render();
        console.warn('search error:', e);
        if (e && e.signin && window.S1Auth) bannerSignIn(text);
        else banner(friendly(e));
      })
      .then(function () {
        busy = false;
        $('#go').disabled = false;
      });
  }

  /* ---------- export ---------- */
  var OUT = ['platform', 'query', 'title', 'size', 'price', 'mrp', 'off', 'rating', 'reviews', 'tag', 'dup', 'url'];
  var csv = function () {
    return [OUT.join(',')]
      .concat(
        (window.__out || []).map(function (r) {
          return OUT.map(function (k) {
            return '"' + String(r[k] == null ? '' : r[k]).replace(/"/g, '""') + '"';
          }).join(',');
        })
      )
      .join('\n');
  };
  function dl(n, t, ty) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([t], { type: ty }));
    a.download = n;
    a.click();
  }
  var nm = function () {
    return (terms.join('_') || 'results').replace(/\W+/g, '_').slice(0, 40);
  };

  /* ---------- marketplace picker: a menu inside the search bar ---------- */
  var LOGO = { meesho: 'mk-meesho.png', flipkart: 'mk-flipkart.png' };
  // a daily self-test on the search server says whether each marketplace is working
  var HEALTH = {};
  function showHealth() {
    var box = $('#apHealth'),
      bad = HEALTH[PLAT] === 'fail';
    if (!box) {
      if (!bad || !$('#results')) return;
      box = document.createElement('p');
      box.id = 'apHealth';
      box.className = 'ap-alert';
      box.setAttribute('role', 'status');
      $('#results').insertBefore(box, $('#results').firstChild);
    }
    box.hidden = !bad;
    if (bad)
      box.textContent =
        NAMES[PLAT] + ' search is having trouble right now, so results may be missing. Please try again later.';
  }
  fetch('/api/search?health=1')
    .then(function (r) {
      return r.json();
    })
    .then(function (j) {
      HEALTH = j.search || {};
      showHealth();
    })
    .catch(function () {});
  function setPlat(p, quiet) {
    if (!NAMES[p]) return;
    PLAT = p;
    try {
      localStorage.setItem('plat', JSON.stringify(p));
    } catch (e) {}
    showHealth();
    $('#mkImg').src = LOGO[p];
    $('#mkName').textContent = NAMES[p];
    document.querySelectorAll('#mkMenu li').forEach(function (o) {
      o.setAttribute('aria-selected', o.dataset.p === p);
    });
    var q = $('#q');
    if (q) q.placeholder = innerWidth <= 520 ? 'Search a product' : 'Search a product on ' + NAMES[p];
    if (!quiet && ALL.length) {
      ALL = [];
      setState('is-empty');
      render();
    }
  }
  var mkBtn = $('#mkBtn'),
    mkMenu = $('#mkMenu');
  function mkOpen(open) {
    mkMenu.hidden = !open;
    mkBtn.setAttribute('aria-expanded', open);
    if (open) {
      var s = mkMenu.querySelector('[aria-selected="true"]');
      if (s) s.focus();
    }
  }
  mkBtn.addEventListener('click', function () {
    if (!busy) mkOpen(mkMenu.hidden);
  });
  mkMenu.addEventListener('click', function (e) {
    var o = e.target.closest('li[data-p]');
    if (!o) return;
    setPlat(o.dataset.p);
    mkOpen(false);
    $('#q').focus();
  });
  mkMenu.addEventListener('keydown', function (e) {
    var o = [].slice.call(mkMenu.querySelectorAll('li')),
      i = o.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      o[Math.min(o.length - 1, i + 1)].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      o[Math.max(0, i - 1)].focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (document.activeElement.dataset.p) {
        setPlat(document.activeElement.dataset.p);
        mkOpen(false);
        mkBtn.focus();
      }
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      mkOpen(false);
      mkBtn.focus();
    }
  });
  document.addEventListener('click', function (e) {
    if (!mkMenu.hidden && !e.target.closest('#mk')) mkOpen(false);
  });
  addEventListener('resize', function () {
    setPlat(PLAT, true);
  });

  /* ---------- wiring ---------- */
  $('#f').addEventListener('submit', function (e) {
    e.preventDefault();
    run($('#q').value);
  });
  ['#lim', '#m', '#ex'].forEach(function (s) {
    $(s).addEventListener('input', osum);
  });
  $('#m').onchange = function () {
    osum();
    render();
  };
  $('#ex').addEventListener('input', render);
  $('#tf').oninput = render;
  $('#optsH').onclick = function () {
    if (innerWidth <= 1100) $('#opts').classList.toggle('collapsed');
  };
  $('#dc').onclick = function () {
    dl(nm() + '.csv', csv(), 'text/csv');
  };
  $('#dj').onclick = function () {
    dl(nm() + '.json', JSON.stringify(window.__out || [], null, 1), 'application/json');
  };
  $('#cc').onclick = function () {
    navigator.clipboard
      .writeText(csv())
      .then(function () {
        $('#cc').textContent = 'Copied';
        setTimeout(function () {
          $('#cc').textContent = 'Copy';
        }, 1300);
      })
      .catch(function () {});
  };
  document.addEventListener('keydown', function (e) {
    var t = document.activeElement.tagName;
    if (e.key === '/' && t !== 'INPUT' && t !== 'SELECT' && t !== 'TEXTAREA') {
      e.preventDefault();
      $('#q').focus();
      $('#q').select();
    }
  });
  addEventListener('resize', collapseOpts);
  collapseOpts();
  osum();
  examples();
  loadHist();
  setPlat(PLAT, true);
})();
