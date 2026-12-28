/* Runs the assistant's own tests against a stand-in AI provider (tests/mock_llm.js). */
const { spawn } = require('child_process');
const path = require('path');

// sales-file tests need no AI stand-in: run them first
for (const f of ['insights.js', 'insights_api.js', 'listing.js', 'gst.js']) {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.log('\n' + f + ': FAILED');
    process.exit(1);
  }
}

const mock = spawn(process.execPath, [path.join(__dirname, 'mock_llm.js')], { stdio: 'ignore' });
setTimeout(() => {
  const t = spawn(process.execPath, [path.join(__dirname, 'agent_test.js')], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  t.stdout.on('data', d => {
    out += d;
    process.stdout.write(d);
  });
  t.on('exit', code => {
    mock.kill();
    const failed = code !== 0 || /\bFAIL\b/.test(out);
    console.log(failed ? '\nagent tests: FAILED' : '\nagent tests: passed');
    process.exit(failed ? 1 : 0);
  });
}, 600);
