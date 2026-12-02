/* SellerOne · listing writer page. Sends the form to /api/listing (Google sign-in needed) and shows the result.
   Everything the AI returns is put on the page as plain text, never as HTML. */
(function () {
  var $ = function (s) {
    return document.querySelector(s);
  };
  var form = $('#lwForm'),
    out = $('#lwOut'),
    go = $('#lwGo'),
    busy = false;
  if (!form) return;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function val(id) {
    var n = document.getElementById(id);
    return n ? n.value.trim() : '';
  }
  function radio(name) {
    var r = form.querySelector('input[name="' + name + '"]:checked');
    return r ? r.value : '';
  }
  function copy(text, btn) {
    var done = function () {
      var o = btn.textContent;
      btn.textContent = 'Copied';
      btn.classList.add('ok');
      setTimeout(function () {
        btn.textContent = o;
        btn.classList.remove('ok');
      }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      var t = el('textarea');
      t.value = text;
      t.setAttribute('readonly', '');
      t.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(t);
      t.select();
      try {
        document.execCommand('copy');
        done();
      } catch (e) {}
      t.remove();
    }
  }
  function copyBtn(getText) {
    var b = el('button', 'lw-copy', 'Copy');
    b.type = 'button';
    b.addEventListener('click', function () {
      copy(getText(), b);
    });
    return b;
  }
  function block(title, hint) {
    var c = el('section', 'lw-res');
    var h = el('div', 'lw-res-h');
    h.appendChild(el('h3', '', title));
    if (hint) h.appendChild(el('span', 'lw-hint', hint));
    c.appendChild(h);
    return c;
  }

  function show(r) {
    out.textContent = '';
    var limit = (r.limits && r.limits.title) || 100;
    var t = block('Titles', 'Pick one. Under ' + limit + ' characters.');
    r.titles.forEach(function (x) {
      var row = el('div', 'lw-item');
      var tx = el('div', 'lw-tx', x);
      var n = el('span', 'lw-count' + (x.length > limit ? ' over' : ''), x.length + '/' + limit);
      row.appendChild(tx);
      row.appendChild(n);
      row.appendChild(
        copyBtn(function () {
          return x;
        })
      );
      t.appendChild(row);
    });
    out.appendChild(t);
    if (r.bullets && r.bullets.length) {
      var b = block('Bullet points');
      var ul = el('ul', 'lw-bul');
      r.bullets.forEach(function (x) {
        ul.appendChild(el('li', '', x));
      });
      b.appendChild(ul);
      b.querySelector('.lw-res-h').appendChild(
        copyBtn(function () {
          return r.bullets.join('\n');
        })
      );
      out.appendChild(b);
    }
    if (r.description) {
      var d = block('Description');
      d.querySelector('.lw-res-h').appendChild(
        copyBtn(function () {
          return r.description;
        })
      );
      r.description.split(/\n\n+/).forEach(function (p) {
        d.appendChild(el('p', 'lw-p', p));
      });
      out.appendChild(d);
    }
    if (r.keywords && r.keywords.length) {
      var k = block('Search words');
      k.querySelector('.lw-res-h').appendChild(
        copyBtn(function () {
          return r.keywords.join(', ');
        })
      );
      var w = el('div', 'lw-chips');
      r.keywords.forEach(function (x) {
        w.appendChild(el('span', '', x));
      });
      k.appendChild(w);
      out.appendChild(k);
    }
    var note = el(
      'p',
      'lw-fine',
      'Read each line and fix anything that does not match your product. Check your category rules on the marketplace before you upload.'
    );
    if (r.left != null && r.left <= 5)
      note.textContent += ' You can write ' + r.left + ' more listing' + (r.left === 1 ? '' : 's') + ' today.';
    out.appendChild(note);
    if (window.matchMedia('(max-width:900px)').matches) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function message(text) {
    out.textContent = '';
    var m = el('div', 'lw-msg');
    m.setAttribute('role', 'alert');
    m.textContent = text;
    out.appendChild(m);
  }
  function loading() {
    out.textContent = '';
    var l = el('div', 'lw-load');
    l.appendChild(el('span', 'lw-dots'));
    l.appendChild(el('p', '', 'Writing your listing…'));
    out.appendChild(l);
  }

  function send(token, again) {
    return fetch('/api/listing', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify({
        market: radio('market'),
        lang: radio('lang'),
        product: val('lwProduct'),
        material: val('lwMaterial'),
        color: val('lwColor'),
        size: val('lwSize'),
        brand: val('lwBrand'),
        features: val('lwFeatures'),
        audience: val('lwAudience'),
        keywords: val('lwKeywords'),
      }),
    }).then(function (r) {
      return r
        .json()
        .catch(function () {
          return {};
        })
        .then(function (j) {
          if (r.status === 401 && !again && window.S1Auth)
            return window.S1Auth.need().then(function (t2) {
              return send(t2, true);
            });
          if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
          return j;
        });
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    if (val('lwProduct').length < 3) {
      $('#lwProduct').focus();
      message('Please tell us what the product is, for example "Women\'s cotton kurti".');
      return;
    }
    busy = true;
    go.disabled = true;
    var need = window.S1Auth ? window.S1Auth.need() : Promise.reject(new Error('Sign-in is not available right now.'));
    need
      .then(function (tk) {
        loading();
        return send(tk, false);
      })
      .then(show)
      .catch(function (err) {
        message((err && err.message) || 'Something went wrong. Please try again.');
      })
      .then(function () {
        busy = false;
        go.disabled = false;
      });
  });
})();
