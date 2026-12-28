/* SellerOne · sales file reader. Runs ONLY in the visitor's browser (inside a Web Worker): the file itself never leaves their device.
   Steps: check the file is really what it claims to be -> read it with strict size limits -> turn it into a small summary of numbers.
   Only that summary is ever sent to the assistant. Plain JavaScript, no libraries, nothing is ever evaluated or executed. */
(function (root) {
  'use strict';
  var LIM = {
    bytes: 5 * 1024 * 1024, // largest file we accept
    inflate: 40 * 1024 * 1024, // largest total size an .xlsx may unpack to (guards against zip bombs)
    rows: 100000,
    cols: 80,
    cell: 300,
    zipEntries: 300,
    sheets: 4,
    keys: 20000, // most different products / places we keep track of
  };

  function fail(msg) {
    var e = new Error(msg);
    e.friendly = msg;
    throw e;
  }

  /* ---------- cleaning ---------- */
  var BAD = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g;
  function clean(s, n) {
    return String(s == null ? '' : s)
      .replace(BAD, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, n || LIM.cell);
  }
  /* a name that is safe to show or to pass on: letters, digits and plain punctuation only */
  function label(s, n) {
    return clean(s, n || 60)
      .replace(/[<>{}\[\]`$\\|^~]/g, '')
      .replace(/^[=+\-@]+/, '')
      .trim();
  }

  /* ---------- reading bytes ---------- */
  function startsWith(b, sig) {
    for (var i = 0; i < sig.length; i++) if (b[i] !== sig[i]) return false;
    return true;
  }
  var SIGS = [
    [[0x25, 0x50, 0x44, 0x46], 'a PDF'],
    [[0x4d, 0x5a], 'a program'],
    [[0x7f, 0x45, 0x4c, 0x46], 'a program'],
    [[0x23, 0x21], 'a script'],
    [[0x89, 0x50, 0x4e, 0x47], 'an image'],
    [[0xff, 0xd8, 0xff], 'an image'],
    [[0x47, 0x49, 0x46, 0x38], 'an image'],
    [[0x1f, 0x8b], 'a compressed file'],
    [[0x52, 0x61, 0x72, 0x21], 'a compressed file'],
    [[0x37, 0x7a, 0xbc, 0xaf], 'a compressed file'],
  ];
  function ext(name) {
    var m = /\.([A-Za-z0-9]{1,6})$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }

  function decodeText(bytes) {
    var head = bytes.subarray(0, 8192);
    for (var i = 0; i < head.length; i++) if (head[i] === 0) fail('This file is not a plain CSV or JSON file.');
    var t;
    try {
      t = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      t = new TextDecoder('windows-1252').decode(bytes); // many Excel CSV exports
    }
    if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
    var ctrl = t.match(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g);
    if (ctrl && ctrl.length > Math.max(5, t.length / 200)) fail('This file looks damaged or is not a text file.');
    return t;
  }

  /* ---------- CSV ---------- */
  function sniffDelimiter(t) {
    var sample = t.slice(0, 4000).split('\n').slice(0, 5).join('\n'),
      best = ',',
      bc = -1;
    [',', ';', '\t', '|'].forEach(function (d) {
      var c = sample.split(d).length;
      if (c > bc) {
        bc = c;
        best = d;
      }
    });
    return best;
  }
  function parseCsv(t) {
    var d = sniffDelimiter(t),
      rows = [],
      row = [],
      cell = '',
      q = false,
      i = 0,
      n = t.length;
    function endCell() {
      if (row.length < LIM.cols) row.push(clean(cell));
      cell = '';
    }
    function endRow() {
      endCell();
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    }
    for (; i < n; i++) {
      var c = t[i];
      if (q) {
        if (c === '"') {
          if (t[i + 1] === '"') {
            cell += '"';
            i++;
          } else q = false;
        } else if (cell.length < 5000) cell += c;
      } else if (c === '"' && cell === '') q = true;
      else if (c === d) endCell();
      else if (c === '\n') {
        endRow();
        if (rows.length > LIM.rows) break;
      } else if (c !== '\r' && cell.length < 5000) cell += c;
    }
    if (cell !== '' || row.length) endRow();
    return rows;
  }

  /* ---------- JSON ---------- */
  var SKIP_KEYS = { __proto__: 1, constructor: 1, prototype: 1 };
  function isObj(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }
  function findRecords(v, depth) {
    if (depth > 4) return null;
    if (Array.isArray(v)) {
      if (!v.length) return null;
      if (v.some(isObj)) return v.filter(isObj);
      if (Array.isArray(v[0])) return v; // rows of arrays
      return null;
    }
    if (isObj(v)) {
      var keys = Object.keys(v).slice(0, 200),
        k;
      for (k = 0; k < keys.length; k++) {
        if (SKIP_KEYS[keys[k]]) continue;
        var r = Array.isArray(v[keys[k]]) ? findRecords(v[keys[k]], depth + 1) : null;
        if (r) return r;
      }
      for (k = 0; k < keys.length; k++) {
        if (SKIP_KEYS[keys[k]]) continue;
        if (isObj(v[keys[k]])) {
          var r2 = findRecords(v[keys[k]], depth + 1);
          if (r2) return r2;
        }
      }
      var vals = keys
        .filter(function (x) {
          return !SKIP_KEYS[x];
        })
        .map(function (x) {
          return v[x];
        });
      if (vals.length > 1 && vals.every(isObj)) return vals; // { id1: {...}, id2: {...} }
    }
    return null;
  }
  function flat(o, prefix, out, depth) {
    Object.keys(o).forEach(function (k) {
      if (SKIP_KEYS[k]) return;
      var v = o[k],
        key = prefix ? prefix + '.' + k : k;
      if (v === null || v === undefined) out[key] = '';
      else if (typeof v === 'string') out[key] = clean(v);
      else if (typeof v === 'number' || typeof v === 'boolean') out[key] = v;
      else if (isObj(v) && depth < 1) flat(v, key, out, depth + 1);
    });
  }
  function parseJson(t) {
    var v;
    try {
      v = JSON.parse(t);
    } catch (e) {
      fail('This JSON file is not valid. Please export it again.');
    }
    var recs = findRecords(v, 0);
    if (!recs) fail('We could not find a list of orders in this JSON file.');
    recs = recs.slice(0, LIM.rows);
    if (Array.isArray(recs[0])) {
      return recs.slice(0, LIM.rows).map(function (r) {
        return r.slice(0, LIM.cols).map(function (c) {
          return typeof c === 'number' ? c : clean(c);
        });
      });
    }
    var keys = Object.create(null),
      list = [],
      i;
    var flats = recs.map(function (r, idx) {
      var o = Object.create(null);
      flat(r, '', o, 0);
      if (idx < 300)
        Object.keys(o).forEach(function (k) {
          if (list.length < LIM.cols && !keys[k]) {
            keys[k] = 1;
            list.push(k);
          }
        });
      return o;
    });
    var rows = [
      list.map(function (k) {
        return clean(k, 60);
      }),
    ];
    for (i = 0; i < flats.length; i++)
      rows.push(
        list.map(function (k) {
          var x = flats[i][k];
          return x === undefined ? '' : x;
        })
      );
    return rows;
  }

  /* ---------- Excel (.xlsx) ---------- */
  function u16(b, o) {
    return b[o] | (b[o + 1] << 8);
  }
  function u32(b, o) {
    return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  }
  function latin(b, s, e) {
    var r = '';
    for (var i = s; i < e; i++) r += String.fromCharCode(b[i]);
    return r;
  }
  function readZip(bytes, lim) {
    lim = lim || LIM;
    var i = bytes.length - 22,
      min = Math.max(0, bytes.length - 22 - 65535);
    while (i >= min && !(bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 5 && bytes[i + 3] === 6)) i--;
    if (i < min) fail('This Excel file is damaged. Please save it again as .xlsx.');
    var n = u16(bytes, i + 10),
      cdSize = u32(bytes, i + 12),
      cdOff = u32(bytes, i + 16);
    if (n === 0xffff || cdOff === 0xffffffff) fail('This Excel file is too large or in an unsupported format.');
    if (n > LIM.zipEntries) fail('This Excel file has too many parts to be a normal spreadsheet.');
    if (cdOff + cdSize > bytes.length) fail('This Excel file is damaged. Please save it again as .xlsx.');
    var entries = Object.create(null),
      p = cdOff,
      total = 0;
    for (var k = 0; k < n; k++) {
      if (p + 46 > bytes.length || u32(bytes, p) !== 0x02014b50) fail('This Excel file is damaged.');
      var flags = u16(bytes, p + 8),
        method = u16(bytes, p + 10),
        csize = u32(bytes, p + 20),
        usize = u32(bytes, p + 24),
        nl = u16(bytes, p + 28),
        el = u16(bytes, p + 30),
        cl = u16(bytes, p + 32),
        lho = u32(bytes, p + 42),
        name = latin(bytes, p + 46, p + 46 + nl);
      if (flags & 1) fail('This Excel file is password protected. Please remove the password and try again.');
      if (/\.\.|^\/|\\/.test(name)) fail('This file does not look like a normal spreadsheet.');
      if (/vbaProject|\.bin$|externalLink|embeddings\/|activeX|oleObject/i.test(name))
        fail('This file contains macros or embedded objects, so we cannot open it. Please save a plain .xlsx or CSV.');
      total += usize;
      if (total > lim.inflate) fail('This spreadsheet is too large when opened. Please export a smaller date range.');
      entries[name] = { method: method, csize: csize, usize: usize, lho: lho };
      p += 46 + nl + el + cl;
    }
    return entries;
  }
  function entryBytes(bytes, e) {
    var h = e.lho;
    if (h + 30 > bytes.length || u32(bytes, h) !== 0x04034b50) fail('This Excel file is damaged.');
    var start = h + 30 + u16(bytes, h + 26) + u16(bytes, h + 28);
    if (start + e.csize > bytes.length) fail('This Excel file is damaged.');
    return bytes.subarray(start, start + e.csize);
  }
  async function inflate(data, cap) {
    var ds = new DecompressionStream('deflate-raw'),
      w = ds.writable.getWriter();
    w.write(data).catch(function () {});
    w.close().catch(function () {});
    var rd = ds.readable.getReader(),
      chunks = [],
      total = 0;
    try {
      for (;;) {
        var r = await rd.read();
        if (r.done) break;
        total += r.value.length;
        if (total > cap) {
          rd.cancel().catch(function () {});
          fail('This spreadsheet is too large when opened. Please export a smaller date range.');
        }
        chunks.push(r.value);
      }
    } catch (e) {
      if (e && e.friendly) throw e;
      fail('This Excel file could not be read. Please save it again as .xlsx.');
    }
    var out = new Uint8Array(total),
      o = 0;
    chunks.forEach(function (c) {
      out.set(c, o);
      o += c.length;
    });
    return out;
  }
  async function readPart(bytes, entries, name, budget) {
    var e = entries[name];
    if (!e) return null;
    if (e.usize > budget.left) fail('This spreadsheet is too large when opened. Please export a smaller date range.');
    var raw = entryBytes(bytes, e),
      out;
    if (e.method === 0) out = raw;
    else if (e.method === 8) out = await inflate(raw, Math.min(e.usize + 1024, budget.left));
    else fail('This Excel file uses a format we cannot read.');
    budget.left -= out.length;
    var t = new TextDecoder('utf-8').decode(out);
    if (/<!DOCTYPE|<!ENTITY/i.test(t.slice(0, 4000)) || /<!ENTITY/i.test(t))
      fail('This file does not look like a normal spreadsheet.');
    return t;
  }
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function unxml(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, function (m, g) {
      if (g[0] === '#') {
        var c = g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
        return c > 0 && c < 0x10ffff ? String.fromCodePoint(c) : ' ';
      }
      return ENT[g.toLowerCase()] || m;
    });
  }
  function colIndex(ref) {
    var m = /^([A-Z]{1,3})/.exec(ref || ''),
      n = 0;
    if (!m) return -1;
    for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64);
    return n - 1;
  }
  function textOf(xml) {
    var out = '',
      re = /<t\b[^>]*>([\s\S]*?)<\/t>/g,
      m;
    xml = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
    while ((m = re.exec(xml))) out += m[1];
    return unxml(out);
  }
  function parseSheet(xml, shared, lim) {
    lim = lim || LIM;
    var rows = [],
      rre = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g,
      rm;
    while ((rm = rre.exec(xml))) {
      var body = rm[1] || '',
        row = [],
        cre = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
        cm,
        pos = 0;
      while ((cm = cre.exec(body))) {
        var at = cm[1],
          inner = cm[2] || '',
          ref = /\br="([A-Z]+)\d+"/.exec(at),
          t = /\bt="(\w+)"/.exec(at),
          idx = ref ? colIndex(ref[1]) : pos;
        if (idx < 0 || idx >= LIM.cols) continue;
        var v = /<v>([\s\S]*?)<\/v>/.exec(inner),
          val = '';
        t = t ? t[1] : 'n';
        if (t === 's') val = v ? shared[parseInt(v[1], 10)] || '' : '';
        else if (t === 'inlineStr') val = textOf(inner);
        else if (t === 'str') val = v ? unxml(v[1]) : '';
        else if (t === 'b') val = v && v[1] === '1' ? 'yes' : 'no';
        else if (t === 'e') val = '';
        else if (v) {
          var num = Number(v[1]);
          val = isFinite(num) ? num : '';
        }
        while (row.length < idx) row.push('');
        row[idx] = typeof val === 'number' ? val : clean(val);
        pos = idx + 1;
      }
      if (
        row.some(function (x) {
          return x !== '';
        })
      )
        rows.push(row);
      if (rows.length > lim.rows) break;
    }
    return rows;
  }
  async function parseXlsx(bytes, lim) {
    lim = lim || LIM;
    var entries = readZip(bytes, lim);
    if (!entries['[Content_Types].xml'] || !entries['xl/workbook.xml'])
      fail('This does not look like an Excel (.xlsx) file.');
    var budget = { left: lim.inflate };
    var wb = await readPart(bytes, entries, 'xl/workbook.xml', budget),
      rels = (await readPart(bytes, entries, 'xl/_rels/workbook.xml.rels', budget)) || '',
      ss = await readPart(bytes, entries, 'xl/sharedStrings.xml', budget),
      shared = [];
    if (ss) {
      var sre = /<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g,
        sm;
      while ((sm = sre.exec(ss)) && shared.length < 600000) shared.push(textOf(sm[1] || ''));
    }
    var map = Object.create(null),
      rm,
      rre = /<Relationship\b[^>]*>/g;
    while ((rm = rre.exec(rels))) {
      var id = /\bId="([^"]+)"/.exec(rm[0]),
        tg = /\bTarget="([^"]+)"/.exec(rm[0]);
      if (id && tg) map[id[1]] = tg[1].replace(/^\//, '').replace(/^(?!xl\/)/, 'xl/');
    }
    var sheets = [],
      she = /<sheet\b[^>]*>/g,
      sm2;
    while ((sm2 = she.exec(wb)) && sheets.length < LIM.sheets) {
      var rid = /\br:id="([^"]+)"/.exec(sm2[0]);
      if (!/state="(hidden|veryHidden)"/.test(sm2[0]) && rid && map[rid[1]]) sheets.push(map[rid[1]]);
    }
    if (!sheets.length) fail('We could not find a sheet with data in this Excel file.');
    var best = [];
    for (var i = 0; i < sheets.length; i++) {
      var xml = await readPart(bytes, entries, sheets[i], budget);
      if (!xml) continue;
      var rows = parseSheet(xml, shared, lim);
      if (rows.length > best.length) best = rows;
    }
    return best;
  }

  /* ---------- table: find the header row ---------- */
  function isNumeric(v) {
    return typeof v === 'number' || (v !== '' && isFinite(toNum(v)));
  }
  function toTable(rows) {
    if (!rows || rows.length < 2) fail('We could not find any rows of data in this file.');
    var h = -1,
      i;
    for (i = 0; i < Math.min(12, rows.length - 1); i++) {
      var cells = rows[i].filter(function (c) {
          return c !== '';
        }),
        text = cells.filter(function (c) {
          return typeof c === 'string' && !isNumeric(c);
        });
      if (cells.length >= 2 && text.length >= cells.length * 0.6) {
        h = i;
        break;
      }
    }
    if (h < 0) h = 0;
    var width = 0;
    rows.slice(h, h + 200).forEach(function (r) {
      width = Math.max(width, r.length);
    });
    width = Math.min(width, LIM.cols);
    var seen = Object.create(null),
      headers = [];
    for (i = 0; i < width; i++) {
      var n = label(rows[h][i], 60) || 'Column ' + (i + 1);
      if (seen[n]) n += ' ' + (i + 1);
      seen[n] = 1;
      headers.push(n);
    }
    var body = rows.slice(h + 1, h + 1 + LIM.rows);
    if (!body.length) fail('We could not find any rows of data in this file.');
    return { headers: headers, rows: body };
  }

  /* ---------- numbers and dates ---------- */
  function toNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v == null ? '' : v)
      .replace(/[₹,\s]|rs\.?|inr/gi, '')
      .replace(/%$/, '');
    var neg = /^\(.*\)$/.test(s);
    if (neg) s = s.slice(1, -1);
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    var x = parseFloat(s);
    return neg ? -x : x;
  }
  var MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function toDate(v) {
    var ms = null,
      m;
    if (typeof v === 'number') {
      if (v > 25000 && v < 80000) ms = Math.round((v - 25569) * 86400000);
    } else {
      var s = String(v || '').trim();
      if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
      else if ((m = /^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})/.exec(s))) {
        var d = +m[1],
          mo = +m[2],
          y = +m[3];
        if (y < 100) y += 2000;
        if (mo > 12 && d <= 12) {
          var t = d;
          d = mo;
          mo = t;
        }
        ms = Date.UTC(y, mo - 1, d);
      } else if (
        (m = /^(\d{1,2})[\-\/ ]([A-Za-z]{3})[a-z]*[\-\/ ,]+(\d{2,4})/.exec(s)) &&
        MON[m[2].toLowerCase()] != null
      ) {
        var yy = +m[3];
        if (yy < 100) yy += 2000;
        ms = Date.UTC(yy, MON[m[2].toLowerCase()], +m[1]);
      } else if (/^\d{4,5}(\.\d+)?$/.test(s)) return toDate(parseFloat(s));
    }
    if (ms === null || !isFinite(ms)) return null;
    var yr = new Date(ms).getUTCFullYear();
    return yr >= 2015 && yr <= 2036 ? ms : null;
  }
  function iso(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  /* ---------- which column is which ---------- */
  var PRIVATE =
    /\b(customer|buyer|recipient|consignee|receiver|cust)\b.*\b(name|phone|mobile|email|address|contact)\b|\b(phone|mobile|contact no|contact number|e ?mail|address|gstin|pan|aadhaar|aadhar|account no|account number|ifsc|upi|beneficiary)\b/;
  var ROLES = [
    [
      'date',
      [
        /^(order|sub order|placed|created|purchase)\b.*date|^order (time|placed)/,
        /^date$|^(order )?date\b|dispatch date|shipped date|settlement date|payment date|delivered? date/,
      ],
    ],
    ['status', [/(order|delivery|shipment|return|sub order|item) status|^status$|^event type$|^order state$/]],
    [
      'product',
      [
        /^(product|item|listing|catalog|catalogue|style)( name| title)?$|^(product|item) (name|title)$|^title$|^sku( name)?$|^sku id$|^product id$/,
      ],
    ],
    [
      'amount',
      [
        /^(selling price|sale price|sale amount|order value|order amount|invoice amount|total sale|sales|revenue|net sales)$/,
        /(settlement|payout|net) amount|final (price|amount)|^amount$|^price$|^total$|^mrp$/,
      ],
    ],
    ['qty', [/^(qty|quantity|units|pcs|pieces|no of items)$|quantity/]],
    [
      'courier',
      [
        /courier|carrier|logistic|shipping partner|delivery partner|shipment (partner|provider)|transporter|shipping provider/,
      ],
    ],
    ['pincode', [/pin ?code|postal|zip|^pin$/]],
    ['state', [/^(state|ship(ping)? state|delivery state|dest(ination)? state|customer state)$/]],
    ['city', [/^(city|district|ship(ping)? city|delivery city)$/]],
    ['category', [/category|segment|department|vertical|^brand$/]],
    ['cost', [/cost price|purchase price|cogs|product cost|buying price|supplier price|^cost$/]],
  ];
  var FEE = /commission|fee|shipping charge|deduction|\btcs\b|\btds\b|penalt|claim|ad cost|ads cost/;
  function keyOf(h) {
    return String(h)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }
  function assign(headers) {
    var role = {},
      priv = [],
      used = {},
      fees = [];
    headers.forEach(function (h, i) {
      if (PRIVATE.test(keyOf(h))) {
        priv.push(i);
        used[i] = 1;
      }
    });
    ROLES.forEach(function (r) {
      for (var p = 0; p < r[1].length && role[r[0]] === undefined; p++)
        for (var i = 0; i < headers.length; i++)
          if (!used[i] && r[1][p].test(keyOf(headers[i]))) {
            role[r[0]] = i;
            used[i] = 1;
            break;
          }
    });
    headers.forEach(function (h, i) {
      if (!used[i] && FEE.test(keyOf(h)) && fees.length < 5) fees.push(i);
    });
    return { role: role, priv: priv, fees: fees };
  }

  function statusKind(v) {
    var s = String(v || '').toLowerCase();
    if (!s) return 'other';
    if (/return|rto|rts|undeliver|not deliver|refund|rejected|lost|damag|exchange/.test(s)) return 'returned';
    if (/cancel/.test(s)) return 'cancelled';
    if (/deliver|complete|settled|paid|success/.test(s)) return 'delivered';
    return 'other';
  }

  /* ---------- the summary ---------- */
  function r2(x) {
    return Math.round(x * 100) / 100;
  }
  function bump(map, key, init) {
    var o = map.get(key);
    if (!o) {
      if (map.size >= LIM.keys) return null;
      o = init();
      map.set(key, o);
    }
    return o;
  }
  function summarize(table, kind) {
    var H = table.headers,
      R = table.rows,
      a = assign(H),
      role = a.role,
      i,
      notes = [];
    var has = function (k) {
      return role[k] !== undefined;
    };
    function cell(r, k) {
      return r[role[k]];
    }
    var base = { file: { kind: kind }, rows: R.length };
    if (a.priv.length)
      notes.push(a.priv.length + ' personal column(s) such as names, phones or addresses were skipped and not read.');
    var detected = {};
    Object.keys(role).forEach(function (k) {
      detected[k] = label(H[role[k]], 40);
    });
    base.detected = detected;

    var core = ['date', 'product', 'amount', 'status'].filter(has).length;
    var tot = {
      orders: 0,
      units: 0,
      revenue: 0,
      netRevenue: 0,
      returned: 0,
      cancelled: 0,
      delivered: 0,
      other: 0,
      fees: 0,
      cost: 0,
    };
    var prod = new Map(),
      st = new Map(),
      cour = new Map(),
      pin = new Map(),
      cat = new Map(),
      per = new Map();
    var wk = [0, 0, 0, 0, 0, 0, 0],
      minD = Infinity,
      maxD = -Infinity,
      marginBase = 0,
      marginCost = 0;
    var dates = [];
    var mk = function () {
      return { orders: 0, units: 0, revenue: 0, returned: 0, cancelled: 0, cost: 0 };
    };
    for (i = 0; i < R.length; i++) {
      var r = R[i],
        kindS = has('status') ? statusKind(cell(r, 'status')) : 'delivered',
        amt = has('amount') ? toNum(cell(r, 'amount')) : NaN,
        qty = has('qty') ? toNum(cell(r, 'qty')) : 1,
        cst = has('cost') ? toNum(cell(r, 'cost')) : NaN;
      if (!isFinite(qty) || qty < 1 || qty > 10000) qty = 1;
      var dMs = has('date') ? toDate(cell(r, 'date')) : null;
      tot.orders++;
      tot.units += qty;
      tot[kindS]++;
      if (isFinite(amt)) {
        tot.revenue += amt;
        if (kindS !== 'returned' && kindS !== 'cancelled') tot.netRevenue += amt;
      }
      a.fees.forEach(function (c) {
        var f = toNum(r[c]);
        if (isFinite(f)) tot.fees += Math.abs(f);
      });
      if (isFinite(cst) && isFinite(amt) && kindS !== 'returned' && kindS !== 'cancelled') {
        marginBase += amt;
        marginCost += cst * qty;
        tot.cost += cst * qty;
      }
      var add = function (map, k, keyName) {
        var nm = label(k, 60);
        if (!nm) return;
        var o = bump(map, nm.toLowerCase(), function () {
          var x = mk();
          x.name = nm;
          return x;
        });
        if (!o) return;
        o.orders++;
        o.units += qty;
        if (isFinite(amt)) o.revenue += amt;
        if (kindS === 'returned') o.returned++;
        if (kindS === 'cancelled') o.cancelled++;
        if (isFinite(cst) && isFinite(amt)) o.cost += cst * qty;
        if (isFinite(cst) && isFinite(amt)) o.costRev = (o.costRev || 0) + amt;
      };
      if (has('product')) add(prod, cell(r, 'product'));
      if (has('state')) add(st, cell(r, 'state'));
      if (has('courier')) add(cour, cell(r, 'courier'));
      if (has('category')) add(cat, cell(r, 'category'));
      if (has('pincode')) {
        var pc = String(cell(r, 'pincode')).replace(/\.0+$/, '').replace(/\D/g, '');
        if (/^\d{6}$/.test(pc)) add(pin, pc);
      }
      if (dMs !== null) {
        if (dMs < minD) minD = dMs;
        if (dMs > maxD) maxD = dMs;
        dates.push([dMs, isFinite(amt) ? amt : 0]);
        wk[new Date(dMs).getUTCDay()]++;
      }
    }

    var live = tot.orders - tot.cancelled;
    var totals = {
      orders: tot.orders,
      units: tot.units,
      delivered: tot.delivered,
      returned: tot.returned,
      cancelled: tot.cancelled,
      other: tot.other,
    };
    if (has('amount')) {
      totals.revenue = r2(tot.revenue);
      totals.netRevenue = r2(tot.netRevenue);
      totals.avgOrderValue = r2(tot.revenue / Math.max(1, tot.orders));
    } else notes.push('No price or amount column was found, so sales values could not be worked out.');
    if (has('status')) {
      totals.returnRate = r2((tot.returned / Math.max(1, live)) * 100);
      totals.cancelRate = r2((tot.cancelled / Math.max(1, tot.orders)) * 100);
    } else notes.push('No order status column was found, so returns could not be measured.');
    if (a.fees.length) totals.fees = r2(tot.fees);
    if (marginBase > 0) {
      totals.cost = r2(tot.cost);
      totals.marginPct = r2(((marginBase - marginCost) / marginBase) * 100);
    }
    base.totals = totals;

    var rowOf = function (o) {
      var x = { name: o.name, orders: o.orders, units: o.units };
      if (has('amount')) x.revenue = r2(o.revenue);
      if (has('status')) {
        x.returned = o.returned;
        x.returnRate = r2((o.returned / Math.max(1, o.orders - o.cancelled)) * 100);
      }
      if (o.costRev > 0) x.margin = r2(((o.costRev - o.cost) / o.costRev) * 100);
      return x;
    };
    var by = function (map, key, n) {
      return Array.from(map.values())
        .sort(function (p, q) {
          return q[key] - p[key];
        })
        .slice(0, n)
        .map(rowOf);
    };
    var minOrders = function (x) {
      return x.orders >= Math.max(5, Math.round(R.length * 0.005));
    };
    if (prod.size) {
      var rkey = has('amount') ? 'revenue' : 'orders';
      base.topProducts = by(prod, rkey, 10);
      var all = Array.from(prod.values()).sort(function (p, q) {
        return q[rkey] - p[rkey];
      });
      var totalK = all.reduce(function (s, o) {
        return s + o[rkey];
      }, 0);
      if (totalK > 0)
        base.concentration = {
          topProductShare: r2((all[0][rkey] / totalK) * 100),
          top3Share: r2(
            (all.slice(0, 3).reduce(function (s, o) {
              return s + o[rkey];
            }, 0) /
              totalK) *
              100
          ),
        };
      base.distinctProducts = prod.size;
      if (has('status'))
        base.worstReturnProducts = Array.from(prod.values())
          .filter(minOrders)
          .sort(function (p, q) {
            return q.returned / q.orders - p.returned / p.orders;
          })
          .filter(function (o) {
            return o.returned > 0;
          })
          .slice(0, 5)
          .map(rowOf);
      var lowM = Array.from(prod.values())
        .filter(function (o) {
          return minOrders(o) && o.costRev > 0;
        })
        .sort(function (p, q) {
          return (p.costRev - p.cost) / p.costRev - (q.costRev - q.cost) / q.costRev;
        })
        .slice(0, 5)
        .map(rowOf);
      if (lowM.length) base.lowMarginProducts = lowM;
    }
    if (st.size) base.states = by(st, 'orders', 8);
    if (cour.size) base.couriers = by(cour, 'orders', 8);
    if (cat.size) base.categories = by(cat, 'orders', 6);
    if (pin.size && has('status'))
      base.pincodes = Array.from(pin.values())
        .filter(function (o) {
          return o.orders >= 5 && o.returned > 0;
        })
        .sort(function (p, q) {
          return q.returned / q.orders - p.returned / p.orders;
        })
        .slice(0, 6)
        .map(rowOf);

    if (dates.length > 5) {
      var span = Math.round((maxD - minD) / 86400000) + 1,
        monthly = span > 45,
        buckets = new Map();
      dates.forEach(function (d) {
        var dt = new Date(d[0]),
          k;
        if (monthly) k = dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0');
        else {
          var mon = new Date(d[0] - ((dt.getUTCDay() + 6) % 7) * 86400000);
          k = iso(mon.getTime());
        }
        var b = buckets.get(k) || { orders: 0, revenue: 0 };
        b.orders++;
        b.revenue += d[1];
        buckets.set(k, b);
      });
      base.period = { from: iso(minD), to: iso(maxD), days: span };
      base.trend = {
        unit: monthly ? 'month' : 'week',
        points: Array.from(buckets.keys())
          .sort()
          .slice(-12)
          .map(function (k) {
            return {
              period: k,
              orders: buckets.get(k).orders,
              revenue: has('amount') ? r2(buckets.get(k).revenue) : undefined,
            };
          }),
      };
      var names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      base.weekdays = names.map(function (n, k) {
        return { name: n, orders: wk[k] };
      });
    } else if (has('date')) notes.push('The date column could not be read, so trends over time are not available.');

    if (core < 2) {
      base.columns = genericColumns(H, R, a.priv);
      notes.push('Only a few standard columns were recognised, so a general profile of the columns is included.');
    }
    base.notes = notes;
    return base;
  }
  function genericColumns(H, R, priv) {
    var out = [];
    for (var c = 0; c < H.length && out.length < 12; c++) {
      if (priv.indexOf(c) > -1) continue;
      var vals = [],
        nums = [],
        i;
      for (i = 0; i < R.length; i++) {
        var v = R[i][c];
        if (v === '' || v === undefined) continue;
        vals.push(v);
        var n = toNum(v);
        if (isFinite(n)) nums.push(n);
      }
      if (!vals.length) continue;
      var col = { name: label(H[c], 40), filled: r2((vals.length / R.length) * 100) };
      if (nums.length >= vals.length * 0.8) {
        col.type = 'number';
        var s = 0,
          mn = Infinity,
          mx = -Infinity;
        nums.forEach(function (x) {
          s += x;
          if (x < mn) mn = x;
          if (x > mx) mx = x;
        });
        col.min = r2(mn);
        col.max = r2(mx);
        col.avg = r2(s / nums.length);
        col.sum = r2(s);
      } else {
        col.type = 'text';
        var cnt = new Map();
        vals.forEach(function (x) {
          var k = label(x, 40);
          if (k && (cnt.size < 5000 || cnt.has(k))) cnt.set(k, (cnt.get(k) || 0) + 1);
        });
        col.top = Array.from(cnt.entries())
          .sort(function (p, q) {
            return q[1] - p[1];
          })
          .slice(0, 5)
          .map(function (e) {
            return { name: e[0], count: e[1] };
          });
      }
      out.push(col);
    }
    return out;
  }

  /* ---------- the one entry point ---------- */
  async function analyze(buffer, fileName) {
    var bytes = new Uint8Array(buffer);
    if (!bytes.length) fail('This file is empty.');
    if (bytes.length > LIM.bytes) fail('This file is larger than 5 MB. Please export a smaller date range.');
    var e = ext(fileName);
    if (['csv', 'json', 'xlsx'].indexOf(e) < 0) {
      if (e === 'xls') fail('Old .xls files are not supported. In Excel choose Save As and pick .xlsx or CSV.');
      fail('Please choose a CSV, Excel (.xlsx) or JSON file.');
    }
    for (var s = 0; s < SIGS.length; s++)
      if (startsWith(bytes, SIGS[s][0])) fail('This file is ' + SIGS[s][1] + ', not a spreadsheet or data file.');
    var isZip = startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]),
      isOle = startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0]);
    if (isOle)
      fail('This file is an older or password protected Excel file. Please save it as .xlsx or CSV and try again.');
    var rows;
    if (e === 'xlsx') {
      if (!isZip) fail('This file is not a real Excel (.xlsx) file.');
      rows = await parseXlsx(bytes);
    } else {
      if (isZip) fail('This file is not a plain ' + e.toUpperCase() + ' file.');
      var text = decodeText(bytes);
      if (/^\s*</.test(text)) fail('This file looks like a web page, not a ' + e.toUpperCase() + ' file.');
      rows = e === 'json' ? parseJson(text) : parseCsv(text);
    }
    var summary = summarize(toTable(rows), e);
    return summary;
  }

  /* ---------- plain rows, for tools that do their own sums (the GST return helper) ----------
     Takes an .xlsx, or a .zip with .xlsx files inside, and returns [{ name, rows }]. Same safety checks as above. */
  async function openSheets(buffer, fileName, limits) {
    var lim = Object.assign({}, LIM, limits),
      bytes = new Uint8Array(buffer),
      e = ext(fileName),
      mb = Math.round(lim.bytes / 1048576);
    if (!bytes.length) fail('This file is empty.');
    if (bytes.length > lim.bytes) fail('This file is larger than ' + mb + ' MB.');
    if (e !== 'xlsx' && e !== 'zip') fail('Please choose the Excel (.xlsx) files, or the .zip they came in.');
    if (!startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) fail('This file is damaged or is not a real .' + e + ' file.');
    if (e === 'xlsx') return [{ name: clean(fileName, 120), rows: await parseXlsx(bytes, lim) }];
    var entries = readZip(bytes, lim),
      names = Object.keys(entries).filter(function (n) {
        return /\.xlsx$/i.test(n) && !/(^|\/)(__MACOSX|\._|~\$)/.test(n);
      }),
      out = [];
    if (!names.length) fail('We found no Excel (.xlsx) file inside this .zip.');
    if (names.length > 6) fail('This .zip has too many Excel files. Please add only the GST files.');
    for (var i = 0; i < names.length; i++) {
      var en = entries[names[i]],
        raw = entryBytes(bytes, en);
      if (en.method !== 0 && en.method !== 8) fail('This .zip uses a format we cannot read. Please unzip it first.');
      var inner = en.method === 0 ? raw : await inflate(raw, lim.bytes);
      out.push({ name: clean(names[i].split('/').pop(), 120), rows: await parseXlsx(inner, lim) });
    }
    return out;
  }

  var api = {
    analyze: analyze,
    openSheets: openSheets,
    LIMITS: LIM,
    _t: { parseCsv: parseCsv, toNum: toNum, toDate: toDate, statusKind: statusKind, label: label },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SellerInsights = api;
})(typeof self !== 'undefined' ? self : this);
