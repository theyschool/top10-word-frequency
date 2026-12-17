// Checks main.ts against a naive reference on randomized corpora and edges.
// Usage: node test.mjs
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'top10-'));
const inDir = path.join(tmp, 'in'), outDir = path.join(tmp, 'out');
fs.mkdirSync(inDir); fs.mkdirSync(outDir);

function run(input) {
  fs.writeFileSync(path.join(inDir, 't.in'), input);
  const t0 = performance.now();
  execFileSync('node', [path.join(here, 'main.ts')], {
    env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir },
  });
  return [fs.readFileSync(path.join(outDir, 't.out'), 'utf8'),
    performance.now() - t0];
}
function naive(s) {
  const m = new Map();
  for (const w of s.match(/[a-z]+/g) || []) m.set(w, (m.get(w) || 0) + 1);
  const rows = [...m]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 10).map(([w, c]) => w + ' ' + c);
  return rows.length ? rows.join('\n') + '\n' : '';
}

let fails = 0;
let seed = 12345;
const rnd = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const seps = [' ', '  ', '\t', '\n', '\r\n', '\r', ' \t \n '];
for (let trial = 0; trial < 60; trial++) {
  const vocab = [];
  const nv = [1, 2, 7, 10, 11, 50, 500, 5000][trial % 8];
  for (let i = 0; i < nv; i++) {
    let w = '';
    const l = 1 + (rnd() * 14 | 0);
    for (let j = 0; j < l; j++) w += String.fromCharCode(97 + (rnd() * 4 | 0));
    vocab.push(w);
  }
  if (trial % 3 === 0) {
    vocab.push('constructor', 'ab', 'aba', 'abb', 'b',
      'a'.repeat(3000), 'a'.repeat(2999) + 'b',
      'a'.repeat(1500), 'a'.repeat(1501));
  }
  let s = rnd() < 0.5 ? '' : ' \t\n';
  const nw = 1 + (rnd() * 3000 | 0);
  for (let i = 0; i < nw; i++) {
    s += vocab[rnd() * vocab.length | 0];
    if (i < nw - 1 || rnd() < 0.5) s += seps[rnd() * seps.length | 0];
  }
  const [got] = run(s);
  if (got !== naive(s)) { fails++; console.log('random FAIL', trial); }
}
for (const s of ['', '   \t\r\n', 'zzz', 'b a b a c',
  'ten '.repeat(10) + 'nine '.repeat(9) + 'a a a a']) {
  const [got] = run(s);
  if (got !== naive(s)) { fails++; console.log('edge FAIL', JSON.stringify(s)); }
}
const big = 'the quick brown fox jumps over the lazy dog constructor '
  .repeat(70000);
const [gotBig, ms] = run(big);
if (gotBig !== naive(big)) { fails++; console.log('big FAIL'); }
console.log(`big input ${big.length} bytes: ${ms.toFixed(1)} ms wall ` +
  '(includes Node startup)');
console.log(fails ? `${fails} FAILURES` : 'ALL PASS');
process.exit(fails ? 1 : 0);
