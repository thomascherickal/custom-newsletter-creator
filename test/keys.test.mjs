/* API keys only: the OpenRouter model list, routing, the vault key store and the Kit API key section. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, read, until, wait } from './app.mjs';

const reply = (data, status = 200) => { const body = typeof data === 'string' ? data : JSON.stringify(data); return { ok: status < 400, status, statusText: String(status), text: async () => body, json: async () => JSON.parse(body) }; };
/* openrouter.ai is unreachable (as inside claude.ai or offline); the bundled file is served from disk. */
function offline(a, extra) {
  const calls = [];
  a.w.fetch = async (url, o = {}) => {
    url = String(url); calls.push({ url, o });
    if (extra) { const r = await extra(url, o); if (r) return r; }
    if (url.startsWith('https://openrouter.ai/')) throw new TypeError('Failed to fetch');
    if (url === 'data/openrouter-models.json') return reply(read('data/openrouter-models.json'));
    throw new TypeError('Failed to fetch ' + url);
  };
  return calls;
}
const start = async () => { const a = await openApp(); await a.signUp(); await a.ready(); return a; };

test('the bundled model list is small, sorted by vendor, and priced per million tokens', () => {
  const raw = read('data/openrouter-models.json'), j = JSON.parse(raw);
  assert.ok(Buffer.byteLength(raw) < 120 * 1024, 'under 120 KB');
  assert.ok(j.models.length >= 400);
  for (const m of j.models) assert.deepEqual(Object.keys(m), ['id', 'name', 'context_length', 'prompt', 'completion']);
  const v = j.models.map(m => m.id.split('/')[0].replace(/^~/, '').toLowerCase());
  assert.deepEqual(v, [...v].sort((a, b) => a.localeCompare(b)));
  assert.ok(j.models.some(m => m.prompt === 0 && m.completion === 0), 'has free models');
  assert.ok(j.models.every(m => m.prompt === null || (m.prompt >= 0 && m.prompt < 1000)), 'per million, not per token');
});

test('the model list falls back to the bundled copy when OpenRouter cannot be reached, grouped by vendor', async () => {
  const a = await openApp(), calls = offline(a), M = a.NL.models;
  const d = await M.load();
  assert.equal(d.source, 'bundled'); assert.ok(d.error); assert.equal(d.models.length, JSON.parse(read('data/openrouter-models.json')).models.length);
  assert.ok(calls.some(c => c.url === M.LIVE) && calls.some(c => c.url === M.BUNDLED));
  const groups = M.group(d.models), names = groups.map(g => g.vendor);
  assert.equal(new Set(names).size, names.length, 'one group per vendor');
  const anth = groups.find(g => g.vendor === 'anthropic');
  assert.ok(anth.models.some(m => m.id.startsWith('~anthropic/')), '~vendor ids join their vendor');
  assert.equal(M.vendorOf('~google/gemini-flash-latest'), 'google');
  assert.ok(M.search(d.models, 'kimi').every(m => /kimi/i.test(m.id + m.name)));
  assert.ok(M.search(d.models, '', true).every(M.isFree));
  a.close();
});

test('a live list is converted, cached with its time, and used from the cache next time', async () => {
  const a = await openApp(), live = { data: [
    { id: 'zeta/model-b', name: 'Zeta: B', context_length: 8000, pricing: { prompt: '0.000002', completion: '0.000008' } },
    { id: 'alpha/model-a', name: 'Alpha: A <b>', context_length: 128000, pricing: { prompt: '0', completion: '0' } },
    { id: 'openrouter/auto', name: 'Auto Router', context_length: 2000000, pricing: { prompt: '-1', completion: '-1' } }
  ] };
  offline(a, url => (url === a.NL.models.LIVE ? reply(live) : null));
  const d = await a.NL.models.load();
  assert.equal(d.source, 'live');
  assert.deepEqual(d.models.map(m => m.id), ['alpha/model-a', 'openrouter/auto', 'zeta/model-b']);
  assert.deepEqual([d.models[2].prompt, d.models[2].completion], [2, 8]);
  assert.equal(d.models[1].prompt, null, 'a price that varies');
  const cached = JSON.parse(a.local()['cnc-models-v1']); assert.equal(cached.models.length, 3); assert.ok(Date.parse(cached.savedAt));
  const b = await openApp({ local: a.local() }), calls = offline(b);
  const c = await b.NL.models.load(); assert.equal(c.source, 'cache'); assert.equal(c.models.length, 3); assert.equal(calls.length, 0);
  const r = await b.NL.models.load({ refresh: true }); assert.equal(r.source, 'cache'); assert.ok(r.error, 'refresh tried OpenRouter, kept the saved copy');
  a.close(); b.close();
});

