/* SellerOne · Label engine — runs entirely in the browser (pdf.js reads + draws pages, pdf-lib rebuilds the PDF).
   Nothing is uploaded: files never leave the visitor's device. */
(function () {
  var INK = 235,
    SCALE = 2,
    PAD = 10,
    MIN_GAIN = 0.02,
    PREVIEW = 0.8,
    MAX_PAGES = 3000;
  var SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '3XL', '4XL', '5XL'];
  var SIZE_RE = /^(?:XXS|XS|S|M|L|XL|XXL|XXXL|\dXL|\d{1,3}|ONE|FREE)$/i;
  var ROW_A = /^(.+)\s+(XXS|XS|S|M|L|XL|XXL|XXXL|\dXL|Free\s?Size|One\s?Size|Free)\s+(\d+)\s+(.+?)\s+\d{6,}_\d+$/i,
    ROW_B = /^(.+)\s+(\d{1,3})\s+(\d+)\s+(.+?)\s+\d{6,}_\d+$/;
  var UNKNOWN = 'Courier not found';

  function LabelError(m) {
    this.message = m;
    this.friendly = true;
  }
  LabelError.prototype = Object.create(Error.prototype);

  function ready() {
    if (!window.pdfjsLib || !window.PDFLib)
      throw new LabelError('The PDF tools could not load. Please refresh the page and try again.');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  }
  var tick = function () {
    return new Promise(function (r) {
      setTimeout(r, 0);
    });
  };

  function open(file) {
    ready();
    return file
      .arrayBuffer()
      .then(function (buf) {
        var head = new Uint8Array(buf.slice(0, 1024)),
          s = '';
        for (var i = 0; i < head.length; i++) s += String.fromCharCode(head[i]);
        if (s.indexOf('%PDF-') < 0) throw new LabelError(file.name + ' doesn’t look like a PDF file.');
        return pdfjsLib
          .getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false })
          .promise.then(function (js) {
            return PDFLib.PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false }).then(function (lib) {
              if (js.numPages === 0) throw new LabelError('This PDF has no pages.');
              return { js: js, lib: lib, name: file.name };
            });
          });
      })
      .catch(function (e) {
        if (e && e.friendly) throw e;
        if (e && e.name === 'PasswordException')
          throw new LabelError('This PDF is password-protected. Please remove the password and try again.');
        throw new LabelError('This PDF can’t be opened. It may be damaged or password-protected.');
      });
  }

  /* ---------- content box (display points) ---------- */
  function renderGray(page, scale) {
    var vp = page.getViewport({ scale: scale }),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(vp.width));
    c.height = Math.max(1, Math.ceil(vp.height));
    var g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    return page.render({ canvasContext: g, viewport: vp }).promise.then(function () {
      return { c: c, g: g, vp: vp };
    });
  }
  function contentBox(r) {
    var w = r.c.width,
      h = r.c.height,
      d = r.g.getImageData(0, 0, w, h).data,
      top = -1,
      bottom = -1,
      left = w,
      right = -1;
    for (var y = 0; y < h; y++) {
      var o = y * w * 4,
        a = -1,
        b = -1;
      for (var x = 0; x < w; x++) {
        var k = o + x * 4;
        if ((d[k] * 299 + d[k + 1] * 587 + d[k + 2] * 114) / 1000 < INK) {
          if (a < 0) a = x;
          b = x;
        }
      }
      if (a < 0) continue;
      if (top < 0) top = y;
      bottom = y;
      if (a < left) left = a;
      if (b > right) right = b;
    }
    if (top < 0) return null;
    var fx = r.vp.width / w,
      fy = r.vp.height / h,
      s = SCALE;
    return [(left * fx) / s, (top * fy) / s, ((right + 1) * fx) / s, ((bottom + 1) * fy) / s];
  }
  /* display rectangle -> PDF box, honouring page rotation (same maths as the server version) */
  function toPageBox(libPage, rect) {
    var cb = libPage.getCropBox(),
      L = cb.x,
      B = cb.y,
      W = cb.width,
      H = cb.height,
      T = B + H;
    var rot = ((libPage.getRotation().angle % 360) + 360) % 360;
    function un(dx, dy) {
      return rot === 90 ? [dy, H - dx] : rot === 180 ? [W - dx, H - dy] : rot === 270 ? [W - dy, dx] : [dx, dy];
    }
    var a = un(rect[0], rect[1]),
      b = un(rect[2], rect[3]);
    var x0 = Math.min(a[0], b[0]),
      x1 = Math.max(a[0], b[0]),
      y0 = Math.min(a[1], b[1]),
      y1 = Math.max(a[1], b[1]);
    return { x: L + x0, y: T - y1, width: x1 - x0, height: y1 - y0 };
  }
  function applyBox(libPage, rect) {
    var b = toPageBox(libPage, rect);
    libPage.setMediaBox(b.x, b.y, b.width, b.height);
    libPage.setCropBox(b.x, b.y, b.width, b.height);
    libPage.setTrimBox(b.x, b.y, b.width, b.height);
    libPage.setBleedBox(b.x, b.y, b.width, b.height);
    libPage.setArtBox(b.x, b.y, b.width, b.height);
  }
  function keepRect(box, pw, ph, mode) {
    if (!box) return null;
    var l = box[0],
      t = box[1],
      r = box[2],
      b = box[3],
      keep =
        mode === 'all'
          ? [Math.max(0, l - PAD), Math.max(0, t - PAD), Math.min(pw, r + PAD), Math.min(ph, b + PAD)]
          : [0, 0, pw, Math.min(ph, b + PAD)];
    var gain = 1 - ((keep[2] - keep[0]) * (keep[3] - keep[1])) / (pw * ph);
    return gain >= MIN_GAIN ? keep : null;
  }
  function previews(page, keep) {
    return renderGray(page, PREVIEW).then(function (r) {
      var pw = r.vp.width / PREVIEW,
        ph = r.vp.height / PREVIEW,
        s = PREVIEW,
        g = r.g;
      var after = document.createElement('canvas');
      var k = keep || [0, 0, pw, ph],
        sx = Math.round(k[0] * s),
        sy = Math.round(k[1] * s),
        sw = Math.max(1, Math.round((k[2] - k[0]) * s)),
        sh = Math.max(1, Math.round((k[3] - k[1]) * s));
      after.width = sw;
      after.height = sh;
      after.getContext('2d').drawImage(r.c, sx, sy, sw, sh, 0, 0, sw, sh);
      if (keep) {
        g.strokeStyle = '#dc2626';
        g.lineWidth = 2;
        g.strokeRect(sx + 1, sy + 1, sw - 2, sh - 2);
      }
      return { before: r.c.toDataURL('image/png'), after: after.toDataURL('image/png') };
    });
  }

  /* ---------- Meesho label reading ---------- */
  function pageLines(page) {
    return page.getTextContent().then(function (tc) {
      var stream = tc.items
        .filter(function (i) {
          return i.str && i.str.trim();
        })
        .map(function (i) {
          return i.str.trim();
        });
      var it = tc.items
        .filter(function (i) {
          return i.str && i.str.trim();
        })
        .map(function (i) {
          return { s: i.str.trim(), x: i.transform[4], y: i.transform[5] };
        });
      it.sort(function (a, b) {
        return b.y - a.y || a.x - b.x;
      });
      var lines = [],
        cur = null;
      it.forEach(function (i) {
        if (!cur || cur.y - i.y > 4) {
          cur = { y: i.y, parts: [] };
          lines.push(cur);
        }
        cur.parts.push(i);
      });
      var out = lines.map(function (l) {
        l.parts.sort(function (a, b) {
          return a.x - b.x;
        });
        return l.parts
          .map(function (p) {
            return p.s;
          })
          .join(' ');
      });
      out.stream = stream;
      return out;
    });
  }
  function parseLabel(lines) {
    var courier = null,
      i,
      s,
      st = lines.stream || [];
    /* courier = the text just before "Pickup", read in the PDF's own text order (columns never get mixed up) */
    for (i = 0; i < st.length; i++) {
      s = st[i];
      if (/\bpickup\b/i.test(s)) {
        if (s.toLowerCase() === 'pickup') {
          var j = i - 1;
          while (j >= 0 && (!st[j] || /^(COD|Prepaid)\b/i.test(st[j]))) j--;
          courier = j >= 0 ? st[j] : null;
        } else courier = s.replace(/\s*\bpickup\b\s*/gi, ' ').trim() || null;
        break;
      }
    }
    /* the courier's tracking number (AWB): the first 12-16 digit line above "Product Details" */
    var awb = '';
    for (i = 0; i < st.length; i++) {
      if (/^product details/i.test(st[i])) break;
      if (/^(?:\d{12,16}|[A-Z]{1,3}\d{8,16}|SF\d{6,}[A-Z]{0,4})$/.test(st[i])) {
        awb = st[i];
        break;
      }
    }
    var items = [],
      start = -1;
    for (i = 0; i < lines.length; i++)
      if (/^SKU\s+Size\s+Qty/i.test(lines[i])) {
        start = i;
        break;
      }
    if (start >= 0) {
      var end = lines.length;
      for (i = start + 1; i < lines.length; i++)
        if (/^fold here/i.test(lines[i])) {
          end = i;
          break;
        }
      var blob = lines.slice(start + 1, end).join(' '),
        rows = blob.match(/.+?\d{6,}_\d+/g) || [];
      rows.forEach(function (row) {
        row = row.trim();
        var m = ROW_A.exec(row) || ROW_B.exec(row);
        if (m)
          items.push({
            sku: m[1].trim(),
            size: /^free\s?size$/i.test(m[2]) ? 'Free Size' : m[2].toUpperCase(),
            qty: parseInt(m[3], 10),
            color: m[4].trim(),
          });
      });
    }
    return { courier: courier, awb: awb, items: items };
  }
  function nat(s) {
    return (s.toLowerCase().match(/\d+|\D+/g) || []).map(function (p) {
      return /^\d/.test(p) ? [0, parseInt(p, 10)] : [1, p];
    });
  }
  function cmpNat(a, b) {
    var A = nat(a),
      B = nat(b),
      n = Math.min(A.length, B.length);
    for (var i = 0; i < n; i++) {
      if (A[i][0] !== B[i][0]) return A[i][0] < B[i][0] ? -1 : 1;
      if (A[i][1] !== B[i][1]) return A[i][1] < B[i][1] ? -1 : 1;
    }
    return A.length - B.length;
  }
  function baseSku(s) {
    return s
      .trim()
      .replace(/(?<=\d)[A-Za-z]{1,2}$/, '')
      .toLowerCase();
  }
  function sizeRank(s) {
    s = (s || '').toUpperCase();
    var i = SIZES.indexOf(s);
    return i >= 0 ? i : /^\d+$/.test(s) ? 100 + parseInt(s, 10) : SIZES.length;
  }

  /* ---------- public: trim one file ---------- */
  function trim(file, mode, onProgress) {
    return open(file).then(function (doc) {
      var n = doc.js.numPages;
      if (n > MAX_PAGES) throw new LabelError('Too many pages (limit ' + MAX_PAGES + ').');
      var oldA = 0,
        newA = 0,
        changed = 0,
        per = [],
        prev = null,
        p = Promise.resolve();
      var libPages = doc.lib.getPages();
      function step(i) {
        return doc.js
          .getPage(i + 1)
          .then(function (page) {
            var v = page.getViewport({ scale: 1 }),
              pw = v.width,
              ph = v.height;
            return renderGray(page, SCALE).then(function (r) {
              var box = contentBox(r);
              r.c.width = r.c.height = 0;
              var keep = keepRect(box, pw, ph, mode);
              oldA += pw * ph;
              if (keep) {
                applyBox(libPages[i], keep);
                newA += (keep[2] - keep[0]) * (keep[3] - keep[1]);
                changed++;
              } else newA += pw * ph;
              if (per.length < 50)
                per.push({
                  w: Math.round(pw),
                  h: Math.round(ph),
                  new_h: keep ? Math.round(keep[3] - keep[1]) : Math.round(ph),
                  trimmed: !!keep,
                  blank: !box,
                });
              var pr =
                i === 0
                  ? previews(page, keep).then(function (x) {
                      prev = x;
                    })
                  : Promise.resolve();
              page.cleanup();
              return pr;
            });
          })
          .then(function () {
            if (onProgress) onProgress(i + 1, n);
            return i % 4 === 3 ? tick() : null;
          });
      }
      for (var i = 0; i < n; i++)
        (function (i) {
          p = p.then(function () {
            return step(i);
          });
        })(i);
      return p
        .then(function () {
          return doc.lib.save();
        })
        .then(function (bytes) {
          doc.js.destroy();
          return {
            pages: n,
            trimmed_pages: changed,
            saved_pct: oldA ? Math.round(1000 * (1 - newA / oldA)) / 10 : 0,
            per_page: per,
            pdf: bytes,
            before: prev.before,
            after: prev.after,
          };
        });
    });
  }

  /* ---------- public: merge + sort (pickup / sku) ---------- */
  function sort(files, by, doTrim, onProgress) {
    if (!files.length) return Promise.reject(new LabelError('No file was received.'));
    var docs = [],
      recs = [];
    var chain = Promise.resolve();
    files.forEach(function (f, di) {
      chain = chain
        .then(function () {
          return open(f);
        })
        .then(function (d) {
          docs.push(d);
        });
    });
    return chain
      .then(function () {
        var total = docs.reduce(function (a, d) {
          return a + d.js.numPages;
        }, 0);
        if (total > MAX_PAGES) throw new LabelError('Too many pages (limit ' + MAX_PAGES + ').');
        var done = 0,
          p = Promise.resolve();
        docs.forEach(function (d, di) {
          for (var i = 0; i < d.js.numPages; i++)
            (function (i) {
              p = p.then(function () {
                return d.js
                  .getPage(i + 1)
                  .then(function (page) {
                    var v = page.getViewport({ scale: 1 });
                    return pageLines(page).then(function (lines) {
                      var info = parseLabel(lines),
                        first = info.items[0] || null;
                      var rec = {
                        d: di,
                        p: i,
                        courier: info.courier,
                        awb: info.awb,
                        sku: first ? first.sku : '',
                        size: first ? first.size : '',
                        color: first ? first.color : '',
                        qty: first
                          ? info.items.reduce(function (a, x) {
                              return a + x.qty;
                            }, 0)
                          : 0,
                        more: Math.max(0, info.items.length - 1),
                        keep: null,
                        n: recs.length,
                        w: v.width,
                        h: v.height,
                      };
                      recs.push(rec);
                      if (!doTrim) {
                        page.cleanup();
                        return;
                      }
                      return renderGray(page, SCALE).then(function (r) {
                        var box = contentBox(r);
                        r.c.width = r.c.height = 0;
                        rec.keep = keepRect(box, v.width, v.height, 'bottom');
                        page.cleanup();
                      });
                    });
                  })
                  .then(function () {
                    done++;
                    if (onProgress) onProgress(done, total);
                    return done % 4 === 0 ? tick() : null;
                  });
              });
            })(i);
        });
        return p;
      })
      .then(function () {
        recs.forEach(function (r) {
          r.base = baseSku(r.sku);
        });
        var tot = {};
        recs.forEach(function (r) {
          var k = r.sku.toLowerCase();
          tot[k] = (tot[k] || 0) + (r.qty || 1);
        });
        recs.forEach(function (r) {
          r.total = tot[r.sku.toLowerCase()];
        });
        var S = function (f) {
          recs.sort(f);
        };
        S(function (a, b) {
          return sizeRank(a.size) - sizeRank(b.size);
        });
        S(function (a, b) {
          return cmpNat(b.sku, a.sku);
        });
        S(function (a, b) {
          return b.total - a.total;
        });
        S(function (a, b) {
          return cmpNat(b.base, a.base);
        });
        S(function (a, b) {
          return !a.sku - !b.sku;
        });
        if (by === 'pickup')
          S(function (a, b) {
            var ua = a.courier ? 0 : 1,
              ub = b.courier ? 0 : 1;
            if (ua !== ub) return ua - ub;
            var x = (a.courier || '').toLowerCase(),
              y = (b.courier || '').toLowerCase();
            return x < y ? -1 : x > y ? 1 : 0;
          });
        var out;
        return PDFLib.PDFDocument.create()
          .then(function (o) {
            out = o;
            var q = Promise.resolve(),
              i = 0;
            recs.forEach(function (r) {
              q = q.then(function () {
                return out.copyPages(docs[r.d].lib, [r.p]).then(function (pg) {
                  var page = pg[0];
                  out.addPage(page);
                  if (r.keep) applyBox(page, r.keep);
                  return ++i % 25 === 0 ? tick() : null;
                });
              });
            });
            return q;
          })
          .then(function () {
            var groups = [],
              rows = [],
              prevB = null,
              g = 0;
            if (by === 'pickup')
              recs.forEach(function (r) {
                var nm = r.courier || UNKNOWN;
                if (groups.length && groups[groups.length - 1].name.toLowerCase() === nm.toLowerCase())
                  groups[groups.length - 1].count++;
                else groups.push({ name: nm, count: 1 });
              });
            recs.forEach(function (r) {
              if (r.base !== prevB) {
                g++;
                prevB = r.base;
              }
              rows.push({
                courier: r.courier || '',
                sku: r.sku,
                size: r.size,
                color: r.color,
                qty: r.qty,
                more: r.more,
                g: g,
                total: r.total,
              });
            });
            var oldA = 0,
              newA = 0;
            recs.forEach(function (r) {
              var A = r.w * r.h;
              oldA += A;
              newA += r.keep ? (r.keep[2] - r.keep[0]) * (r.keep[3] - r.keep[1]) : A;
            });
            var parts = [],
              q = Promise.resolve(),
              pos = 0;
            if (by === 'pickup')
              groups.forEach(function (gr) {
                q = q.then(function () {
                  var idx = [];
                  for (var k = 0; k < gr.count; k++) idx.push(pos + k);
                  pos += gr.count;
                  return PDFLib.PDFDocument.create()
                    .then(function (part) {
                      return part.copyPages(out, idx).then(function (ps) {
                        ps.forEach(function (x) {
                          part.addPage(x);
                        });
                        return part.save();
                      });
                    })
                    .then(function (b) {
                      parts.push(b);
                    });
                });
              });
            return q
              .then(function () {
                return out.save();
              })
              .then(function (bytes) {
                docs.forEach(function (d) {
                  d.js.destroy();
                });
                return {
                  pages: recs.length,
                  groups: groups,
                  unreadable: recs.filter(function (r) {
                    return !r.sku;
                  }).length,
                  no_courier: recs.filter(function (r) {
                    return !r.courier;
                  }).length,
                  awbs: recs.reduce(function (m, r) {
                    if (r.courier && r.awb) {
                      var k = r.courier.toLowerCase();
                      (m[k] = m[k] || []).push(r.awb);
                    }
                    return m;
                  }, {}),
                  rows: rows,
                  trimmed_pages: recs.filter(function (r) {
                    return r.keep;
                  }).length,
                  saved_pct: oldA ? Math.round(1000 * (1 - newA / oldA)) / 10 : 0,
                  pdf: bytes,
                  parts: parts,
                };
              });
          });
      });
  }
  window.LabelEngine = {
    trim: trim,
    sort: sort,
    LabelError: LabelError,
    _parse: parseLabel,
    _lines: pageLines,
    _open: open,
  };
})();
