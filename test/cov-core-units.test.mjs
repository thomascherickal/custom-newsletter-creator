/* Pure helpers, stand-alone script loading and the service worker, each run in a small fake context. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { read, root } from './app.mjs';

/* The script runs under its own absolute path, so coverage counts it. */
function run(file, sandbox = {}) {
  if (!sandbox.window) sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  new vm.Script(read(file), { filename: fileURLToPath(new URL(file, root)) }).runInContext(ctx);
  return ctx;
}
const plain = v => JSON.parse(JSON.stringify(v));

test('each script creates its namespace when loaded alone, and keeps an existing one', () => {
  for (const f of ['appearance', 'catalog', 'data', 'legacy', 'library', 'palette', 'themestrip']) {
    assert.equal(typeof run('js/' + f + '.js').NL, 'object', f);
    const ext = [], ui = { kept: true }, NL = { ext, ui, ...(f === 'catalog' ? {} : { keep: 1 }) };
    const c = run('js/' + f + '.js', { NL });
    assert.equal(c.NL, NL, f); assert.equal(c.NL.ext, ext, f); assert.equal(c.NL.ui.kept, true, f);
  }
});

test('slug falls back to "newsletter" and local dates are zero padded', () => {
  const { NL } = run('js/data.js');
  assert.equal(NL.slug('My  Great Issue!'), 'my-great-issue');
  assert.equal(NL.slug(''), 'newsletter');
  assert.equal(NL.slug('!!!'), 'newsletter');
  assert.equal(NL.localDate(new Date(2026, 0, 5)), '2026-01-05');
});

test('topic lookup ignores case and space, and unknown names have no group or sections', () => {
  const { NL } = run('js/data.js'); run('js/catalog.js', { window: { NL }, NL });
  assert.equal(NL.groupOf('  python '), 'Programming Languages');
  assert.equal(NL.groupOf('Nothing Here'), '');
  assert.equal(NL.categoryOf(undefined), undefined);
  assert.deepEqual(plain(NL.starterSubs('Nothing Here')), []);
});

test('adult topics are refused, including disguised spellings', () => {
  const { NL } = run('js/catalog.js');
  for (const bad of ['Porn weekly', 'adult content', 'P o r n h u b', 'n.s.f.w', 'Rule 34']) assert.equal(NL.isNsfwTopic(bad), true, bad);
  for (const ok of ['Gardening', 'Sussex news', '', '   ', null, undefined]) assert.equal(NL.isNsfwTopic(ok), false, String(ok));
});

test('colour maths accepts short and malformed hex', () => {
  const { NL } = run('js/appearance.js');
  assert.equal(NL.colorMix('#000', '#fff', 0.5), '#808080');
  assert.equal(NL.colorMix('zzzzzz', '#ffffff', 0), '#000000');
  assert.equal(NL.saturate('zzzzzz', 1), '#000000');
  assert.equal(NL.appTheme('missing').id, 'professional');
});

test('own colours default the background per scheme, and a mid grey keeps white text readable', () => {
  const set = {}, removed = [];
  const c = run('js/appearance.js', {
    document: { documentElement: { style: { removeProperty: k => removed.push(k), setProperty: (k, v) => { set[k] = v; } } }, querySelector: () => null },
    getComputedStyle: () => ({ getPropertyValue: () => '' })
  });
  const { NL } = c;
  NL.contrast = (a, b) => { const x = NL.luma(a), y = NL.luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const colours = { primary: '#4ea3ff', secondary: '#3fd3bd', success: '#7ccf73', link: '#ffc857' };
  NL.applyAppColors(colours, 'light');
  assert.equal(set['--bg'], '#e4e5e9'); assert.equal(set['color-scheme'], 'light');
  NL.applyAppColors(colours, 'dark');
  assert.equal(set['--bg'], '#000000'); assert.equal(set['color-scheme'], 'dark');
  /* #767676: black reads worse than white, so panels are pulled all the way back to the background */
  NL.applyAppColors({ ...colours, darkBg: '#757575' }, 'dark');
  assert.ok(set['--panel'] >= '#757575' && set['--panel'] <= '#777777', set['--panel']);
  assert.ok(NL.contrast(set['--panel'], '#ffffff') >= 4.5);
  for (const k of Object.keys(set)) delete set[k];
  removed.length = 0;
  NL.applyAppColors(null, 'dark');
  assert.deepEqual(set, {}); assert.ok(removed.includes('--bg'));
});

test('header height follows a sticky header, and is zero when it scrolls away', () => {
  const top = { offsetHeight: 92 }, seen = {};
  let position = 'sticky', resize, watched;
  run('js/appearance.js', {
    document: { querySelector: () => top, documentElement: { style: { setProperty: (k, v) => { seen[k] = v; } } } },
    getComputedStyle: () => ({ position }),
    ResizeObserver: class { constructor(fn) { resize = fn; } observe(el) { watched = el; } }
  });
  assert.equal(watched, top);
  resize(); assert.equal(seen['--top-h'], '92px');
  position = 'static'; resize(); assert.equal(seen['--top-h'], '0px');
  run('js/appearance.js', { document: { querySelector: () => top } }); // no ResizeObserver: nothing happens
});

test('the fold button is added once, and not at all without a stage', () => {
  const clicks = [];
  const c = run('js/appearance.js', { document: { addEventListener: (t, fn) => clicks.push(fn), getElementById: () => null, querySelector: () => null } });
  c.NL.ext[1]();
  assert.equal(clicks.length, 1);
  clicks[0]({ target: {} }); // a target with no closest() is ignored
});

/* ---- service worker ---- */
function worker() {
  const on = {}, stores = new Map(), fetched = [], done = { skipped: 0, claimed: 0 };
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return { addAll: async list => list.forEach(k => m.set(k, new Response('shell ' + k))), put: async (k, v) => { m.set(k, v); } };
  };
  const net = { reply: async () => new Response('fresh') };
  const caches = {
    open, keys: async () => [...stores.keys()], delete: async k => stores.delete(k),
    match: async k => { for (const m of stores.values()) if (m.has(k)) return m.get(k).clone(); }
  };
  const self = { addEventListener: (t, fn) => { on[t] = fn; }, skipWaiting: async () => { done.skipped++; }, clients: { claim: async () => { done.claimed++; } } };
  run('sw.js', { self, caches, URL, Response, location: { origin: 'https://app.test' }, fetch: k => { fetched.push(k); return net.reply(k); } });
  const fire = async (type, extra = {}) => {
    const waits = []; let response;
    on[type]({ ...extra, waitUntil: p => waits.push(p), respondWith: p => { response = p; } });
    const res = await response;
    await Promise.all(waits);
    return { res, waits: waits.length, handled: response !== undefined };
  };
  const get = (url, mode = 'cors', method = 'GET') => fire('fetch', { request: { url, mode, method } });
  return { stores, fetched, done, net, fire, get };
}
const tick = () => new Promise(r => setTimeout(r, 10));