test('routing: direct with a vendor key, otherwise OpenRouter, otherwise nothing is called', async () => {
  const a = await openApp(), R = (ai, keys) => a.NL.ai.routeWith(ai, keys);
  const or = { openrouter: { key: 'or' } };
  assert.match(R({ provider: 'auto', model: '' }, or).reason, /Choose a model/);
  const none = R({ provider: 'auto', model: 'openai/gpt-4o-mini' }, {});
  assert.equal(none.ok, false); assert.equal(none.need, 'openrouter'); assert.match(none.reason, /Add an API key/); assert.match(none.reason, /OpenAI key/);
  let r = R({ provider: 'auto', model: 'openai/gpt-4o-mini' }, or);
  assert.deepEqual([r.provider, r.model, r.label, r.key], ['openrouter', 'openai/gpt-4o-mini', 'via OpenRouter', 'or']);
  r = R({ provider: 'auto', model: 'openai/gpt-4o-mini' }, { ...or, openai: { key: 'oa' } });
  assert.deepEqual([r.provider, r.model, r.label, r.base], ['openai', 'gpt-4o-mini', 'direct to OpenAI', 'https://api.openai.com/v1']);
  r = R({ provider: 'auto', model: 'openai/gpt-4o-mini', via: 'openrouter' }, { ...or, openai: { key: 'oa' } }); assert.equal(r.provider, 'openrouter');
  r = R({ provider: 'auto', model: 'anthropic/claude-sonnet-4.5' }, { anthropic: { key: 'an' } }); assert.deepEqual([r.provider, r.model, r.kind], ['anthropic', 'claude-sonnet-4-5', 'anthropic']);
  r = R({ provider: 'auto', model: 'google/gemini-2.5-flash' }, { gemini: { key: 'ge' } }); assert.deepEqual([r.provider, r.model, r.label], ['gemini', 'gemini-2.5-flash', 'direct to Google Gemini']);
  for (const [model, keys] of [['x-ai/grok-4', { xai: { key: 'x' } }], ['mistralai/mistral-large', { mistral: { key: 'm' } }], ['deepseek/deepseek-chat', { deepseek: { key: 'd' } }]]) assert.match(R({ provider: 'auto', model }, keys).label, /^direct to /, model);
  assert.equal(R({ provider: 'auto', model: '~anthropic/claude-sonnet-latest' }, { anthropic: { key: 'an' } }).ok, false, 'aliases only exist on OpenRouter');
  assert.equal(R({ provider: 'auto', model: 'openai/gpt-oss-20b:free' }, { ...or, openai: { key: 'oa' } }).provider, 'openrouter', 'variants only exist on OpenRouter');
  assert.equal(R({ provider: 'groq', model: 'llama-3.3-70b-versatile' }, or).need, 'groq');
  r = R({ provider: 'groq', model: 'llama-3.3-70b-versatile' }, { groq: { key: 'g' } }); assert.deepEqual([r.label, r.base], ['direct to Groq', 'https://api.groq.com/openai/v1']);
  r = R({ provider: 'ollama', model: 'llama3.1' }, {}); assert.ok(r.ok); assert.equal(r.key, ''); assert.match(r.label, /on your computer/);
  assert.equal(R({ provider: 'custom', model: 'm' }, { custom: { key: 'c' } }).ok, false, 'custom needs a base URL');
  r = R({ provider: 'custom', model: 'm' }, { custom: { key: 'c', base: 'https://llm.example.com/v1/' } }); assert.equal(r.base, 'https://llm.example.com/v1');
  let called = 0; a.w.fetch = async () => { called++; return reply({}); };
  await assert.rejects(a.NL.ai.complete('hi', { provider: 'auto', model: 'openai/gpt-4o-mini' }), /Add an API key/);
  assert.equal(called, 0, 'no key, no request'); a.close();
});

