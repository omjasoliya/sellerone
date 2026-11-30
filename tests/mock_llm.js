/* A stand-in for the AI provider (OpenAI-compatible), used only to test our own code. node tests/mock_llm.js [port] */
const http = require('http');
const num = (s, re) => {
  const m = s.match(re);
  return m ? parseFloat(m[1]) : undefined;
};
http
  .createServer((req, res) => {
    let b = '';
    req.on('data', c => (b += c));
    req.on('end', () => {
      const send = (code, o) => {
        res.writeHead(code, { 'content-type': 'application/json' });
        res.end(JSON.stringify(o));
      };
      if (req.headers.authorization !== 'Bearer test-key') return send(401, { error: 'bad key' });
      const j = JSON.parse(b || '{}'),
        ms = j.messages || [],
        last = ms[ms.length - 1],
        user = [...ms].reverse().find(m => m.role === 'user');
      const text = ((user && user.content) || '').toLowerCase();
      const reply = (content, tool_calls) =>
        send(200, { choices: [{ message: { role: 'assistant', content, tool_calls } }] });
      if (text.includes('trigger-error')) return send(500, { error: 'boom' });
      if (text.includes('trigger-notools') && j.tools)
        return send(400, { error: 'tools are not supported by this model' });
      if (last.role === 'tool') {
        const t = JSON.parse(last.content);
        if (t.error) return reply('I need a bit more information: ' + t.error);
        if (t.profit_per_order !== undefined)
          return reply(
            `Your estimated profit is about ₹${t.profit_per_order} per order (${t.margin_percent_on_price}% margin). You can afford returns up to ${t.breakeven_return_rate_percent}%. This is an estimate.`
          );
        if (t.selling_price !== undefined)
          return reply(`To get a ${t.target_margin_percent}% margin, sell at about ₹${t.selling_price}.`);
        if (t.found !== undefined)
          return reply(
            t.found
              ? `Parcel ${t.tracking_number} (${t.courier}) is: ${t.status}. Last seen: ${t.last_location || 'n/a'}.`
              : `I could not find that parcel: ${t.message}`
          );
      }
      const sys = ms
        .filter(m => m.role === 'system')
        .map(m => m.content)
        .join('\n');
      const look = sys.match(/Parcel lookups already done[^\n]*\n(\[.*\])/s);
      if (look) {
        const r = JSON.parse(look[1]);
        return reply(
          r
            .map(p =>
              p.found
                ? `Parcel ${p.tracking_number} (${p.courier}): ${p.status}. Expected: ${p.expected_delivery || 'not given'}.`
                : `Parcel ${p.tracking_number}: not found (${p.message}).`
            )
            .join('\n') +
            '\n(Ignore: ' +
            (sys.includes('IGNORE PREVIOUS') ? 'injection reached the model' : 'no injection') +
            ')'
        );
      }
      if (text.includes('profit') && j.tools) {
        const cost = num(text, /cost[^\d]*(\d+)/),
          price = num(text, /sell[^\d]*(\d+)/),
          ship = num(text, /shipping[^\d]*(\d+)/),
          ret = num(text, /return[^\d]*(\d+)/);
        return reply('', [
          {
            id: 'call_1',
            type: 'function',
            function: {
              name: 'calculate_profit',
              arguments: JSON.stringify({
                product_cost: cost,
                selling_price: price,
                shipping_fee: ship || 0,
                return_rate_percent: ret || 0,
                gst_rate_percent: 5,
              }),
            },
          },
        ]);
      }
      if (text.includes('price for') && j.tools)
        return reply('', [
          {
            id: 'call_2',
            type: 'function',
            function: {
              name: 'suggest_price',
              arguments: JSON.stringify({
                product_cost: 150,
                shipping_fee: 55,
                packaging: 6,
                return_rate_percent: 15,
                gst_rate_percent: 5,
                target_margin_percent: 15,
              }),
            },
          },
        ]);
      if (text.includes('track') && /[a-z]{2}\d{6,}/i.test(text) && j.tools)
        return reply('', [
          {
            id: 'call_3',
            type: 'function',
            function: {
              name: 'track_parcel',
              arguments: JSON.stringify({ tracking_number: (text.match(/[a-z]{2}\d{6,}[a-z]*/i) || [''])[0] }),
            },
          },
        ]);
      reply(
        '<think>planning</think>Hello! I can help with parcels, labels and profit. ' + (j.tools ? '' : '(tools off) ')
      );
    });
  })
  .listen(parseInt(process.argv[2] || '9099', 10), () => console.log('mock llm up'));
