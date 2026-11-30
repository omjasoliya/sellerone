/* Syntax-checks every JavaScript file we write (not vendor/ or generated output). */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const roots = ['site', 'shared', 'api', 'tests'];
const files = [];
const walk = dir => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'vendor') walk(p);
    } else if (p.endsWith('.js') && p !== path.join('site', 'app.js')) files.push(p);
  }
};
roots.forEach(r => fs.existsSync(r) && walk(r));

let bad = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    bad++;
    console.error('SYNTAX ERROR in ' + f + '\n' + e.stderr);
  }
}
console.log(files.length + ' files checked, ' + bad + ' with errors');
process.exit(bad ? 1 : 0);