test('AI settings lists every model by vendor, escapes names, and shows the route as soon as one is picked', async () => {
  const a = await start();
  offline(a, url => (url === a.NL.models.LIVE ? reply({ data: [
    { id: 'evil/x', name: 'Evil: <img src=x onerror="window.pwned=1">', context_length: 1000, pricing: { prompt: '0', completion: '0' } },
    { id: 'openai/gpt-4o-mini', name: 'OpenAI: GPT-4o-mini', context_length: 128000, pricing: { prompt: '0.00000015', completion: '0.0000006' } }
  ] }) : null));
  a.act('next'); a.act('next'); a.act('next'); a.act('next'); a.act('next');
  a.click('[data-act=tab5][data-v=ai]'); a.click('[data-act=openAi]');
  await until(() => a.$$('#aiModels .model').length === 2, 'model rows');
  assert.equal(a.$('#aiModels img'), null); assert.equal(a.w.pwned, undefined);
  assert.match(a.$('[data-model="evil/x"]').textContent, /<img src=x/);
  assert.ok(a.$('[data-model="evil/x"] .badge')); assert.match(a.$('[data-model="openai/gpt-4o-mini"]').textContent, /128K context.*\$0\.15 in \/ \$0\.6 out per million tokens/);
  assert.deepEqual(a.$$('.mgroup').map(g => g.dataset.vendor), ['evil', 'openai']);
  a.click('[data-model="openai/gpt-4o-mini"]');
  assert.match(a.$('#aiRoute').textContent, /Add an API key/);
  assert.equal(a.$('[data-model="openai/gpt-4o-mini"]').getAttribute('aria-pressed'), 'true');
  await a.NL.keys.set('openrouter', { key: 'sk-or-1' }); a.click('[data-model="openai/gpt-4o-mini"]');
  assert.match(a.$('#aiRoute').textContent, /via OpenRouter/);
  await a.NL.keys.set('openai', { key: 'sk-oa-1' }); a.click('[data-model="openai/gpt-4o-mini"]');
  assert.match(a.$('#aiRoute').textContent, /direct to OpenAI/);
  const find = a.$('#aiFind'); find.value = 'evil'; find.dispatchEvent(new a.w.Event('input', { bubbles: true }));
  assert.equal(a.$$('#aiModels .model').length, 1);
  a.click('[data-mbtn=close]'); await wait(500);
  const ai = (await a.NL.vault.readJSON('store/stage-6.json')).ai;
  assert.deepEqual([ai.provider, ai.model, ai.via], ['auto', 'openai/gpt-4o-mini', '']); assert.ok(!ai.apiKey);
  assert.match(a.$('#stage').textContent, /direct to OpenAI/);
  assert.deepEqual(a.errors, []); a.close();
});

