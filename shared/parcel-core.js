/* SellerOne · reads a courier's tracking answer. ONE copy, used by the tracking page (in the browser) and by the AI assistant (on the server),
   so both always show the same status, history and "not found" wording. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ParcelCore = factory();
})(this, function () {
  function pick(o, keys) {
    for (var i = 0; i < keys.length; i++) {
      var v = o && o[keys[i]];
      if (v != null && v !== '' && typeof v !== 'object') return v;
    }
    return '';
  }
  function scanFrom(s) {
    return {
      time: pick(s, [
        'scanDateTime',
        'scanTime',
        'dateTime',
        'statusDateTime',
        'datetime',
        'time',
        'date',
        'timestamp',
        'eventTime',
        'event_time',
        'scan_time',
        'created_at',
        'updated_at',
        'createdAt',
        'updatedAt',
      ]),
      where: pick(s, [
        'scannedLocation',
        'location',
        'city',
        'scanLocation',
        'place',
        'hub',
        'facility',
        'locationName',
        'location_name',
        'city_name',
      ]),
      what: pick(s, [
        'scanNature',
        'scan',
        'activity',
        'event',
        'eventName',
        'event_name',
        'status',
        'statusName',
        'status_name',
        'title',
        'label',
        'scanType',
        'statusType',
      ]),
      note: pick(s, ['instructions', 'remarks', 'remark', 'description', 'message', 'comment']),
    };
  }
  function deepPick(o, keys, depth) {
    if (!o || typeof o !== 'object' || depth > 3) return '';
    var v = pick(o, keys);
    if (v) return v;
    for (var k in o) {
      var c = o[k];
      if (c && typeof c === 'object') {
        var r = deepPick(Array.isArray(c) ? c[0] : c, keys, depth + 1);
        if (r) return r;
      }
    }
    return '';
  }
  function looksScan(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
    var k = Object.keys(o).join(' ');
    return /time|date|_at|At\b/.test(k) && /status|scan|activity|event|location|remark|desc|title|hub|city/i.test(k);
  }
  function findScans(d, depth) {
    for (var k in d) {
      var v = d[k];
      if (Array.isArray(v) && v.length && looksScan(v[0])) return v;
      if (v && typeof v === 'object' && !Array.isArray(v) && depth < 2) {
        var r = findScans(v, depth + 1);
        if (r) return r;
      }
      if (Array.isArray(v) && depth < 2)
        for (var i = 0; i < v.length; i++) {
          if (v[i] && typeof v[i] === 'object') {
            var r2 = findScans(v[i], depth + 1);
            if (r2) return r2;
          }
        }
    }
    return null;
  }
  function collect(d) {
    var out = [];
    var states = d.trackingStates || d.tracking_states || d.states || [];
    if (Array.isArray(states))
      states.forEach(function (st) {
        var sc = st && (st.scans || st.events || st.history);
        if (Array.isArray(sc))
          sc.forEach(function (s) {
            out.push(scanFrom(s));
          });
      });
    ['scans', 'events', 'history', 'trackingHistory', 'scanHistory'].forEach(function (k) {
      if (Array.isArray(d[k]))
        d[k].forEach(function (s) {
          out.push(scanFrom(s));
        });
    });
    if (!out.length) {
      var g = findScans(d, 0);
      if (g)
        g.forEach(function (s) {
          out.push(scanFrom(s));
        });
    }
    var seen = {};
    out = out.filter(function (s) {
      if (!s.what && !s.where && !s.time) return false;
      var k = [s.time, s.where, s.what, s.note].join('|');
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
    out.sort(function (a, b) {
      var x = Date.parse(a.time),
        y = Date.parse(b.time);
      return isNaN(x) || isNaN(y) ? 0 : y - x;
    });
    return out;
  }
  function statusOf(d) {
    var s = d.status,
      txt = '',
      type = '',
      when = '',
      note = '';
    if (s && typeof s === 'object') {
      txt = pick(s, ['status', 'statusName', 'label', 'description']);
      type = pick(s, ['statusType', 'type', 'code']);
      when = pick(s, ['statusDateTime', 'dateTime', 'time']);
      note = pick(s, ['instructions', 'remarks', 'message']);
    } else if (typeof s === 'string') txt = s;
    txt =
      txt ||
      deepPick(d, ['current_status', 'currentStatus', 'shipment_status_text', 'track_status_text'], 0) ||
      pick(d, [
        'currentStatus',
        'current_status',
        'shipmentStatus',
        'shipment_status',
        'trackingStatus',
        'statusText',
        'status_text',
        'statusDescription',
        'label',
      ]);
    type = type || pick(d, ['statusType', 'status_type']);
    when = when || pick(d, ['statusDateTime', 'lastUpdated']);
    /* some couriers send a code such as OUT_DELIVERY: show their own plain wording instead (their instruction text, their state label, or a tidied-up code) */
    if (txt && /^[A-Z][A-Z0-9_]+$/.test(txt)) {
      var st0 = (d.trackingStates && d.trackingStates[0]) || {},
        plain = note && !/^[A-Z0-9_]+$/.test(note) && note.length < 40 ? note : st0.label || '';
      if (plain) {
        if (plain === note) note = '';
        txt = plain;
      } else
        txt = txt
          .replace(/_/g, ' ')
          .toLowerCase()
          .replace(/^./, function (ch) {
            return ch.toUpperCase();
          });
    }
    return { text: txt, type: String(type).toUpperCase(), when: when, note: note };
  }
  function tone(st) {
    var t = (st.text + ' ' + st.type).toLowerCase();
    if (/out for delivery|\bofd\b/.test(t)) return 'go';
    if (/undeliver|not delivered|attempt|fail|cancel|lost|damag|refus/.test(t)) return 'bad';
    if (/return|rto|\brt\b/.test(t)) return 'warn';
    if (/deliver|\bdl\b/.test(t)) return 'ok';
    return 'go';
  }
  /* which of the four steps the parcel is at (0-3), or -1 when we cannot tell. A guess from the wording, not a courier code. */
  function stepOf(st, scans) {
    var t = (st.text + ' ' + (scans[0] ? scans[0].what + ' ' + scans[0].note : '')).toLowerCase();
    if (/undeliver|not delivered|attempt|fail|cancel|lost|damag|refus|return|rto/.test(t)) return -1;
    if (/out for delivery|\bofd\b/.test(t)) return 2;
    if (/deliver/.test(t)) return 3;
    if (/transit|dispatch|arrived|reached|hub|facility|bag|connect|depart|forward|received/.test(t)) return 1;
    if (/pick|manifest|created|booked|ready|shipment/.test(t)) return 0;
    return -1;
  }
  function pickDate(d) {
    return (
      deepPick(d, ['etd', 'edd', 'expected_delivery_date', 'expectedDeliveryDate', 'estimated_delivery_date'], 0) ||
      pick(d, [
        'expectedDeliveryDate',
        'promisedDeliveryDate',
        'deliveryDate',
        'edd',
        'estimatedDeliveryDate',
        'expected_delivery_date',
        'expectedDelivery',
        'eta',
        'exp_delivery_date',
      ])
    );
  }
  function route(d) {
    var a = pick(d, ['originCity', 'origin', 'fromCity', 'pickupCity']),
      b = pick(d, ['destinationCity', 'destination', 'toCity', 'consigneeCity', 'deliveryCity']);
    if (!a && d.origin && typeof d.origin === 'object') a = pick(d.origin, ['city', 'name']);
    if (!b && d.destination && typeof d.destination === 'object') b = pick(d.destination, ['city', 'name']);
    return a || b ? (a || '?') + ' → ' + (b || '?') : '';
  }
  /* one flat summary per parcel, used for the cards, the counts and the CSV */
  function summarize(id, res) {
    var co = res.courier || 'delhivery';
    if (res.error)
      return { id: id, courier: co, group: 'error', tone: 'bad', head: 'Could not check', msg: res.error, scans: [] };
    var d;
    if (co !== 'delhivery') {
      var v = res.success === false ? null : res.data || res.result || res.response || res;
      if (Array.isArray(v)) v = v[0];
      d = v && typeof v === 'object' ? v : null;
    } else d = res.data && res.data[0];
    if (!d || typeof d !== 'object') {
      var old = /invalid|old|not found|no delivery|such awb/i.test(res.message || res.remarks || ''),
        late = res.code === 'not_synced';
      return {
        id: id,
        courier: co,
        group: 'none',
        tone: 'none',
        head: 'Not found',
        scans: [],
        msg: late
          ? 'We could not find this number yet. India Post updates can take a while after booking. Check the number, or try again later.'
          : old
            ? 'We could not find this number. Check it for typing mistakes. Very old shipments are no longer available.'
            : 'We could not find any tracking details for this number.',
      };
    }
    var st = statusOf(d),
      scans = collect(d),
      tn = tone(st),
      last = scans[0] || {};
    var group = tn === 'ok' ? 'delivered' : tn === 'bad' || tn === 'warn' ? 'attention' : 'moving';
    return {
      id: id,
      courier: co,
      awb: pick(d, ['awb', 'waybill', 'trackingNumber', 'tracking_id', 'trackingId', 'awb_number', 'awbNumber']) || id,
      group: group,
      tone: tn,
      head: st.text || last.what || 'Status available',
      note: st.note || pick(d, ['note', 'remarks', 'message']),
      when: st.when || last.time,
      where: last.where,
      route: route(d),
      edd: pickDate(d),
      service: co === 'indiapost' ? pick(d, ['service']) : '',
      carrier: co === 'shiprocket' ? deepPick(d, ['courier_name', 'courier', 'carrier', 'carrier_name'], 0) : '',
      step: stepOf(st, scans),
      scans: scans,
      raw: d,
    };
  }

  return {
    pick: pick,
    scanFrom: scanFrom,
    deepPick: deepPick,
    collect: collect,
    statusOf: statusOf,
    tone: tone,
    stepOf: stepOf,
    pickDate: pickDate,
    route: route,
    summarize: summarize,
  };
});
