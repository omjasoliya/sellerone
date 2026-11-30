/* SellerOne · shared courier lookup. Used by the tracking relay (api/track.js) and by the AI assistant (api/chat.js).
   lookup(courier, id) -> { status, body } where body is exactly what the tracking page expects. No tracking numbers are stored or logged. */
const COURIERS = ['delhivery', 'valmo', 'shadowfax', 'shiprocket', 'indiapost'];
const UA = 'SellerOneTracker/1.0 (+https://sellerone.vercel.app)';
const BUSY = 'The courier did not accept the request right now. Please try again later.';
const SLOW = 'The courier is taking too long to answer. Please try again.';

/* which courier a number belongs to, judging by its shape; several candidates when it is ambiguous */
function couriersFor(id) {
  if (/^SF\d{6,}[A-Z]{0,4}$/i.test(id)) return ['shadowfax'];
  if (/^[A-Z]{2}\d{9}IN$/i.test(id)) return ['indiapost'];
  if (/^SHK\d{6,}$/i.test(id)) return ['shiprocket'];
  if (/^(VL|M)\d{6,}$/i.test(id)) return ['valmo'];
  if (/^\d{10,16}$/.test(id)) return ['delhivery', 'shiprocket'];
  return COURIERS.slice();
}

// Drop anything that looks like personal or payment data before a courier answer is passed on.
const PRIVATE =
  /phone|mobile|email|address|consignee|customer|contact|buyer|receiver|recipient|pin_?code|zip|cod|amount|payment|invoice/i;
const scrub = o =>
  Array.isArray(o)
    ? o.slice(0, 200).map(scrub)
    : o && typeof o === 'object'
      ? Object.fromEntries(
          Object.entries(o)
            .filter(([k]) => !PRIVATE.test(k))
            .map(([k, v]) => [k, scrub(v)])
        )
      : o;