test('an AI action with no key calls nothing and opens API keys', async () => {
  const a = await start(); let called = 0;
  offline(a, url => { if (url !== a.NL.models.LIVE && url !== a.NL.models.BUNDLED) { called++; return reply({}); } return null; });
  assert.equal((await a.NL.vault.readJSON('store/stage-6.json')).ai.model, '');
  a.act('next'); a.click('[data-act=aiTopic]');
  await until(() => a.$('.scrim'), 'a settings window'); assert.equal(a.$('.scrim h2').textContent, 'AI settings'); a.click('[data-mbtn=close]');
  a.click('[data-act=openAi]'); await until(() => a.$('#aiListInfo') && !/Loading/.test(a.$('#aiListInfo').textContent), 'list');
  a.$('#aiOwnProv').value = 'groq'; a.$('#aiOwnModel').value = 'llama-3.3-70b-versatile'; a.click('#aiOwnUse'); a.click('[data-mbtn=close]'); await wait(50);
  a.click('[data-act=aiTopic]');
  await until(() => a.$('.scrim h2') && a.$('.scrim h2').textContent === 'API keys', 'API keys');
  assert.match(a.$$('.toast.bad').at(-1).textContent, /Add an API key for Groq/);
  assert.equal(called, 0); a.close();
});

test('the API keys panel saves to the vault only, tests with the key, and removes it', async () => {
  const a = await start(), seen = [];
  offline(a, (url, o) => { seen.push({ url, h: o.headers || {} }); if (url === 'https://openrouter.ai/api/v1/key') return reply({ data: { label: 'my laptop' } }); return null; });
  a.act('next'); a.act('next'); a.act('next'); a.act('next'); a.act('next'); a.click('[data-act=tab5][data-v=ai]');
  a.click('[data-act=openKeys]'); await until(() => a.$('.scrim [data-slot=openrouter]'), 'keys panel');
  const ids = a.$$('.scrim [data-slot]').map(c => c.dataset.slot);
  assert.deepEqual(ids, ['kit', 'openrouter', 'openai', 'anthropic', 'gemini', 'mistral', 'groq', 'xai', 'deepseek', 'together', 'ollama', 'lmstudio', 'custom']);
  assert.match(a.$('.scrim .modal').textContent, /Keys never leave this device except in requests to that provider\./);
  assert.ok(a.$('.scrim [data-slot=custom] [data-keybase]') && a.$('.scrim [data-slot=ollama] [data-keybase]'));
  const card = () => a.$('.scrim [data-slot=openrouter]');
  assert.match(card().textContent, /Not set/);
  const input = card().querySelector('[data-keyin]'); assert.equal(input.type, 'password');
  card().querySelector('[data-key=show]').click(); assert.equal(input.type, 'text'); card().querySelector('[data-key=show]').click(); assert.equal(input.type, 'password');
  input.value = 'sk-or-v1-SECRET123456'; card().querySelector('[data-key=save]').click();
  await until(() => /Saved on this device/.test(card().textContent), 'saved');
  assert.match(card().textContent, /3456/); assert.doesNotMatch(card().innerHTML, /SECRET/, 'the key is not put back into the page');
  assert.equal((await a.NL.vault.readJSON('keys.json')).openrouter.key, 'sk-or-v1-SECRET123456');
  assert.doesNotMatch(JSON.stringify(a.local()), /SECRET/);
  card().querySelector('[data-key=test]').click(); await until(() => /Works/.test(card().textContent), 'tested');
  const t = seen.find(x => x.url.endsWith('/key')); assert.equal(t.h.authorization, 'Bearer sk-or-v1-SECRET123456');
  const files = []; a.NL.cap.downloads = { save: async ({ filename, data }) => { files.push({ filename, text: await data.text() }); } };
  a.click('[data-mbtn=close]'); await wait(50); a.act('dlJson'); await until(() => files.length, 'project file');
  assert.doesNotMatch(files[0].text, /SECRET/);
  a.click('[data-act=openKeys]'); await until(() => a.$('.scrim [data-slot=openrouter]'), 'keys panel');
  card().querySelector('[data-key=remove]').click(); await until(() => /Removed/.test(card().textContent), 'removed');
  assert.equal((await a.NL.vault.readJSON('keys.json')).openrouter, undefined);
  assert.deepEqual(a.errors, []); a.close();
});