test('service worker: install caches the shell and activate drops only its own old caches', async () => {
  const w = worker();
  w.stores.set('cnc-v1', new Map()); w.stores.set('someone-else', new Map());
  await w.fire('install');
  const current = [...w.stores.keys()].find(k => k !== 'cnc-v1' && k !== 'someone-else');
  assert.ok(w.stores.get(current).has('./index.html')); assert.equal(w.done.skipped, 1);
  await w.fire('activate');
  assert.deepEqual([...w.stores.keys()].sort(), [current, 'someone-else'].sort()); assert.equal(w.done.claimed, 1);
});

test('service worker: other methods and other sites are left to the network', async () => {
  const w = worker();
  assert.equal((await w.get('https://app.test/js/app.js', 'cors', 'POST')).handled, false);
  assert.equal((await w.get('https://api.kit.com/v4/broadcasts')).handled, false);
  assert.deepEqual(w.fetched, []);
});

test('service worker: a miss is fetched and cached; the next request is served from cache and refreshed', async () => {
  const w = worker(), url = 'https://app.test/js/app.js';
  const first = await w.get(url + '?v=2');
  assert.equal(await first.res.text(), 'fresh'); assert.equal(first.waits, 0); await tick();
  w.net.reply = async () => new Response('newer');
  const second = await w.get(url);
  assert.equal(await second.res.text(), 'fresh'); assert.equal(second.waits, 1); await tick();
  assert.equal(await (await w.get(url)).res.text(), 'newer');
  assert.deepEqual(w.fetched, [url, url, url]);
});

test('service worker: pages use the plain shell address, so shared text is never cached', async () => {
  const w = worker();
  await w.get('https://app.test/?title=private', 'navigate'); await tick();
  assert.deepEqual(w.fetched, ['./index.html']);
  assert.deepEqual([...[...w.stores.values()][0].keys()], ['./index.html']);
});

test('service worker: error replies are not cached, and offline falls back to the cache or an error', async () => {
  const w = worker(), url = 'https://app.test/a.css';
  w.net.reply = async () => new Response('gone', { status: 404 });
  assert.equal((await w.get(url)).res.status, 404); await tick();
  assert.equal(w.stores.size, 0);
  w.net.reply = async () => { throw new TypeError('offline'); };
  assert.equal((await w.get(url)).res.type, 'error');
  await w.fire('install');
  const cached = await w.get('https://app.test/x', 'navigate');
  assert.match(await cached.res.text(), /shell \.\/index\.html/);
});

test('a loud background turns off the frost\'s colour boost, and an unreadable one gets a flat gradient', () => {
  const set = {}, vars = {};
  const { NL } = run('js/appearance.js', {
    document: { documentElement: { style: { removeProperty: k => delete set[k], setProperty: (k, v) => { set[k] = v; } } }, querySelector: () => null },
    getComputedStyle: () => ({ getPropertyValue: k => vars[k] || '' })
  });
  NL.contrast = (a, b) => { const x = NL.luma(a), y = NL.luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const colours = { primary: '#4ea3ff', secondary: '#3fd3bd', success: '#7ccf73', link: '#ffc857', darkBg: '#000080' };
  Object.assign(vars, { '--glass': '0.62', '--sat': '1.5' });
  NL.applyAppColors(colours, 'dark');
  assert.equal(set['--sat'], '1');
  /* text the same colour as the background can never read, so every stop is just the background */
  const same = Object.fromEntries(['--bg', '--panel', '--panel2', '--edge', '--ink', '--mute', '--cyan', '--mag', '--lime', '--gold', '--warn', '--bad'].map(k => [k, '#222222']));
  assert.deepEqual(plain(NL.glassStops(same, ['#ff0000', '#00ff00'], 0.6, 1.5)), { stops: ['#222222', '#222222'], sat: 1 });
});
