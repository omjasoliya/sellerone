/* SellerOne · GST return helper page. The files are read by gst-worker.js in this browser; nothing is uploaded or saved. */
(function () {
  'use strict';
  var $ = function (s) {
    return document.querySelector(s);
  };
  var worker = null,
    waiting = {},
    nextId = 1,
    slots = {},
    report = null,
    todo = [],
    digits = 4,
    isSample = false,
    tab = 't7';

  function ask(type, data, transfer) {
    if (!worker) {
      worker = new Worker('gst-worker.js');
      worker.onmessage = function (e) {
        var w = waiting[e.data.id];
        delete waiting[e.data.id];
        if (w) e.data.ok ? w[0](e.data) : w[1](new Error(e.data.error));
      };
      worker.onerror = function () {
        Object.keys(waiting).forEach(function (k) {
          waiting[k][1](new Error('This browser could not open the file. Please update it, or try Chrome.'));
        });
        waiting = {};
        worker = null;
      };
    }
    return new Promise(function (ok, no) {
      var id = nextId++;
      waiting[id] = [ok, no];
      worker.postMessage(Object.assign({ id: id, type: type }, data), transfer || []);
    });
  }

  /* ---------- small helpers: everything from a file goes in as text, never as HTML ---------- */
  function el(tag, cls, kids) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    [].concat(kids == null ? [] : kids).forEach(function (k) {
      n.append(k);
    });
    return n;
  }
  function put(box, kids) {
    box.replaceChildren.apply(box, [].concat(kids));
  }
  var f2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    f0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  function money(v, whole) {
    return (v < 0 ? '−' : '') + '₹' + (whole ? f0 : f2).format(Math.abs(v));
  }
  function many(n, word) {
    return f0.format(n) + ' ' + word + (n === 1 ? '' : 's');
  }

  /* ---------- adding files ---------- */
  function error(msg) {
    var b = $('#gsErr');
    b.textContent = msg || '';
    b.hidden = !msg;
  }
  function busy(on) {
    $('#gsDrop').classList.toggle('busy', on);
    $('#gsDropText').textContent = on ? 'Reading your files…' : 'Drop your Meesho GST files here';
  }
  function drawSlots() {
    ['sales', 'returns'].forEach(function (k) {
      var s = slots[k],
        li = $('#gsSlot-' + k);
      li.classList.toggle('on', !!s);
      li.querySelector('em').textContent = s ? many(s.rows, 'row') : 'Not added yet';
    });
    $('#gsOnly').hidden = !(slots.sales && !slots.returns);
  }
  async function add(files) {
    files = Array.from(files || []);
    if (!files.length) return;
    error('');
    busy(true);
    var problem = '';
    for (var i = 0; i < files.length; i++) {
      try {
        var buf = await files[i].arrayBuffer();
        slots = (await ask('add', { name: files[i].name, buffer: buf }, [buf])).slots;
      } catch (e) {
        problem = e.message;
      }
    }
    busy(false);
    drawSlots();
    if (problem) return error(problem);
    if (slots.sales && slots.returns) build();
    else if (slots.returns) error('Got the returns file. Now add the sales file, tcs_sales.xlsx.');
  }
  async function build() {
    try {
      var r = await ask('build', { digits: digits });
      report = r.report;
      todo = r.todo;
    } catch (e) {
      return error(e.message);
    }
    draw();
    $('#gsStart').hidden = true;
    $('#gsOut').hidden = false;
    var y = $('#gsOut').getBoundingClientRect().top + window.scrollY - 24;
    window.scrollTo({ top: y, behavior: 'auto' });
    $('#gsMonth').focus({ preventScroll: true });
  }

  /* ---------- results ---------- */
  var LEVEL = { bad: 'Fix or confirm', check: 'Check', info: 'Good to know' };
  function warning(w) {
    var body = [el('h4', '', w.title), el('p', '', w.text)];
    if (w.rates && w.rates.length)
      body.push(
        el(
          'dl',
          '',
          w.rates.map(function (l) {
            return el('div', '', [el('dt', '', l.k), el('dd', '', l.v)]);
          })
        )
      );
    if (w.items && w.items.length) body.push(el('p', 'gs-items', w.items.join(', ')));
    return el('li', 'gs-w ' + w.level, [el('span', 'gs-chip', LEVEL[w.level]), el('div', '', body)]);
  }
  function table(heads, rows, foot) {
    var line = function (tag, cells) {
      return el(
        'tr',
        '',
        cells.map(function (c, i) {
          var isNum = typeof c === 'number',
            n = el(
              i === 0 && tag === 'td' ? 'th' : tag,
              isNum ? 'n' : '',
              isNum ? f2.format(c).replace('-', '−') : String(c)
            );
          if (i === 0 && tag === 'td') n.scope = 'row';
          return n;
        })
      );
    };
    var head = el(
      'tr',
      '',
      heads.map(function (h) {
        var n = el('th', h[1] ? 'n' : '', h[0]);
        n.scope = 'col';
        return n;
      })
    );
    var t = el('table', 'gs-t', [
      el('thead', '', head),
      el(
        'tbody',
        '',
        rows.map(function (r) {
          return line('td', r);
        })
      ),
    ]);
    if (foot) t.append(el('tfoot', '', line('td', foot)));
    var box = el('div', 'gs-scroll', t);
    box.tabIndex = 0;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Table, scroll sideways to see every column');
    return box;
  }
  var TAX = [
    ['Taxable value', 1],
    ['IGST', 1],
    ['CGST', 1],
    ['SGST', 1],
  ];
  function tax(r) {
    return [r.taxable, r.igst, r.cgst, r.sgst];
  }
  var VIEWS = {
    t7: function (r) {
      var out = [
        el('p', 'gs-where', 'GSTR-1 → “B2C (Others)”. One line for each state and rate, after returns.'),
        table(
          [['State'], ['Rate']].concat(TAX),
          r.table7.map(function (x) {
            return [x.code + ' ' + x.state, x.rate + '%'].concat(tax(x));
          }),
          ['Total', ''].concat(tax(r.total7))
        ),
      ];
      return out;
    },
    t14: function (r) {
      return [
        el(
          'p',
          'gs-where',
          'GSTR-1 → “Supplies made through e-commerce operators” → the TCS (section 52) tab. These are the same sales as Table 7, so the tax is not counted twice.'
        ),
        table(
          [['Meesho’s GSTIN']].concat(TAX),
          r.table14.map(function (x) {
            return [x.gstin].concat(tax(x));
          })
        ),
      ];
    },
    t12: function (r) {
      var seg = el('div', 'gs-seg');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'Your yearly sales');
      [
        [4, 'Up to ₹5 crore'],
        [6, 'More than ₹5 crore'],
      ].forEach(function (o) {
        var b = el('button', digits === o[0] ? 'on' : '', o[1]);
        b.type = 'button';
        b.setAttribute('aria-pressed', digits === o[0]);
        b.onclick = async function () {
          digits = o[0];
          var a = await ask('build', { digits: digits });
          report = a.report;
          draw();
        };
        seg.append(b);
      });
      return [
        el(
          'p',
          'gs-where',
          'GSTR-1 → “HSN-wise summary” → the B2C tab. Choose PCS (pieces) as the unit if you sell by the piece.'
        ),
        el('div', 'gs-turn', [el('span', '', 'Your yearly sales'), seg]),
        table(
          [['HSN code'], ['Quantity'], ['Rate']].concat(TAX),
          r.table12.map(function (x) {
            return [x.hsn, f0.format(x.qty), x.rate + '%'].concat(tax(x));
          }),
          ['Total', f0.format(r.total12.qty), ''].concat(tax(r.total12))
        ),
      ];
    },
    t3b: function (r) {
      return [
        el('p', 'gs-where', 'The portal fills most of GSTR-3B from your GSTR-1. Use these numbers to check it.'),
        table([['3.1 (a) Taxable sales']].concat(TAX), [
          ['Meesho sales, after returns', r.net, r.igst, r.cgst, r.sgst],
        ]),
        table(
          [['3.2 Customers in other states'], ['Taxable value', 1], ['IGST', 1]],
          r.table32.map(function (x) {
            return [x.code + ' ' + x.state, x.taxable, x.igst];
          })
        ),
      ];
    },
  };
  function drawTab() {
    document.querySelectorAll('.gs-tabs button').forEach(function (b) {
      var on = b.dataset.tab === tab;
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    });
    $('#gsPanel').setAttribute('aria-labelledby', 'gsTab-' + tab);
    put($('#gsPanel'), VIEWS[tab](report));
  }
  function draw() {
    var r = report;
    $('#gsSample').hidden = !isSample;
    $('#gsMonth').textContent = r.period.label;
    $('#gsWho').textContent = 'GSTIN ' + r.gstin + (r.homeState ? ' · ' + r.homeState : '');
    $('#gsGst').textContent = money(r.gst);
    put(
      $('#gsMini'),
      [
        ['Sales before tax', r.sales, many(r.counts.sales, 'order')],
        ['Returns', -r.returns || 0, many(r.counts.returns, 'return')],
        ['Net taxable sales', r.net, ''],
      ].map(function (x) {
        return el('div', '', [el('span', '', x[0]), el('b', '', money(x[1])), el('small', '', x[2])]);
      })
    );
    put(
      $('#gsSplit'),
      [
        ['IGST, other states', r.igst],
        ['CGST, ' + (r.homeState || 'your state'), r.cgst],
        ['SGST, ' + (r.homeState || 'your state'), r.sgst],
      ].map(function (x) {
        return el('li', '', [el('span', '', x[0]), el('b', '', money(x[1]))]);
      })
    );
    var risk = $('#gsRisk');
    risk.hidden = !r.risk;
    if (r.risk)
      put(risk, [
        el('b', '', 'You may owe about ' + money(r.risk.amount, true) + ' more'),
        el(
          'p',
          '',
          (r.risk.codes === 1 ? 'One product code may be' : r.risk.codes + ' product codes may be') +
            ' at too low a GST rate. This is an estimate for ' +
            r.period.label +
            ', if the higher rate is right and your prices stay the same.'
        ),
      ]);
    var serious = r.warnings.filter(function (w) {
      return w.level !== 'info';
    });
    $('#gsCheckLead').textContent = serious.length
      ? 'We compared your files with the official GST rate list and checked the sums.'
      : 'We checked the rates and the sums and found nothing to fix.';
    put($('#gsWarn'), r.warnings.map(warning));
    drawTab();
    put(
      $('#gsTodo'),
      todo.map(function (t) {
        return el('li', '', [el('b', '', t[0]), el('span', '', t[1])]);
      })
    );
    var now = new Date(),
      due = function (d) {
        return new Date(r.due.y, r.due.m - 1, d + 1) <= now;
      };
    put(
      $('#gsDue'),
      [
        ['GSTR-1', r.due.gstr1, 11],
        ['GSTR-3B', r.due.gstr3b, 20],
      ].map(function (x) {
        return el('li', due(x[2]) ? 'late' : '', [
          el('span', '', x[0]),
          el('b', '', x[1]),
          el('em', '', due(x[2]) ? 'Date has passed' : 'Usual date'),
        ]);
      })
    );
  }

  /* ---------- buttons ---------- */
  var drop = $('#gsDrop'),
    file = $('#gsFile');
  drop.onclick = function () {
    file.click();
  };
  file.onchange = function () {
    var f = Array.from(file.files);
    file.value = '';
    isSample = false;
    add(f);
  };
  ['dragover', 'dragenter'].forEach(function (n) {
    document.addEventListener(n, function (e) {
      e.preventDefault();
      drop.classList.add('over');
    });
  });
  document.addEventListener('dragleave', function (e) {
    if (!e.relatedTarget) drop.classList.remove('over');
  });
  document.addEventListener('drop', function (e) {
    e.preventDefault();
    drop.classList.remove('over');
    if ($('#gsStart').hidden) return;
    isSample = false;
    add(e.dataTransfer.files);
  });
  $('#gsOnly').onclick = build;
  $('#gsTry').onclick = async function () {
    error('');
    try {
      await ask('sample');
      isSample = true;
      build();
    } catch (e) {
      error(e.message);
    }
  };
  $('#gsAgain').onclick = async function () {
    slots = (await ask('reset')).slots;
    report = null;
    isSample = false;
    drawSlots();
    $('#gsOut').hidden = true;
    $('#gsStart').hidden = false;
    drop.focus();
  };
  $('#gsXlsx').onclick = async function () {
    try {
      var r = await ask('excel');
      var a = document.createElement('a'),
        u = URL.createObjectURL(
          new Blob([r.file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
        );
      a.href = u;
      a.download =
        (isSample ? 'sample-' : '') +
        'meesho-gst-' +
        report.period.y +
        '-' +
        String(report.period.m).padStart(2, '0') +
        '.xlsx';
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(u);
      }, 10000);
    } catch (e) {
      error(e.message);
    }
  };
  var tabs = Array.from(document.querySelectorAll('.gs-tabs button'));
  tabs.forEach(function (b, i) {
    b.onclick = function () {
      tab = b.dataset.tab;
      drawTab();
    };
    b.onkeydown = function (e) {
      var to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -9;
      if (to === -9) return;
      e.preventDefault();
      var n = tabs[(to + tabs.length) % tabs.length];
      n.focus();
      n.click();
    };
  });
  drawSlots();
})();