test('stage 6 has its own Kit API key section, and the Kit tab uses that key', async () => {
  const a = await start(), seen = [];
  offline(a, (url, o) => {
    if (!url.startsWith('https://api.kit.com/')) return null;
    seen.push({ url, key: o.headers['X-Kit-Api-Key'] });
    if (o.headers['X-Kit-Api-Key'] !== 'kit_GOOD') return reply({ errors: ['The access token is invalid'] }, 401);
    return url.endsWith('/account') ? reply({ user: { email: 'me@example.com' }, account: { name: 'Acme Letters' } }) : reply({ tags: [{ id: 7, name: 'VIP' }] });
  });
  for (let i = 1; i < 6; i++) a.act('next');
  const card = () => a.$('#kitKeyCard');
  assert.equal(card().querySelector('h2').textContent, 'Kit API key (formerly ConvertKit)');
  assert.ok(card().compareDocumentPosition(a.$('[role=tablist]')) & a.w.Node.DOCUMENT_POSITION_FOLLOWING, 'above the shipping tabs');
  assert.equal(card().querySelector('a').href, 'https://app.kit.com/account_settings/developer_settings');
  assert.match(card().textContent, /Settings > Developer > V4 Keys/); assert.match(card().textContent, /Not set/);
  a.click('[data-act=tab5][data-v=kit]');
  assert.equal(a.$('[data-bind="kit.apiKey"]'), null); assert.equal(a.$('[data-bind="kit.remember"]'), null);
  assert.doesNotMatch(a.$('#stage').textContent, /Remember the key/);
  card().querySelector('[data-keyin]').value = 'kit_BAD'; card().querySelector('[data-key=test]').click();
  await until(() => /401/.test(card().textContent), 'refused'); assert.ok(card().querySelector('.keymsg.bad'));
  card().querySelector('[data-keyin]').value = 'kit_GOOD'; card().querySelector('[data-key=save]').click();
  await until(() => /Saved on this device/.test(card().textContent), 'saved');
  card().querySelector('[data-key=test]').click(); await until(() => /Acme Letters/.test(card().textContent), 'account name');
  assert.equal((await a.NL.vault.readJSON('keys.json')).kit.account, 'Acme Letters');
  a.act('kitTags'); await until(() => a.$('[data-act=toggleTag]'), 'tags'); assert.equal(seen.at(-1).key, 'kit_GOOD');
  await wait(400); assert.doesNotMatch(JSON.stringify(await a.NL.vault.readJSON('store/stage-6.json')), /kit_GOOD/);
  card().querySelector('[data-key=remove]').click(); await until(() => /Not set/.test(card().textContent), 'removed');
  assert.equal((await a.NL.vault.readJSON('keys.json')).kit, undefined);
  assert.deepEqual(a.errors, []); a.close();
});

test('keys saved by older versions move from the draft into the vault', async () => {
  const a = await start();
  const f = await a.NL.vault.readJSON('store/stage-6.json');
  f.kit = Object.assign(f.kit, { apiKey: 'kit_OLDKEY', remember: true }); f.ai = { provider: 'openai', model: 'gpt-4o-mini', base: 'https://api.openai.com/v1', apiKey: 'sk-OLDKEY', remember: true };
  await a.NL.auth.lock(); await a.NL.vault.writeJSON('store/stage-6.json', f);
  const b = await openApp({ idb: a.idb, local: a.local() }); await b.signIn(); await b.continueDraft(); await wait(500);
  const keys = await b.NL.vault.readJSON('keys.json');
  assert.equal(keys.kit.key, 'kit_OLDKEY'); assert.equal(keys.openai.key, 'sk-OLDKEY');
  const s6 = await b.NL.vault.readJSON('store/stage-6.json');
  assert.doesNotMatch(JSON.stringify(s6), /OLDKEY/); assert.deepEqual([s6.ai.provider, s6.ai.model], ['openai', 'gpt-4o-mini']);
  assert.equal(s6.kit.remember, undefined);
  assert.doesNotMatch(JSON.stringify(b.local()), /OLDKEY/);
  assert.deepEqual(b.errors, []); a.close(); b.close();
});
