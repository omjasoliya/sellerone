process.env.LLM_BASE_URL = 'http://localhost:9099/v1';
process.env.TOKENHARBOR_API_KEY = process.env.KEY || 'test-key';
const { runAgent, findIds } = require('../api/_lib/agent');
const ask = (t, hist = []) => runAgent([...hist, { role: 'user', content: t }]);
(async () => {
  console.log(
    '1 findIds:',
    findIds('track SF4577197784FPL and cp123456789in and 149085812629081, also vl0081971334243 and abc')
  );
  let r = await ask('Please track SF4577197784FPL');
  console.log(
    '2 tracking ->',
    r.reply,
    '| cards:',
    r.cards.map(c => `${c.courier}:${c.status}:${c.events.length}ev`)
  );
  r = await ask('is CP123456789IN delivered?');
  console.log('3 india post ->', r.reply.split('\n')[0], '| cards', r.cards.length);
  r = await ask('track VL0081971334243');
  console.log('4 not found ->', r.reply.split('\n')[0], '| card found:', r.cards[0].found);
  r = await ask('My product cost 150, selling price 249, shipping 55, returns 15%. What is my profit?');
  console.log('5 profit tool ->', r.reply);
  r = await ask('What is the price for a 15% margin?');
  console.log('6 price tool ->', r.reply);
  r = await ask('profit if selling price 249');
  console.log('7 missing info ->', r.reply);
  r = await ask('hello there');
  console.log('8 plain chat ->', JSON.stringify(r.reply));
  r = await ask('trigger-notools hello');
  console.log('9 model without tools ->', JSON.stringify(r.reply));
  for (const t of ['trigger-error x']) {
    try {
      await ask(t);
    } catch (e) {
      console.log('10 provider error ->', e.code);
    }
  }
  try {
    await runAgent([{ role: 'assistant', content: 'hi' }]);
  } catch (e) {
    console.log('11 bad history ->', e.code);
  }
  process.env.TOKENHARBOR_API_KEY = '';
  delete process.env.LLM_API_KEY;
  try {
    await ask('hello');
  } catch (e) {
    console.log('12 no key ->', e.code);
  }
})().catch(e => {
  console.error('FAIL', e);
  process.exit(1);
});
