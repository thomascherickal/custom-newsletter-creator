/* Guards the zero-cost promise: nothing in this repository may need a payment. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { openApp, read, root, until, wait } from './app.mjs';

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

const jsFiles = () => readdirSync(new URL('js/', root)).filter(f => f.endsWith('.js'));

test('AI never runs on a subscription: every cloud provider needs an API key, and no plan hook exists', async () => {
  for (const f of jsFiles()) assert.doesNotMatch(read('js/' + f), /claude-artifact|sampleFn|use\(\s*['"]sample['"]|claude\.complete|cost: 'plan'/, f);
  const a = await openApp();
  for (const p of a.NL.aiProviders) assert.ok(p.key || ['ollama', 'lmstudio'].includes(p.id), p.id + ' must need an API key');
  a.close();
});

test('there is no copy-and-paste AI mode and no browser built-in AI', async () => {
  for (const f of jsFiles()) {
    const src = read('js/' + f);
    assert.doesNotMatch(src, /LanguageModel|window\.ai\b|manualHandler/, f);
    /* data.js still holds an unused copy of the old provider table, replaced at load by js/integrations.js. */
    if (f !== 'data.js') assert.doesNotMatch(src, /id: 'manual'|id: 'chrome'/, f);
    assert.doesNotMatch(src, /paste (it|the brief|this prompt)? ?into (Claude|ChatGPT|Gemini)|Copy this prompt into/i, f);
  }
  const a = await openApp();
  assert.ok(!a.NL.aiProviders.some(p => ['manual', 'chrome'].includes(p.id)));
  assert.ok(!a.NL.keySlots.some(p => ['manual', 'chrome'].includes(p.id)));
  a.close();
});

test('no request carries a subscription, passthrough or OAuth header: API keys only', async () => {
  for (const f of jsFiles().filter(f => read('js/' + f).includes('fetch('))) assert.doesNotMatch(read('js/' + f), /passthrough|x-openrouter-subscription|oauth/i, f);
  const a = await openApp(), sent = [];
  a.w.fetch = async (url, o = {}) => { sent.push({ url: String(url), headers: o.headers || {} }); const body = JSON.stringify({ choices: [{ message: { content: 'OK' } }], content: [{ text: 'OK' }], candidates: [{ content: { parts: [{ text: 'OK' }] } }] }); return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) }; };
  const keys = { openrouter: { key: 'or-key' }, anthropic: { key: 'an-key' }, gemini: { key: 'ge-key' }, groq: { key: 'gr-key' } };
  for (const ai of [{ provider: 'auto', model: 'openai/gpt-4o-mini' }, { provider: 'auto', model: 'anthropic/claude-sonnet-4.5' }, { provider: 'auto', model: 'google/gemini-2.5-flash' }, { provider: 'groq', model: 'llama' }]) {
    await a.NL.ai.call(a.NL.ai.routeWith(ai, keys), 'hi');
  }
  for (const r of sent) {
    const names = Object.keys(r.headers).map(k => k.toLowerCase());
    assert.ok(names.some(k => ['authorization', 'x-api-key', 'x-goog-api-key'].includes(k)), r.url + ' sends an API key');
    assert.ok(!names.some(k => /subscription|passthrough|cookie/.test(k)), r.url);
    if (r.headers.authorization) assert.match(r.headers.authorization, /^Bearer (or|gr)-key$/);
    assert.doesNotMatch(r.url, /[?&]key=/, 'the key is never in a URL');
  }
  assert.equal(sent.length, 4); a.close();
});

test('API keys are never written to localStorage, project files or backups', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  await a.NL.keys.set('openrouter', { key: 'sk-or-v1-NEVERLEAK1' }); await a.NL.keys.set('kit', { key: 'kit_NEVERLEAK2' });
  a.fill('[data-bind="meta.name"]', 'Keyed'); await wait(600);
  const files = []; a.NL.cap.downloads = { save: async ({ filename, data }) => { files.push({ filename, text: await data.text() }); } };
  for (let i = 1; i < 6; i++) a.act('next');
  a.click('[data-act=tab5][data-v=ai]'); a.act('dlJson'); a.act('dlHandoff'); a.act('dlBrief'); a.act('openAccount'); a.click(await until(() => a.$('[data-mbtn=backup]'), 'account panel'));
  await until(() => files.length >= 4, 'downloads');
  const leak = /NEVERLEAK/;
  for (const f of files) assert.doesNotMatch(f.text, leak, f.filename);
  const project = JSON.parse(files.find(f => /project\.json$/.test(f.filename)).text);
  assert.ok(!('apiKey' in project.kit) && !('apiKey' in project.ai), 'project file has no key fields');
  const backup = files.find(f => /backup/.test(f.filename));
  assert.doesNotMatch(JSON.stringify(await a.NL.vault.unseal(JSON.parse(backup.text), async () => null)), leak, 'backup contents');
  assert.doesNotMatch(JSON.stringify(a.local()), leak, 'localStorage');
  assert.doesNotMatch(a.w.sessionStorage.length ? JSON.stringify(Object.keys(a.w.sessionStorage).map(k => a.w.sessionStorage.getItem(k))) : '', leak, 'sessionStorage');
  for (let n = 1; n <= 6; n++) assert.doesNotMatch(JSON.stringify(await a.NL.vault.readJSON('store/stage-' + n + '.json')), leak, 'stage file ' + n);
  assert.doesNotMatch(JSON.stringify(a.NL.webhookPayload(a.NL.sampleState(), '<p>x</p>')), leak, 'webhook payload');
  assert.equal((await a.NL.vault.readJSON('keys.json')).kit.key, 'kit_NEVERLEAK2', 'the key store keeps it');
  assert.deepEqual(a.errors, []); a.close();
});

test('a draft saved with copy and paste, Chrome AI or the old built-in Claude must pick a model again', async () => {
  for (const old of ['claude-artifact', 'manual', 'chrome']) {
    const a = await openApp(); await a.signUp(); await a.ready();
    const f = await a.NL.vault.readJSON('store/stage-6.json'); f.ai = { provider: old, model: 'x', apiKey: '' }; await a.NL.vault.writeJSON('store/stage-6.json', f);
    await a.NL.auth.lock(); await a.NL.vault.writeJSON('store/stage-6.json', f);
    const b = await openApp({ idb: a.idb, local: a.local() }); await b.signIn(); await b.continueDraft(); await wait(400);
    const ai = (await b.NL.vault.readJSON('store/stage-6.json')).ai;
    assert.equal(ai.provider, 'auto', old); assert.equal(ai.model, '', old);
    assert.deepEqual(b.errors, []); a.close(); b.close();
  }
});
