import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const match = html.match(/<script type="module">([\\s\\S]*?)<\\/script>/);
if (!match) throw new Error('Could not find the browser module script in index.html');
const file = resolve(tmpdir(), 'flagtone-browser-check.mjs');
writeFileSync(file, match[1]);
const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
unlinkSync(file);
if (result.status !== 0) {
  process.stderr.write(result.stderr || result.stdout);
  process.exit(result.status || 1);
}
console.log('Browser module syntax: OK');
