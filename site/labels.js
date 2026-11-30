/* SellerOne · Label Trimmer: uploads PDFs to /api/pdf/trim and shows the trimmed result */
(function () {
  var $ = function (s) {
    return document.querySelector(s);
  };
  var MAX = 300 * 1024 * 1024;
  var HELP = {
    bottom:
      'Removes only the empty space under the last line of your label and invoice. Top and side margins stay as they are.',
    all: 'Also trims the empty margins at the top and sides, so the page fits the content tightly.',
  };
  var items = [],
    nextId = 1,
    running = 0,
    QUEUE = [];
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };
  var mode = function () {
    return document.querySelector('input[name=mode]:checked').value;
  };
  var task = function () {
    return document.querySelector('input[name=task]:checked').value;
  };
  var sortS = { state: 'idle', tok: 0 };
  var size = function (n) {
    return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  };
  var section = $('#upload');

  function banner(m) {
    var b = $('#banner');
    b.textContent = m || '';
    b.className = 'lb-banner' + (m ? ' show' : '');
  }
  function b64blob(b64, type) {
    var bin = atob(b64),
      u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: type });
  }
  function outName(n) {
    return n.replace(/\.pdf$/i, '') + '-trimmed.pdf';
  }

  /* ---------- list rendering ---------- */
  function cardHtml(it) {
    var head =
      '<div class="lb-name"><b title="' +
      esc(it.file.name) +
      '">' +
      esc(it.file.name) +
      '</b><em>' +
      size(it.file.size) +
      '</em></div>';
    if (it.state === 'busy')
      return (
        '<div class="lb-info">' + head + '<div class="lb-working"><span class="lb-spin"></span>Trimming…</div></div>'
      );
    if (it.state === 'err')
      return (
        '<div class="lb-info">' +
        head +
        '<div class="lb-error">' +
        esc(it.error) +
        '</div><div class="lb-acts"><button class="lb-rm" data-rm="' +
        it.id +
        '" type="button">Remove</button></div></div>'
      );
    var r = it.res,
      trimmed = r.trimmed_pages > 0;
    var stat = trimmed
      ? '<span><strong>' + r.saved_pct + '%</strong>empty space removed</span>'
      : '<span class="lb-ok">✓ Already tight, nothing to trim</span>';
    var pages =
      '<span class="lb-pages">' +
      r.trimmed_pages +
      ' of ' +
      r.pages +
      ' page' +
      (r.pages > 1 ? 's' : '') +
      ' trimmed</span>';
    return (
      '<div class="lb-info">' +
      head +
      '<div class="lb-stat">' +
      stat +
      pages +
      '</div>' +
      '<div class="lb-acts"><button class="btn" data-dl="' +
      it.id +
      '" type="button">Download PDF</button><button class="btn ghost" data-open="' +
      it.id +
      '" type="button">Open</button><button class="lb-rm" data-rm="' +
      it.id +
      '" type="button">Remove</button></div></div>' +
      '<div><div class="lb-thumbs"><div class="lb-th"><img alt="Page 1 before trimming" src="' +
      r.before +
      '">Before</div>' +
      '<svg class="lb-arrow2" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' +
      '<div class="lb-th after"><img alt="Page 1 after trimming" src="' +
      r.after +
      '">After</div></div>' +
      (trimmed ? '<p class="lb-legend"><i></i>kept</p>' : '') +
      '</div>'
    );
  }
  function render() {
    var tr = task() === 'trim';
    section.classList.toggle('has-files', items.length > 0);
    $('#trimOpts').hidden = !tr;
    $('#sortOpts').hidden = tr;
    $('#list').style.display = tr ? '' : 'none';
    if (!tr) {
      $('#dlAll').style.display = 'none';
      renderSort();
      $('#listcount').innerHTML = items.length
        ? '<b>' + items.length + '</b> file' + (items.length > 1 ? 's' : '') + ' added'
        : '';
      return;
    }
    $('#sortBox').hidden = true;
    var done = items.filter(function (i) {
      return i.state === 'ok';
    }).length;
    $('#listcount').innerHTML = items.length
      ? '<b>' +
        items.length +
        '</b> file' +
        (items.length > 1 ? 's' : '') +
        (done < items.length ? ' · ' + done + ' done' : '')
      : '';
    $('#dlAll').style.display = done > 1 ? '' : 'none';
    var list = $('#list');
    // update cards in place so scrolling/buttons are not disturbed
    var have = {};
    Array.prototype.forEach.call(list.children, function (c) {
      have[c.dataset.id] = c;
    });
    items.forEach(function (it, idx) {
      var el = have[it.id];
      delete have[it.id];
      if (!el) {
        el = document.createElement('div');
        el.dataset.id = it.id;
        list.appendChild(el);
      }
      el.className = 'lb-card' + (it.state === 'busy' ? ' busy' : it.state === 'err' ? ' err' : '');
      if (el.dataset.state !== it.state || el.dataset.mode !== it.mode) {
        el.innerHTML = cardHtml(it);
        el.dataset.state = it.state;
        el.dataset.mode = it.mode || '';
      }
    });
    Object.keys(have).forEach(function (k) {
      list.removeChild(have[k]);
    });
  }

  /* ---------- processing queue (2 at a time) ---------- */
  function pump() {
    while (running < 2 && QUEUE.length) {
      var it = QUEUE.shift();
      if (items.indexOf(it) < 0) continue;
      running++;
      process(it).then(function () {
        running--;
        pump();
      });
    }
  }
  function process(it) {
    it.state = 'busy';
    it.mode = mode();
    render();
    var m = it.mode;
    return LabelEngine.trim(it.file, m)
      .then(function (j) {
        if (items.indexOf(it) < 0) return;
        if (it.url) URL.revokeObjectURL(it.url);
        it.blob = new Blob([j.pdf], { type: 'application/pdf' });
        it.url = URL.createObjectURL(it.blob);
        it.res = j;
        it.state = 'ok';
        render();
      })
      .catch(function (e) {
        if (items.indexOf(it) < 0) return;
        it.state = 'err';
        it.error = e && e.friendly ? e.message : 'We couldn’t process that file. Please try another PDF.';
        render();
      });
  }

  function add(files) {
    banner('');
    var skipped = [];
    Array.prototype.forEach.call(files, function (f) {
      var isPdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
      if (!isPdf) {
        skipped.push(f.name + ' isn’t a PDF');
        return;
      }
      if (f.size > MAX) {
        skipped.push(f.name + ' is larger than 300 MB');
        return;
      }
      if (!f.size) {
        skipped.push(f.name + ' is empty');
        return;
      }
      var it = { id: nextId++, file: f, state: 'idle' };
      items.push(it);
      if (window.LabelStore) LabelStore.save(f, task());
    });
    if (skipped.length) banner('Skipped: ' + skipped.join('; ') + '.');
    refresh();
  }
  function queue(it) {
    it.state = 'busy';
    QUEUE.push(it);
  }
  function reprocessAll() {
    items.forEach(function (it) {
      if (it.state !== 'busy') queue(it);
    });
    render();
    pump();
  }
  function refresh() {
    if (task() === 'trim') {
      items.forEach(function (it) {
        if (it.state === 'idle' || (it.state === 'ok' && it.mode !== mode())) queue(it);
      });
      render();
      pump();
    } else {
      render();
      runSort();
    }
  }

  /* ---------- sorting (pickup / SKU) ---------- */
  function runSort() {
    var tok = ++sortS.tok;
    if (!items.length) {
      sortS = { state: 'idle', tok: tok };
      renderSort();
      return;
    }
    var bx = $('#sortBox');
    if (sortS.state === 'ok' && bx.offsetHeight)
      bx.style.minHeight = bx.offsetHeight + 'px'; /* keep the page from jumping while re-sorting */
    sortS.state = 'busy';
    renderSort();
    var by = task(),
      trim = $('#sortTrim').checked;
    LabelEngine.sort(
      items.map(function (x) {
        return x.file;
      }),
      by,
      trim,
      function (d, t) {
        if (tok !== sortS.tok) return;
        var el = document.querySelector('#sortBox .lb-working');
        if (el) el.lastChild.textContent = 'Reading labels… ' + d + ' of ' + t;
      }
    )
      .then(function (j) {
        if (tok !== sortS.tok) return;
        if (sortS.url) URL.revokeObjectURL(sortS.url);
        sortS = { state: 'ok', tok: tok, res: j, by: by, blob: null };
        sortS.blob = new Blob([j.pdf], { type: 'application/pdf' });
        sortS.url = URL.createObjectURL(sortS.blob);
        renderSort();
        $('#sortBox').style.minHeight = '';
      })
      .catch(function (e) {
        if (tok !== sortS.tok) return;
        sortS = {
          state: 'err',
          tok: tok,
          error: e && e.friendly ? e.message : 'We couldn’t sort those files. Please try other PDFs.',
        };
        renderSort();
        $('#sortBox').style.minHeight = '';
      });
  }
  function trackBtn(r, pk) {
    if (!pk || !r.awbs) return '';
    var page = /\.html$/.test(location.pathname) ? 'courier-tracking.html' : 'courier-tracking',
      out = '';
    [
      ['delhivery', 'Delhivery'],
      ['valmo', 'Valmo'],
      ['shadowfax', 'Shadowfax'],
    ].forEach(function (c) {
      var a = r.awbs[c[0]];
      if (!a || !a.length) return;
      var n = a.length;
      out +=
        '<a class="btn ghost" href="' +
        page +
        '?awb=' +
        encodeURIComponent(a.slice(0, 30).join(',')) +
        '">Track ' +
        n +
        ' ' +
        c[1] +
        ' parcel' +
        (n > 1 ? 's' : '') +
        (n > 30 ? ' (first 30)' : '') +
        '</a>';
    });
    return out;
  }
  function sortName() {
    return task() === 'pickup' ? 'labels-pickup-sorted.pdf' : 'labels-sku-sorted.pdf';
  }
  function renderSort() {
    var box = $('#sortBox');
    if (task() === 'trim' || !items.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var files =
      '<details class="lb-fl"' +
      (items.length <= 4 ? ' open' : '') +
      '><summary>Files added (' +
      items.length +
      ')</summary><div class="lb-files">' +
      items
        .map(function (it) {
          return (
            '<span class="lb-file" title="' +
            esc(it.file.name) +
            '"><b>' +
            esc(it.file.name) +
            '</b><button type="button" data-rm="' +
            it.id +
            '" aria-label="Remove ' +
            esc(it.file.name) +
            '">×</button></span>'
          );
        })
        .join('') +
      '</div></details>';
    var h,
      tbl = '';
    if (sortS.state === 'busy' || sortS.state === 'idle')
      h = '<div class="lb-working"><span class="lb-spin"></span>Reading and sorting your labels…</div>';
    else if (sortS.state === 'err') h = '<div class="lb-error">' + esc(sortS.error) + '</div>';
    else {
      var r = sortS.res,
        pk = sortS.by === 'pickup';
      var chips = pk
        ? '<div class="lb-cdl"><p class="lb-cap">Download by courier partner</p><div class="lb-groups">' +
          r.groups
            .map(function (g, i) {
              return (
                '<button type="button" class="lb-gp" data-part="' +
                i +
                '" title="Download ' +
                esc(g.name) +
                ' labels"><b>' +
                esc(g.name) +
                '</b><span>' +
                g.count +
                ' label' +
                (g.count > 1 ? 's' : '') +
                '</span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></button>'
              );
            })
            .join('') +
          '</div></div>'
        : '';
      var note = '';
      if (r.unreadable)
        note +=
          '<p class="lb-note">' +
          r.unreadable +
          ' page' +
          (r.unreadable > 1 ? 's' : '') +
          ' didn’t look like a Meesho label, so ' +
          (r.unreadable > 1 ? 'they were' : 'it was') +
          ' placed at the end.</p>';
      else if (pk && r.no_courier)
        note +=
          '<p class="lb-note">' +
          r.no_courier +
          ' label' +
          (r.no_courier > 1 ? 's' : '') +
          ' had no courier name and ' +
          (r.no_courier > 1 ? 'are' : 'is') +
          ' listed last.</p>';
      var prev = 0,
        rows = r.rows
          .map(function (x, i) {
            var nw = x.g !== prev;
            prev = x.g;
            return (
              '<tr class="' +
              (x.g % 2 ? '' : 'alt') +
              (nw && i ? ' gstart' : '') +
              '"><td class="n">' +
              (i + 1) +
              '</td>' +
              (pk ? '<td>' + esc(x.courier || '—') + '</td>' : '') +
              '<td class="sku">' +
              esc(x.sku || '—') +
              (x.more ? ' <small>+' + x.more + ' more</small>' : '') +
              '</td><td>' +
              esc(x.size || '—') +
              '</td><td>' +
              esc(x.color || '—') +
              '</td><td class="q">' +
              x.qty +
              '</td><td class=\"q\">' +
              x.total +
              '</td></tr>'
            );
          })
          .join('');
      h =
        '<div class="lb-stat"><span><strong>' +
        r.pages +
        '</strong>label' +
        (r.pages > 1 ? 's' : '') +
        ' sorted</span>' +
        (r.saved_pct > 0 ? '<span class="lb-pages">' + r.saved_pct + '% empty space removed</span>' : '') +
        '</div>' +
        chips +
        note +
        '<div class="lb-acts"><button class="btn" data-sdl type="button">' +
        (pk ? 'Download all couriers (one PDF)' : 'Download sorted PDF') +
        '</button><button class="btn ghost" data-sopen type="button">Open</button>' +
        trackBtn(r, pk) +
        '</div>' +
        '';
      tbl =
        '<div class="lb-card lb-tcard"><div class="lb-thead"><b>Print order</b><span>' +
        r.pages +
        ' labels' +
        (pk ? ' · ' + r.groups.length + ' courier' + (r.groups.length > 1 ? 's' : '') : '') +
        ' · same product family kept together</span></div><div class="lb-tw"><table><thead><tr><th>#</th>' +
        (pk ? '<th>Courier</th>' : '') +
        '<th>SKU</th><th>Size</th><th>Color</th><th>Qty</th><th>SKU total</th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div></div>';
    }
    var ds = box.querySelectorAll('details'),
      openF = ds[0] && ds[0].open,
      sc = box.querySelector('.lb-tw'),
      st = sc ? sc.scrollTop : 0;
    box.innerHTML =
      '<div class="lb-card lb-sortcard"><div class="lb-info"><div class="lb-name"><b>' +
      (task() === 'pickup' ? 'Pickup sorting' : 'SKU sorting') +
      '</b><em>' +
      (task() === 'pickup' ? 'courier A–Z · SKU Z–A' : 'SKU Z–A') +
      '</em></div>' +
      h +
      files +
      '</div></div>' +
      tbl;
    var d2 = box.querySelectorAll('details');
    if (openF !== undefined && d2[0]) d2[0].open = openF;
    var sc2 = box.querySelector('.lb-tw');
    if (sc2) sc2.scrollTop = st;
  }
  $('#sortBox').addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.part !== undefined && sortS.res && sortS.res.parts) {
      var i = +t.dataset.part,
        u = URL.createObjectURL(new Blob([sortS.res.parts[i]], { type: 'application/pdf' })),
        a0 = document.createElement('a');
      a0.href = u;
      a0.download = 'labels-' + sortS.res.groups[i].name.replace(/[^\w]+/g, '-').toLowerCase() + '.pdf';
      document.body.appendChild(a0);
      a0.click();
      a0.remove();
      setTimeout(function () {
        URL.revokeObjectURL(u);
      }, 4000);
      return;
    }
    if (t.hasAttribute('data-sdl') && sortS.url) {
      var a = document.createElement('a');
      a.href = sortS.url;
      a.download = sortName();
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else if (t.hasAttribute('data-sopen') && sortS.url) window.open(sortS.url, '_blank', 'noopener');
    else if (t.dataset.rm) {
      var id = +t.dataset.rm;
      items = items.filter(function (x) {
        return x.id !== id;
      });
      if (items.length) refresh();
      else {
        sortS.tok++;
        render();
      }
    }
  });
  document.querySelectorAll('input[name=task]').forEach(function (r) {
    r.addEventListener('change', refresh);
  });
  $('#sortTrim').addEventListener('change', function () {
    if (task() !== 'trim') runSort();
  });

  /* ---------- events ---------- */
  var drop = $('#drop'),
    input = $('#file');
  drop.addEventListener('click', function () {
    input.click();
  });
  drop.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input.click();
    }
  });
  $('#heroPick').addEventListener('click', function () {
    input.click();
  });
  input.addEventListener('change', function () {
    if (input.files.length) add(input.files);
    input.value = '';
  });
  ['dragenter', 'dragover'].forEach(function (t) {
    drop.addEventListener(t, function (e) {
      e.preventDefault();
      drop.classList.add('over');
    });
  });
  ['dragleave', 'drop'].forEach(function (t) {
    drop.addEventListener(t, function (e) {
      e.preventDefault();
      drop.classList.remove('over');
    });
  });
  drop.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files.length) add(e.dataTransfer.files);
  });
  // dropping anywhere on the page should not navigate away to the PDF
  window.addEventListener('dragover', function (e) {
    e.preventDefault();
  });
  window.addEventListener('drop', function (e) {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files.length && !drop.contains(e.target)) add(e.dataTransfer.files);
  });

  $('#list').addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    var id = +(t.dataset.dl || t.dataset.open || t.dataset.rm),
      it = items.filter(function (x) {
        return x.id === id;
      })[0];
    if (!it) return;
    if (t.dataset.dl) {
      var a = document.createElement('a');
      a.href = it.url;
      a.download = outName(it.file.name);
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else if (t.dataset.open) {
      window.open(it.url, '_blank', 'noopener');
    } else if (t.dataset.rm) {
      if (it.url) URL.revokeObjectURL(it.url);
      items = items.filter(function (x) {
        return x !== it;
      });
      render();
    }
  });
  $('#dlAll').addEventListener('click', function () {
    items
      .filter(function (i) {
        return i.state === 'ok';
      })
      .forEach(function (it, i) {
        setTimeout(function () {
          var a = document.createElement('a');
          a.href = it.url;
          a.download = outName(it.file.name);
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, i * 350);
      });
  });
  $('#clearAll').addEventListener('click', function () {
    items.forEach(function (it) {
      if (it.url) URL.revokeObjectURL(it.url);
    });
    items = [];
    QUEUE.length = 0;
    sortS.tok++;
    banner('');
    render();
  });
  document.querySelectorAll('input[name=mode]').forEach(function (r) {
    r.addEventListener('change', function () {
      $('#modeHelp').textContent = HELP[mode()];
      reprocessAll();
    });
  });
  $('#modeHelp').textContent = HELP[mode()];
  render();
})();
/* deep link from the assistant: labels.html?task=trim|pickup|sku */
(function () {
  try {
    var t = new URLSearchParams(location.search).get('task'),
      r = t && document.querySelector('input[name=task][value="' + t + '"]');
    if (r && !r.checked) {
      r.checked = true;
      r.dispatchEvent(new Event('change', { bubbles: true }));
    }
  } catch (e) {}
})();
