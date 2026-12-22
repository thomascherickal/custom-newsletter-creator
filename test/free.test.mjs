/* Guards the zero-cost promise: nothing in this repository may need a payment. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { read, root } from './app.mjs';

test('workflows use only standard GitHub runners, which are free for public repositories', () => {
  const dir = '.github/workflows/'; const files = readdirSync(new URL(dir, root)); assert.ok(files.length);
  for (const f of files) {
    const y = read(dir + f), runners = [...y.matchAll(/runs-on:\s*(.+)/g)].map(m => m[1].trim()); assert.ok(runners.length);
    for (const r of runners) assert.match(r, /^(ubuntu|windows|macos)-(latest|\d+(\.\d+)?)$/, f + ' uses ' + r);
    assert.doesNotMatch(y, /secrets\./, f + ' must not need a paid key');
  }
});

test('the app loads nothing from other sites, takes no payments and has no app dependencies', () => {
  const html = read('index.html');
  assert.deepEqual([...html.matchAll(/<(?:script|link|img)[^>]+(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1]), []);
  assert.doesNotMatch(read('css/app.css') + read('css/themes.css'), /url\(\s*['"]?https?:/);
  for (const f of readdirSync(new URL('js/', root))) assert.doesNotMatch(read('js/' + f), /js\.stripe|paypal\.com\/sdk|checkout\.razorpay|licen[cs]e ?key/i, f);
  assert.equal(JSON.parse(read('package.json')).dependencies, undefined);
});

test('every file is in the offline list, and every listed file exists', () => {
  const list = [...read('sw.js').matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
  for (const f of new Set(list)) assert.ok(existsSync(new URL(f, root)), f);
  const used = [...read('index.html').matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1]).concat([...read('css/themes.css').matchAll(/url\(\.\.\/([^)]+)\)/g)].map(m => m[1]));
  for (const f of used) assert.ok(list.includes(f), f + ' is missing from sw.js');
});

test('no password, hash or key is stored in the source', () => {
  for (const f of readdirSync(new URL('js/', root))) assert.doesNotMatch(read('js/' + f), /\b[0-9a-f]{64}\b/, f);
});
