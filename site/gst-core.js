/* SellerOne · GST return helper. Runs ONLY in the visitor's browser (inside a Web Worker): the files never leave their device.
   Meesho's two monthly GST files (sales and returns) -> the numbers for GSTR-1 and GSTR-3B, a list of things to check, an Excel file. */
(function (root) {
  'use strict';
  var LIMITS = { bytes: 30 * 1024 * 1024, inflate: 300 * 1024 * 1024, rows: 300000 };
  var LARGE_INVOICE = 100000; // inter-state invoices above this go in Table 5, not Table 7 (from August 2024)
  var TCS_RATE = 0.5; // percent Meesho holds back (section 52, from 10 July 2024)
  var NEW_RATES_FROM = 2025 * 12 + 9; // October 2025: first full month with the rates that began on 22 September 2025

  function fail(msg) {
    var e = new Error(msg);
    e.friendly = msg;
    throw e;
  }
  function r2(x) {
    return Math.round((x + (x < 0 ? -1e-7 : 1e-7)) * 100) / 100 || 0;
  }
  function sum(list, key) {
    return list.reduce(function (a, x) {
      return a + x[key];
    }, 0);
  }

  /* ---------- states ---------- */
  var STATES = {
    '01': 'Jammu and Kashmir',
    '02': 'Himachal Pradesh',
    '03': 'Punjab',
    '04': 'Chandigarh',
    '05': 'Uttarakhand',
    '06': 'Haryana',
    '07': 'Delhi',
    '08': 'Rajasthan',
    '09': 'Uttar Pradesh',
    10: 'Bihar',
    11: 'Sikkim',
    12: 'Arunachal Pradesh',
    13: 'Nagaland',
    14: 'Manipur',
    15: 'Mizoram',
    16: 'Tripura',
    17: 'Meghalaya',
    18: 'Assam',
    19: 'West Bengal',
    20: 'Jharkhand',
    21: 'Odisha',
    22: 'Chhattisgarh',
    23: 'Madhya Pradesh',
    24: 'Gujarat',
    26: 'Dadra and Nagar Haveli and Daman and Diu',
    27: 'Maharashtra',
    29: 'Karnataka',
    30: 'Goa',
    31: 'Lakshadweep',
    32: 'Kerala',
    33: 'Tamil Nadu',
    34: 'Puducherry',
    35: 'Andaman and Nicobar Islands',
    36: 'Telangana',
    37: 'Andhra Pradesh',
    38: 'Ladakh',
    97: 'Other Territory',
  };
  var ALIAS = {
    orissa: '21',
    uttaranchal: '05',
    pondicherry: '34',
    newdelhi: '07',
    nctofdelhi: '07',
    chattisgarh: '22',
    telengana: '36',
    dadraandnagarhaveli: '26',
    damananddiu: '26',
    dadraandnagarhavelidamananddiu: '26',
  };
  function stateKey(s) {
    return String(s)
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/\b(islands?|the)\b/g, '')
      .replace(/[^a-z]/g, '');
  }
  var STATE_BY_KEY = Object.create(null);
  Object.keys(STATES).forEach(function (c) {
    STATE_BY_KEY[stateKey(STATES[c])] = c;
  });
  function stateCode(s) {
    var k = stateKey(s);
    return STATE_BY_KEY[k] || (Object.prototype.hasOwnProperty.call(ALIAS, k) ? ALIAS[k] : '');
  }

  /* ---------- GSTIN: the last character is a check digit ---------- */
  var ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function validGstin(g) {
    if (!/^\d{2}[A-Z0-9]{13}$/.test(g)) return false;
    var s = 0;
    for (var i = 0; i < 14; i++) {
      var v = ABC.indexOf(g[i]) * (i % 2 ? 2 : 1);
      s += Math.floor(v / 36) + (v % 36);
    }
    return ABC[(36 - (s % 36)) % 36] === g[14];
  }

  /* ---------- reading one file ---------- */
  var NEED = {
    gstin: 'gstin',
    order: 'sub_order_num',
    hsn: 'hsn_code',
    qty: 'quantity',
    rate: 'gst_rate',
    taxable: 'total_taxable_sale_value',
    tax: 'tax_amount',
    invoice: 'total_invoice_value',
    state: 'end_customer_state_new',
    month: 'month_number',
    year: 'financial_year',
  };
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v == null ? '' : v).replace(/[₹,\s%]/g, '');
    return /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN;
  }
  function ym(v) {
    var s = String(v == null ? '' : v),
      m = /^(\d{4})-(\d{1,2})-\d{1,2}/.exec(s);
    if (m) return { y: +m[1], m: +m[2] };
    m = /^\d{1,2}[-/](\d{1,2})[-/](\d{4})/.exec(s);
    return m ? { y: +m[2], m: +m[1] } : null;
  }
  function readTable(rows, name) {
    var h = -1,
      at = {};
    for (var i = 0; i < Math.min(rows.length, 15) && h < 0; i++) {
      var heads = rows[i].map(function (c) {
        return String(c)
          .toLowerCase()
          .trim()
          .replace(/[\s-]+/g, '_');
      });
      if (heads.indexOf(NEED.taxable) >= 0 && heads.indexOf(NEED.hsn) >= 0) {
        h = i;
        heads.forEach(function (x, k) {
          if (x && !(x in at)) at[x] = k;
        });
      }
    }
    if (h < 0)
      fail('“' + name + '” is not one of Meesho’s GST files. Please add tcs_sales.xlsx and tcs_sales_return.xlsx.');
    var missing = Object.keys(NEED).filter(function (k) {
      return !(NEED[k] in at);
    });
    if (missing.length)
      fail(
        '“' +
          name +
          '” is missing these columns: ' +
          missing
            .map(function (k) {
              return NEED[k];
            })
            .join(', ') +
          '. Please download it again from Meesho and add it without changing it.'
      );
    var kind = 'cancel_return_date' in at ? 'returns' : 'sales',
      bad = 0,
      out = [];
    for (var j = h + 1; j < rows.length; j++) {
      var r = rows[j],
        g = function (k) {
          var v = r[at[k]];
          return v === undefined ? '' : v;
        },
        o = {
          gstin: String(g(NEED.gstin)).toUpperCase().trim(),
          order: String(g(NEED.order)).trim(),
          hsn: String(g(NEED.hsn)).replace(/\D/g, ''),
          qty: num(g(NEED.qty)),
          rate: num(g(NEED.rate)),
          taxable: num(g(NEED.taxable)),
          tax: num(g(NEED.tax)),
          invoice: num(g(NEED.invoice)),
          state: String(g(NEED.state)).trim(),
          month: num(g(NEED.month)),
          year: num(g(NEED.year)),
          date: ym(g('order_date' in at ? 'order_date' : NEED.year)),
          eco: 'eco_tcs_gstin' in at ? String(g('eco_tcs_gstin')).toUpperCase().trim() : '',
        };
      if (!o.order && !o.hsn && isNaN(o.taxable)) continue; // blank or total line
      if ([o.qty, o.rate, o.taxable, o.tax, o.invoice].some(isNaN)) {
        bad++;
        continue;
      }
      o.code = stateCode(o.state);
      out.push(o);
    }
    if (bad)
      fail(
        '“' +
          name +
          '” has ' +
          bad +
          (bad > 1 ? ' rows' : ' row') +
          ' with a missing or unreadable amount. Please download it again.'
      );
    return { kind: kind, name: name, rows: out };
  }

  /* ---------- the month a file is for ---------- */
  function mode(list) {
    var c = new Map(),
      best,
      n = 0;
    list.forEach(function (x) {
      var k = (c.get(x) || 0) + 1;
      c.set(x, k);
      if (k > n) {
        n = k;
        best = x;
      }
    });
    return best;
  }
  function uniq(list) {
    return Array.from(new Set(list));
  }
  var MONTHS = 'January February March April May June July August September October November December'.split(' ');
  function period(rows, name) {
    var ms = uniq(
      rows.map(function (r) {
        return r.month;
      })
    );
    if (ms.length !== 1 || !(ms[0] >= 1 && ms[0] <= 12))
      fail('“' + name + '” has more than one month in it. Please add one month at a time, as downloaded from Meesho.');
    var y = mode(
      rows
        .filter(function (r) {
          return r.date && r.date.m === ms[0];
        })
        .map(function (r) {
          return r.date.y;
        })
    );
    y = y || rows[0].year;
    return { y: y, m: ms[0], label: MONTHS[ms[0] - 1] + ' ' + y };
  }

  /* ---------- GST rates ---------- */
  function rateInfo(hsn, R) {
    // entries of the official list that can apply to this code: for the code itself, and for its whole chapter
    var own = [],
      chapter = [];
    if (
      !R ||
      hsn.length < 4 ||
      R.skip.some(function (s) {
        return hsn.indexOf(s) === 0;
      })
    )
      return null;
    R.rows.forEach(function (e) {
      var level = 0;
      e[1].split(' ').forEach(function (c) {
        if (c[0] === '!') {
          if (hsn.indexOf(c.slice(1)) === 0) level = -99;
        } else if (c.length === 9) {
          var h = hsn.slice(0, 4);
          if (h >= c.slice(0, 4) && h <= c.slice(5)) level = Math.max(level, 2);
        } else if (c.length === 2) {
          if (hsn.indexOf(c) === 0) level = Math.max(level, 1);
        } else if (hsn.indexOf(c) === 0 || c.indexOf(hsn) === 0) level = Math.max(level, 2);
      });
      if (level === 2) own.push(e);
      else if (level === 1) chapter.push(e);
    });
    return own.length || chapter.length ? { own: own, chapter: chapter } : null;
  }
  var PRICE = /not exceeding Rs\.? ?(\d+)/;
  function checkRate(hsn, rate, rows, R) {
    var info = rateInfo(hsn, R);
    if (!info) return { status: 'unknown' };
    var all = info.own.concat(info.chapter),
      at = function (list, r) {
        return list.filter(function (e) {
          return e[0] === r;
        });
      };
    // clothing, home textiles and shoes: the rate depends on the price of one piece
    var cheap = all.filter(function (e) {
      return PRICE.test(e[2]);
    })[0];
    if (cheap) {
      var limit = +PRICE.exec(cheap[2])[1],
        over = 0,
        under = 0;
      rows.forEach(function (r) {
        if (!r.qty) return;
        if (r.taxable / r.qty > limit) over++;
        else under++;
      });
      if (rate === cheap[0]) return over ? { status: 'price', limit: limit, n: over, low: true } : { status: 'ok' };
      if (rate === 18 && under) return { status: 'price', limit: limit, n: under, low: false };
      if (rate === 18) return { status: 'ok' };
    }
    var base = info.own.length ? info.own : info.chapter,
      rates = uniq(
        base.map(function (e) {
          return e[0];
        })
      ).sort(function (a, b) {
        return b - a;
      }),
      others = rates.filter(function (x) {
        return x !== rate;
      }),
      res = { rates: rates, listed: at(base, rate).length ? at(base, rate) : at(all, rate), others: [] };
    others.forEach(function (x) {
      res.others = res.others.concat(at(base, x));
    });
    if (rates.indexOf(rate) < 0) res.status = 'wrong';
    else if (rate < rates[0]) res.status = 'check';
    else res.status = 'ok';
    res.likely = rates[0]; // the highest rate listed: the amount at risk
    return res;
  }

  /* ---------- the report ---------- */
  function group(sales, returns, keyOf) {
    var m = new Map();
    [
      [sales, 1],
      [returns, -1],
    ].forEach(function (p) {
      p[0].forEach(function (r) {
        var k = keyOf(r),
          g = m.get(k);
        if (!g) m.set(k, (g = { first: r, taxable: 0, tax: 0, inter: 0, intra: 0, qty: 0, sold: [] }));
        g.taxable += p[1] * r.taxable;
        g.tax += p[1] * r.tax;
        if (r.inter) g.inter += p[1] * r.tax;
        else g.intra += p[1] * r.tax;
        g.qty += p[1] * r.qty;
        if (p[1] > 0) g.sold.push(r);
      });
    });
    return Array.from(m.values());
  }
  function taxes(g) {
    var half = r2(g.intra / 2);
    return { taxable: r2(g.taxable), igst: r2(g.inter), cgst: half, sgst: half };
  }
  function total(rows) {
    var t = {};
    ['taxable', 'igst', 'cgst', 'sgst', 'qty'].forEach(function (k) {
      t[k] = r2(sum(rows, k) || 0);
    });
    return t;
  }
  function inr(v, d) {
    var s = Math.abs(v).toLocaleString('en-IN', {
      minimumFractionDigits: d === 0 ? 0 : 2,
      maximumFractionDigits: d === 0 ? 0 : 2,
    });
    return (v < 0 ? '−' : '') + '₹' + s;
  }
  function count(n, one, many) {
    return n.toLocaleString('en-IN') + ' ' + (n === 1 ? one : many || one + 's');
  }

  function build(salesT, returnsT, opt, R) {
    opt = opt || {};
    if (!salesT || !salesT.rows.length) fail('The sales file has no orders in it.');
    var S = salesT.rows,
      T = returnsT ? returnsT.rows : [],
      all = S.concat(T),
      W = [],
      warn = function (level, title, text, extra) {
        W.push(Object.assign({ level: level, title: title, text: text }, extra));
      };

    // both files must be the same business and the same month
    var ids = uniq(
      all.map(function (r) {
        return r.gstin;
      })
    );
    if (ids.length > 1)
      fail(
        'These files have more than one GSTIN in them. A GST return is filed per GSTIN, so please add files for one GSTIN only.'
      );
    var gstin = ids[0],
      P = period(S, salesT.name);
    if (T.length) {
      var Q = period(T, returnsT.name);
      if (Q.m !== P.m || Q.y !== P.y)
        fail(
          'The sales file is for ' +
            P.label +
            ' but the returns file is for ' +
            Q.label +
            '. Please add two files for the same month.'
        );
    }
    if (!validGstin(gstin))
      warn(
        'bad',
        'The GSTIN in these files does not look right',
        'Its check digit does not match. Compare it with your GST certificate before you file.'
      );
    var home = gstin.slice(0, 2);
    all.forEach(function (r) {
      r.inter = r.code !== home;
    });

    // customers whose state we cannot place
    var lost = uniq(
      all
        .filter(function (r) {
          return !r.code;
        })
        .map(function (r) {
          return r.state || '(blank)';
        })
    );
    if (lost.length)
      warn(
        'bad',
        'We could not recognise ' + count(lost.length, 'state'),
        'These sales are listed as “Unknown state” in Table 7. Find the right state before you file.',
        { items: lost.slice(0, 8) }
      );

    // Table 5: large inter-state invoices are entered one by one
    var isLarge = function (r) {
        return r.inter && r.invoice > LARGE_INVOICE;
      },
      small = function (r) {
        return !isLarge(r);
      },
      large = S.filter(isLarge);
    if (large.length || T.some(isLarge))
      warn(
        'bad',
        count(large.length, 'sale') + ' above ₹1 lakh to another state',
        'These are left out of Table 7. Enter each one in Table 5 with its invoice number.'
      );

    // Table 7: one line per state and rate
    var t7 = group(S.filter(small), T.filter(small), function (r) {
      return (r.code || '??') + '|' + r.rate;
    })
      .map(function (g) {
        return Object.assign(
          { code: g.first.code || '??', state: STATES[g.first.code] || 'Unknown state', rate: g.first.rate },
          taxes(g)
        );
      })
      .sort(function (a, b) {
        return a.code === b.code ? a.rate - b.rate : a.code < b.code ? -1 : 1;
      });

    // Table 14: one line per marketplace GSTIN
    var t14 = group(S, T, function (r) {
      return r.eco;
    }).map(function (g) {
      return Object.assign({ gstin: g.first.eco || 'Not in file' }, taxes(g));
    });
    t14.forEach(function (x) {
      if (!validGstin(x.gstin) || x.gstin[13] !== 'C')
        warn(
          'check',
          'Check Meesho’s GSTIN for Table 14',
          'The one in your file does not look like a marketplace tax-collection GSTIN. Use the number shown on Meesho’s TCS certificate.'
        );
    });

    // Table 12: one line per product code and rate
    var digits = opt.digits === 6 ? 6 : 4;
    var t12 = group(S, T, function (r) {
      return r.hsn.slice(0, digits) + '|' + r.rate;
    })
      .map(function (g) {
        return Object.assign({ hsn: g.first.hsn.slice(0, digits), rate: g.first.rate, qty: r2(g.qty) }, taxes(g));
      })
      .sort(function (a, b) {
        return a.hsn < b.hsn ? -1 : a.hsn > b.hsn ? 1 : a.rate - b.rate;
      });
    var shortHsn = uniq(
      all
        .filter(function (r) {
          return r.hsn.length < digits;
        })
        .map(function (r) {
          return r.hsn || '(blank)';
        })
    );
    if (shortHsn.length)
      warn(
        'bad',
        'Some product codes (HSN) are too short',
        'The GST portal needs at least ' + digits + ' digits. Correct these in your Meesho catalog.',
        { items: shortHsn.slice(0, 8) }
      );

    // rates, product code by product code
    var atRisk = 0,
      riskCodes = 0,
      unknown = [];
    if (P.y * 12 + P.m - 1 >= NEW_RATES_FROM && R) {
      group(S, T, function (r) {
        return r.hsn + '|' + r.rate;
      })
        .sort(function (a, b) {
          return b.taxable - a.taxable;
        })
        .forEach(function (g) {
          var hsn = g.first.hsn,
            rate = g.first.rate,
            c = checkRate(hsn, rate, g.sold, R),
            gross = g.taxable + g.tax,
            extra = c.likely > rate ? r2((gross * c.likely) / (100 + c.likely) - g.tax) : 0,
            lines = [];
          if (c.status === 'unknown') return unknown.push(hsn);
          if (c.status === 'price') {
            if (c.low)
              warn(
                'bad',
                'Product code ' + hsn + ': ' + count(c.n, 'order') + ' may need 18%',
                'For this kind of product, ' +
                  rate +
                  '% is only for pieces sold at ₹' +
                  c.limit.toLocaleString('en-IN') +
                  ' or less.'
              );
            else
              warn(
                'check',
                'Product code ' + hsn + ': you may be charging too much GST',
                count(c.n, 'order') +
                  ' sold at ₹' +
                  c.limit.toLocaleString('en-IN') +
                  ' or less a piece can usually use the 5% rate.'
              );
            return;
          }
          if (c.status === 'ok') return;
          if (extra > 0) {
            atRisk += extra;
            riskCodes++;
          }
          c.others.slice(0, 2).forEach(function (e) {
            lines.push({ k: e[0] + '% is for', v: e[2] });
          });
          if (c.listed.length) lines.push({ k: rate + '% is only for', v: c.listed[0][2] });
          warn(
            c.status === 'wrong' ? 'bad' : 'check',
            c.status === 'wrong'
              ? 'Product code ' + hsn + ': ' + rate + '% may be the wrong rate'
              : 'Product code ' + hsn + ': make sure ' + rate + '% is right',
            (c.status === 'wrong'
              ? 'The official list shows ' + c.rates.join('% or ') + '% for this code.'
              : 'This code has more than one rate, depending on the product.') +
              (extra > 0 ? ' If ' + c.likely + '% is right, about ' + inr(extra, 0) + ' more GST is due.' : ''),
            { rates: lines, extra: extra, hsn: hsn }
          );
        });
      if (unknown.length)
        warn(
          'info',
          'We could not check the rate for ' + count(unknown.length, 'product code'),
          'Look them up on the GST portal, or ask your CA.',
          { items: unknown.slice(0, 8) }
        );
    } else if (R)
      warn(
        'info',
        'Rates were not checked for this month',
        'GST rates changed on 22 September 2025. This tool checks rates from October 2025 onwards.'
      );

    // the arithmetic in the files
    var off = all.filter(function (r) {
      return Math.abs((r.taxable * r.rate) / 100 - r.tax) > 0.05 || Math.abs(r.taxable + r.tax - r.invoice) > 0.05;
    });
    if (off.length)
      warn(
        'bad',
        'The tax does not add up on ' + count(off.length, 'row'),
        'Price before tax, GST and invoice total do not match each other. Ask Meesho support about these orders.',
        {
          items: off.slice(0, 5).map(function (r) {
            return r.order;
          }),
        }
      );
    var dup = function (list) {
      var seen = new Set(),
        d = new Set();
      list.forEach(function (r) {
        if (r.qty > 0) seen.has(r.order) ? d.add(r.order) : seen.add(r.order);
      });
      return Array.from(d);
    };
    [
      [S, 'sold'],
      [T, 'returned'],
    ].forEach(function (p) {
      var d = dup(p[0]);
      if (d.length)
        warn(
          'bad',
          count(d.length, 'order') + ' listed twice as ' + p[1],
          'These orders are counted twice in the totals. Check whether that is a mistake.',
          { items: d.slice(0, 5) }
        );
    });
    if (!returnsT)
      warn(
        'check',
        'No returns file added',
        'If customers sent anything back this month, add that file too. Otherwise you pay GST on sales you did not keep.'
      );

    var neg = t7.filter(function (x) {
      return x.taxable < 0;
    });
    if (neg.length)
      warn(
        'check',
        'More came back than you sold in ' + count(neg.length, 'state'),
        'The amount for these states is below zero. Ask your CA how to enter it this month.',
        {
          items: neg.map(function (x) {
            return x.state;
          }),
        }
      );
    var adj = S.filter(function (r) {
      return r.qty === 0;
    });
    if (adj.length)
      warn(
        'info',
        count(adj.length, 'price adjustment') + ' from Meesho',
        'These rows have no quantity and change your sales by ' +
          inr(r2(sum(adj, 'taxable'))) +
          '. They are included in the totals.'
      );
    if (T.length) {
      var sold = new Set(
          S.map(function (r) {
            return r.order;
          })
        ),
        old = T.filter(function (r) {
          return !sold.has(r.order);
        }).length;
      if (old)
        warn(
          'info',
          count(old, 'return') + ' of older orders',
          'You sold these in an earlier month. They reduce this month’s sales, because this is when they came back.'
        );
    }
    var order = { bad: 0, check: 1, info: 2 };
    W.sort(function (a, b) {
      return order[a.level] - order[b.level] || (b.extra || 0) - (a.extra || 0);
    });

    var x = total(t7),
      net = r2(sum(S, 'taxable') - sum(T, 'taxable')),
      next = P.m === 12 ? { y: P.y + 1, m: 1 } : { y: P.y, m: P.m + 1 },
      t32 = new Map();
    t7.forEach(function (r) {
      if (r.code === home || r.code === '??') return;
      var o = t32.get(r.code) || { code: r.code, state: r.state, taxable: 0, igst: 0 };
      o.taxable = r2(o.taxable + r.taxable);
      o.igst = r2(o.igst + r.igst);
      t32.set(r.code, o);
    });
    var T5 = taxes({
      taxable: sum(large, 'taxable') - sum(T.filter(isLarge), 'taxable'),
      inter: sum(large, 'tax') - sum(T.filter(isLarge), 'tax'),
      intra: 0,
    });
    return {
      period: P,
      gstin: gstin,
      homeState: STATES[home] || '',
      digits: digits,
      counts: { sales: S.length - adj.length, returns: T.length },
      sales: r2(sum(S, 'taxable')),
      returns: r2(sum(T, 'taxable')),
      net: net,
      igst: r2(x.igst + T5.igst),
      cgst: x.cgst,
      sgst: x.sgst,
      gst: r2(x.igst + T5.igst + x.cgst + x.sgst),
      table5: T5,
      table7: t7,
      total7: x,
      table14: t14,
      total14: total(t14),
      table12: t12,
      total12: total(t12),
      table32: Array.from(t32.values()),
      warnings: W,
      risk: riskCodes ? { amount: r2(atRisk), codes: riskCodes } : null,
      tcs: r2((net * TCS_RATE) / 100),
      due: {
        gstr1: '11 ' + MONTHS[next.m - 1] + ' ' + next.y,
        gstr3b: '20 ' + MONTHS[next.m - 1] + ' ' + next.y,
        y: next.y,
        m: next.m,
      },
      ratesAsOf: R ? R.asOf : '',
    };
  }

  /* ---------- Excel file (.xlsx), written by hand: plain cells only, no formulas ---------- */
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(b) {
    var c = 0xffffffff;
    for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    var enc = new TextEncoder(),
      parts = [],
      cd = [],
      at = 0,
      push = function (list, a) {
        // a: [bytes, value] pairs, little-endian
        var n = sum(
            a.map(function (p) {
              return { n: p[0] };
            }),
            'n'
          ),
          b = new Uint8Array(n),
          o = 0;
        a.forEach(function (p) {
          for (var i = 0; i < p[0]; i++) b[o++] = Math.floor(p[1] / Math.pow(256, i)) & 255;
        });
        list.push(b);
        return n;
      };
    files.forEach(function (f) {
      var name = enc.encode(f[0]),
        data = enc.encode(f[1]),
        crc = crc32(data),
        start = at,
        common = [
          [2, 20],
          [2, 0x800],
          [2, 0],
          [2, 0],
          [2, 0x5c21],
          [4, crc],
          [4, data.length],
          [4, data.length],
          [2, name.length],
          [2, 0],
        ];
      at += push(parts, [[4, 0x04034b50]].concat(common));
      parts.push(name, data);
      at += name.length + data.length;
      push(
        cd,
        [
          [4, 0x02014b50],
          [2, 20],
        ].concat(common, [
          [2, 0],
          [2, 0],
          [2, 0],
          [4, 0],
          [4, start],
        ])
      );
      cd.push(name);
    });
    var cdSize = cd.reduce(function (a, b) {
      return a + b.length;
    }, 0);
    push(cd, [
      [4, 0x06054b50],
      [2, 0],
      [2, 0],
      [2, files.length],
      [2, files.length],
      [4, cdSize],
      [4, at],
      [2, 0],
    ]);
    var all = parts.concat(cd),
      out = new Uint8Array(
        all.reduce(function (a, b) {
          return a + b.length;
        }, 0)
      ),
      o = 0;
    all.forEach(function (b) {
      out.set(b, o);
      o += b.length;
    });
    return out;
  }
  function xml(s) {
    return String(s)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
  }
  // styles: 0 plain, 1 bold, 2 table heading, 3 amount, 4 bold amount, 5 wrapped text, 6 title
  var STYLES =
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="15"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3B6CF4"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf fontId="0"/><xf fontId="1" applyFont="1"/><xf fontId="2" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="0" numFmtId="4" applyNumberFormat="1"/><xf fontId="1" numFmtId="4" applyFont="1" applyNumberFormat="1"/><xf fontId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="3" applyFont="1"/></cellXfs></styleSheet>';
  function sheetXml(sh) {
    var head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      body = sh.rows
        .map(function (row, i) {
          return (
            '<row r="' +
            (i + 1) +
            '">' +
            row
              .map(function (c, j) {
                if (c === '' || c == null) return '';
                var o = typeof c === 'object' ? c : { v: c },
                  ref = String.fromCharCode(65 + j) + (i + 1),
                  s = o.s !== undefined ? o.s : typeof o.v === 'number' ? 3 : 0;
                return typeof o.v === 'number'
                  ? '<c r="' + ref + '" s="' + s + '"><v>' + o.v + '</v></c>'
                  : '<c r="' +
                      ref +
                      '" s="' +
                      s +
                      '" t="inlineStr"><is><t xml:space="preserve">' +
                      xml(o.v) +
                      '</t></is></c>';
              })
              .join('') +
            '</row>'
          );
        })
        .join('');
    return (
      head +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>' +
      sh.widths
        .map(function (w, i) {
          return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
        })
        .join('') +
      '</cols><sheetData>' +
      body +
      '</sheetData></worksheet>'
    );
  }
  function toXlsx(rep) {
    var B = function (v) {
        return { v: v, s: typeof v === 'number' ? 4 : 1 };
      },
      H = function (list) {
        return list.map(function (v) {
          return { v: v, s: 2 };
        });
      },
      plain = function (v) {
        return { v: v, s: 0 };
      },
      title = function (t, sub) {
        return [[{ v: t, s: 6 }], [sub], []];
      },
      wrap = function (v) {
        return { v: v, s: 5 };
      },
      T = ['Taxable value', 'Integrated tax (IGST)', 'Central tax (CGST)', 'State tax (SGST)'],
      cells = function (r) {
        return [r.taxable, r.igst, r.cgst, r.sgst];
      },
      tot = function (r) {
        return cells(r).map(B);
      },
      who = 'GSTIN ' + rep.gstin + ' · ' + rep.period.label;
    var sheets = [
      {
        name: 'Summary',
        widths: [46, 22, 60],
        rows: title('Meesho GST summary', who).concat(
          [
            H(['What', 'Amount (₹)', 'Note']),
            ['Sales before tax', rep.sales, count(rep.counts.sales, 'order')],
            ['Returns before tax', rep.returns, count(rep.counts.returns, 'return')],
            [B('Net taxable sales'), B(rep.net)],
            ['IGST (customers in other states)', rep.igst],
            ['CGST (customers in ' + (rep.homeState || 'your state') + ')', rep.cgst],
            ['SGST (customers in ' + (rep.homeState || 'your state') + ')', rep.sgst],
            [B('GST on net sales'), B(rep.gst), 'Before credit for GST you paid on purchases and fees'],
            [
              'TCS held back by Meesho (about)',
              rep.tcs,
              'Claim it on the GST portal under “TDS and TCS credit received”',
            ],
            [],
            [B('Monthly filing dates')],
            ['GSTR-1', rep.due.gstr1, 'Usual date. Check the GST portal for changes.'],
            ['GSTR-3B', rep.due.gstr3b, 'Usual date. Check the GST portal for changes.'],
            [],
            [B('Still needed before you file')],
          ],
          todo(rep).map(function (t) {
            return [wrap(t[0]), '', wrap(t[1])];
          }),
          [[], ['Made with SellerOne from your Meesho files. Check the numbers with your CA before you file.']]
        ),
      },
      {
        name: 'Check first',
        widths: [16, 52, 90],
        rows: title('Check these before you file', who).concat(
          [H(['How serious', 'What we found', 'Details'])],
          rep.warnings.length
            ? rep.warnings.map(function (w) {
                return [
                  wrap({ bad: 'Fix or confirm', check: 'Check', info: 'Good to know' }[w.level]),
                  wrap(w.title),
                  wrap(
                    [w.text]
                      .concat(
                        (w.rates || []).map(function (l) {
                          return l.k + ': ' + l.v;
                        }),
                        w.items ? [w.items.join(', ')] : []
                      )
                      .join('\n')
                  ),
                ];
              })
            : [['', 'Nothing found', '']]
        ),
      },
      {
        name: 'GSTR-1 Table 7',
        widths: [14, 44, 10, 18, 18, 18, 18],
        rows: title('GSTR-1 · Table 7 · B2C (Others)', who).concat(
          [H(['State code', 'Place of supply', 'Rate %'].concat(T))],
          rep.table7.map(function (r) {
            return [r.code, r.state, plain(r.rate)].concat(cells(r));
          }),
          [[B('Total'), '', ''].concat(tot(rep.total7))]
        ),
      },
      {
        name: 'GSTR-1 Table 14',
        widths: [24, 18, 18, 18, 18],
        rows: title('GSTR-1 · Table 14 · Supplies through e-commerce operators (TCS, section 52)', who).concat(
          [H(['Meesho GSTIN', 'Net value of supplies'].concat(T.slice(1)))],
          rep.table14.map(function (r) {
            return [r.gstin].concat(cells(r));
          }),
          [[B('Total')].concat(tot(rep.total14))]
        ),
      },
      {
        name: 'GSTR-1 Table 12',
        widths: [14, 16, 14, 10, 18, 18, 18, 18],
        rows: title('GSTR-1 · Table 12 · HSN summary, B2C tab', who).concat(
          [H(['HSN code', 'Unit', 'Quantity', 'Rate %'].concat(T))],
          rep.table12.map(function (r) {
            return [r.hsn, 'PCS-PIECES', plain(r.qty), plain(r.rate)].concat(cells(r));
          }),
          [[B('Total'), '', { v: rep.total12.qty, s: 1 }, ''].concat(tot(rep.total12))]
        ),
      },
      {
        name: 'GSTR-3B',
        widths: [46, 18, 18, 18, 18],
        rows: title('GSTR-3B · to compare with what the portal fills in', who).concat(
          [
            H(['3.1 (a) Outward taxable supplies'].concat(T)),
            ['Meesho sales, after returns', rep.net, rep.igst, rep.cgst, rep.sgst],
            [],
            H(['3.2 To unregistered customers in other states', 'Taxable value', 'Integrated tax (IGST)']),
          ],
          rep.table32.map(function (r) {
            return [r.code + ' · ' + r.state, r.taxable, r.igst];
          })
        ),
      },
    ];
    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      NS = 'http://schemas.openxmlformats.org/',
      files = [
        [
          '[Content_Types].xml',
          X +
            '<Types xmlns="' +
            NS +
            'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
            sheets
              .map(function (s, i) {
                return (
                  '<Override PartName="/xl/worksheets/sheet' +
                  (i + 1) +
                  '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                );
              })
              .join('') +
            '</Types>',
        ],
        [
          '_rels/.rels',
          X +
            '<Relationships xmlns="' +
            NS +
            'package/2006/relationships"><Relationship Id="rId1" Type="' +
            NS +
            'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        ],
        [
          'xl/workbook.xml',
          X +
            '<workbook xmlns="' +
            NS +
            'spreadsheetml/2006/main" xmlns:r="' +
            NS +
            'officeDocument/2006/relationships"><sheets>' +
            sheets
              .map(function (s, i) {
                return '<sheet name="' + xml(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
              })
              .join('') +
            '</sheets></workbook>',
        ],
        [
          'xl/_rels/workbook.xml.rels',
          X +
            '<Relationships xmlns="' +
            NS +
            'package/2006/relationships">' +
            sheets
              .map(function (s, i) {
                return (
                  '<Relationship Id="rId' +
                  (i + 1) +
                  '" Type="' +
                  NS +
                  'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' +
                  (i + 1) +
                  '.xml"/>'
                );
              })
              .join('') +
            '<Relationship Id="rId99" Type="' +
            NS +
            'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
        ],
        ['xl/styles.xml', X + STYLES],
      ];
    sheets.forEach(function (s, i) {
      files.push(['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(s)]);
    });
    return zip(files);
  }

  /* what the two files cannot tell us */
  function todo(rep) {
    return [
      [
        'Invoice numbers (Table 13)',
        'The GST portal asks for your first and last invoice number and how many were cancelled. These two files do not have them, so note them from your invoices or labels.',
      ],
      ['Sales outside Meesho', 'Add your Flipkart, Amazon, shop and other sales to the same return.'],
      [
        'GST you already paid',
        'Credit for GST on purchases, shipping and Meesho’s fees lowers what you pay. Find it in GSTR-2B on the portal.',
      ],
      [
        'Tax Meesho held back',
        'Meesho pays about ' +
          inr(rep.tcs) +
          ' (0.5%) to the government for you. Accept it under “TDS and TCS credit received” to use it.',
      ],
    ];
  }

  /* made-up numbers, so visitors can see the tool without a file */
  function sample() {
    var id = function (first14) {
        for (var i = 0; i < 36; i++) if (validGstin(first14 + ABC[i])) return first14 + ABC[i];
      },
      me = id('24AAAAA0000A1Z'),
      eco = id('24AAAAA0000A1C'),
      goods = [
        ['610910', 5, 249],
        ['392410', 5, 199],
        ['711719', 3, 149],
        ['630493', 5, 399],
      ],
      places = [
        'Gujarat',
        'Maharashtra',
        'Uttar Pradesh',
        'Karnataka',
        'Bihar',
        'Rajasthan',
        'West Bengal',
        'Tamil Nadu',
      ],
      make = function (i) {
        var p = goods[(i * 7) % 4],
          tax = (p[2] * p[1]) / (100 + p[1]);
        return {
          gstin: me,
          order: 'SAMPLE-' + i,
          hsn: p[0],
          qty: 1,
          rate: p[1],
          taxable: p[2] - tax,
          tax: tax,
          invoice: p[2],
          state: places[(i * 5 + (i >> 3)) % 8],
          code: stateCode(places[(i * 5 + (i >> 3)) % 8]),
          month: 11,
          year: 2026,
          date: { y: 2026, m: 11 },
          eco: eco,
        };
      },
      S = [],
      T = [];
    for (var i = 1; i <= 240; i++) {
      S.push(make(i));
      if (i % 9 === 0) T.push(make(i));
    }
    return {
      sales: { kind: 'sales', name: 'Sample sales', rows: S },
      returns: { kind: 'returns', name: 'Sample returns', rows: T },
    };
  }

  var api = {
    sample: sample,
    LIMITS: LIMITS,
    readTable: readTable,
    build: build,
    toXlsx: toXlsx,
    todo: todo,
    validGstin: validGstin,
    stateCode: stateCode,
    checkRate: checkRate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SellerGST = api;
})(typeof self !== 'undefined' ? self : this);