async function lookup(courier, id) {
  const ok = body => ({ status: 200, body });
  const err = (status, error) => ({ status, body: { error } });
  try {
    if (courier === 'indiapost') {
      // India Post has no public tracking API; this goes through a third-party tracking service (indiaposttrack.com)
      if (!/^[A-Za-z]{2}\d{9}[A-Za-z]{2}$/.test(id)) return ok({ success: false, remarks: 'Invalid tracking number' });
      const r = await fetch('https://indiaposttrack.com/track', {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': UA },
        body: JSON.stringify({ number: id.toUpperCase(), from: '/india-post-parcel-tracking/' }),
        signal: AbortSignal.timeout(15000),
      });
      const raw = await r.json().catch(() => ({}));
      if ([400, 404, 422].includes(r.status)) return ok({ success: false, remarks: 'Invalid tracking number' });
      if (!r.ok) return err(502, 'The tracking service did not accept the request right now. Please try again later.');
      if (!raw.ok) return ok({ success: false, remarks: raw.error || 'Not found', code: raw.code || '' });
      const f = {};
      Object.entries(raw.fields || {}).forEach(([k, v]) => {
        f[k] = v && typeof v === 'object' ? v.value || '' : v;
      });
      return ok({
        success: true,
        data: {
          awb: raw.consignment || id.toUpperCase(),
          current_status: raw.tracking_status || '',
          service: f.article_type_text || '',
          originCity: f.origin_city || '',
          destinationCity: f.destination_city || '',
          booked_at: f.booked_on || '',
          last_updated: f.last_updated_at || '',
          tracking_history: (raw.events || []).slice(0, 200).map(e => ({
            event_time: e.date || '',
            event: e.event || '',
            location: e.office || '',
            remarks: e.remarks && e.remarks !== e.event ? e.remarks : '',
          })),
        },
      });
    }
    if (courier === 'shiprocket') {
      const r = await fetch(
        'https://apiv2.shiprocket.in/tracking-form-check?track_type=awb&track_id=' + encodeURIComponent(id),
        { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) }
      );
      const raw = await r.json().catch(() => ({}));
      if ([400, 404, 422].includes(r.status)) return ok({ success: false, remarks: raw.message || 'Not found' });
      if (!r.ok) return err(502, BUSY);
      return ok({ success: true, data: scrub(raw) });
    }
    if (courier === 'shadowfax') {
      // Shadowfax's tracker token comes from the SHADOWFAX_TOKEN environment variable (server side only; it is never sent to the browser).
      const tok = process.env.SHADOWFAX_TOKEN;
      if (!tok) return err(503, 'Shadowfax tracking is not available right now.');
      const r = await fetch('https://saruman.shadowfax.in/web_app/delivery/track/' + encodeURIComponent(id) + '/', {
        headers: {
          accept: 'application/json',
          authorization: 'Token ' + tok,
          origin: 'https://tracker.shadowfax.in',
          referer: 'https://tracker.shadowfax.in/',
        },
        signal: AbortSignal.timeout(12000),
      });
      const raw = await r.json().catch(() => ({}));
      if (r.status === 400 || r.status === 404) return ok({ success: false, remarks: raw.message || 'Not found' });
      if (!r.ok) return err(502, BUSY);
      const od = raw.order_details || {},
        d0 = (raw.data && raw.data[0]) || {},
        subs = d0.sub_status || [],
        times = d0.time || [];
      // only what is needed: the customer's phone number, consent text etc. are dropped here
      return ok({
        success: true,
        data: {
          awb: od.awb_number || id,
          current_status: od.final_status || d0.main_status || '',
          status_id: od.status_id || '',
          expected_delivery_date: od.exp_delivery_date || '',
          note: od.remarks || '',
          tracking_history: subs.map((e, i) => ({ event_time: times[i] || '', event: e })),
        },
      });
    }
    const url =
      courier === 'valmo'
        ? 'https://www.valmo.in/api/valmo-web/track-order?request_id=' +
          Date.now() +
          '&tracking_id=' +
          encodeURIComponent(id)
        : 'https://dlv-api.delhivery.com/v3/unified-tracking-new?wbn=' + encodeURIComponent(id);
    const headers =
      courier === 'valmo'
        ? { accept: 'application/json, text/plain, */*', 'accept-language': 'en-US,en;q=0.9' }
        : {
            accept: 'application/json, text/plain, */*',
            'accept-language': 'en-US,en;q=0.9',
            'cache-control': 'no-cache',
            origin: 'https://www.delhivery.com',
            referer: 'https://www.delhivery.com/',
          };
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
    const text = await r.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return err(502, 'The courier returned an unexpected answer. Please try again later.');
    }
    if (!r.ok) return err(r.status === 401 || r.status === 403 ? 502 : r.status, BUSY);
    return ok(courier === 'valmo' ? normValmo(data, id) : data);
  } catch (e) {
    return err(504, SLOW);
  }
}

/* Valmo sends its history oldest first, with times as raw numbers and the real current step marked is_current. Turn that into the same
   plain shape the other couriers use (newest first, ISO times, one clear status) so the tracking page and the AI assistant agree. */
function normValmo(raw, id) {
  if (!raw || raw.success === false || !Array.isArray(raw.tracking) || !raw.tracking.length) return raw;
  const iso = t => {
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? new Date(n).toISOString() : '';
  };
  const hist = [];
  for (const s of raw.tracking) {
    hist.push({
      t: Number(s.date) || 0,
      event:
        s.display_name ||
        String(s.status || '')
          .replace(/^ORDER_/, '')
          .replace(/_/g, ' ')
          .toLowerCase(),
      cur: !!s.is_current,
    });
    for (const x of s.sub_status_list || [])
      hist.push({
        t: Number(x.date) || 0,
        event:
          x.display_name ||
          String(x.status || '')
            .replace(/^ORDER_/, '')
            .replace(/_/g, ' ')
            .toLowerCase(),
        cur: false,
      });
  }
  hist.sort((a, b) => b.t - a.t);
  const cur = raw.tracking.find(s => s.is_current) || raw.tracking[raw.tracking.length - 1],
    ms = raw.main_status || {};
  return {
    success: true,
    data: {
      awb: raw.tracking_id || id,
      current_status: cur.display_name || ms.display_name || '',
      status_id: String(cur.status || ''),
      note: ms.display_name && ms.display_name !== cur.display_name ? ms.display_name : ms.description || '',
      last_updated: iso(cur.date),
      tracking_history: hist.slice(0, 200).map(e => ({ event_time: iso(e.t), event: e.event })),
    },
  };
}

module.exports = { COURIERS, couriersFor, lookup };
