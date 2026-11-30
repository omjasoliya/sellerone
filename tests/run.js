/* Runs the assistant's own tests against a stand-in AI provider (tests/mock_llm.js). */
const { spawn } = require('child_process');
const path = require('path');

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
