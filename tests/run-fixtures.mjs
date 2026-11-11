// Verifies the script catches known violations, produces no noise on a clean page,
// and fails gracefully when its dependencies are missing.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(dir, '..', 'skills', 'ui-craft', 'scripts', 'ui-gates.mjs');
const run = (file, scriptPath = script) =>
  spawnSync(process.execPath, [scriptPath, pathToFileURL(path.join(dir, file)).href, '--widths', '390', '--delay', '200'], { encoding: 'utf8' });

let failed = 0;
const check = (cond, message) => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${message}`);
  if (!cond) failed += 1;
};

const bad = run('fixture-bad.html');
check(bad.status === 1, `bad page exits with 1 (got ${bad.status})`);
['B1', 'A1', 'A3', 'A5', 'A7', 'A9', 'C1', 'C2'].forEach(id => {
  check(new RegExp(`^\\| ${id} \\|`, 'm').test(bad.stdout), `bad page: ${id} caught`);
});
check(/^\| A5 \|.*#spaced-a/m.test(bad.stdout), 'bad page: undersized targets 4px apart caught (spacing exception)');

const good = run('fixture-good.html');
check(good.status === 0, `good page exits with 0 (got ${good.status})`);
check(!/\| fail \|/.test(good.stdout), 'good page: no failing gates');

// A copy of the script outside the skill folder has no node_modules to resolve
const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-gates-'));
const isolatedScript = path.join(isolated, 'ui-gates.mjs');
fs.copyFileSync(script, isolatedScript);
const missing = run('fixture-good.html', isolatedScript);
fs.rmSync(isolated, { recursive: true, force: true });
check(missing.status === 2, `missing dependencies exit with 2 (got ${missing.status})`);
check(/playwright-core is not installed/.test(missing.stderr), 'missing dependencies: install hint shown');

if (failed) {
  console.log('\n--- bad page report ---\n' + bad.stdout + bad.stderr + '\n--- good page report ---\n' + good.stdout + good.stderr + '\n--- missing dependencies ---\n' + missing.stderr);
  process.exit(1);
}
