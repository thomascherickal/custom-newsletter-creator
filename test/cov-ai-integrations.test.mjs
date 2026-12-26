/* AI over API keys, the model list, the key store and the Kit API. fetch is always stubbed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, read } from './app.mjs';

const plain = v => JSON.parse(JSON.stringify(v));
const reply = (data, status = 200, statusText = 'Status ' + status) => { const body = typeof data === 'string' ? data : JSON.stringify(data); return { ok: status < 400, status, statusText, text: async () => body, json: async () => JSON.parse(body) }; };
/* Records each request and answers with whatever fn returns. */
function stub(a, fn) { const calls = []; a.w.fetch = async (url, o = {}) => { calls.push({ url: String(url), o, body: o.body && JSON.parse(o.body) }); return fn(String(url), o); }; return calls; }
const start = async () => { const a = await openApp(); await a.signUp(); await a.ready(); return a; };

test('the key store drops empty fields and empty entries, masks keys, and is empty when signed out', async () => {
  const signedOut = await openApp();
  assert.deepEqual(plain(await signedOut.NL.keys.load()), {});
  assert.equal(await signedOut.NL.keys.absorb({ kit: { apiKey: 'k' } }), 0, 'nowhere to move a key to');
  signedOut.close();
  const a = await start(), K = a.NL.keys;
  assert.deepEqual(plain(await K.set('groq', { key: 'g', base: '' })), { key: 'g' });
  assert.equal(K.has('groq'), true);
  assert.equal(await K.set('groq', { key: null }), null);
  assert.equal(K.get('groq'), null); assert.equal(K.key('groq'), '');
  assert.equal(K.mask(''), ''); assert.equal(K.mask('abcdef'), '\u2022\u2022\u2022\u2022cdef');
  assert.equal(await K.absorb(null), 0); assert.equal(await K.absorb({}), 0);
  assert.equal(await K.absorb({ ai: { provider: 'ollama', base: a.NL.keySlot('ollama').base } }), 0, 'the default local address is not worth keeping');
  assert.equal(await K.absorb({ ai: { provider: 'custom', base: ' https://llm.example.com/v1 ' } }), 1);
  assert.equal(K.get('custom').base, 'https://llm.example.com/v1');
  assert.equal(await K.absorb({ ai: { provider: 'lmstudio', base: 'http://box:1/v1' } }), 1);
  await K.remove('custom'); assert.equal(K.get('custom'), null);
  a.close();
});

test('testing a key sends one authorised request and describes what came back', async () => {
  const a = await start(), K = a.NL.keys;
  let answer = {};
  const calls = stub(a, () => reply(answer));
  await assert.rejects(K.test('nope'), /Unknown provider/);
  await assert.rejects(K.test('custom'), /base URL first/);
  await assert.rejects(K.test('openai'), /Add an API key for OpenAI/);
  assert.equal(calls.length, 0);
  answer = { data: [1, 2] }; assert.equal((await K.test('openai', { key: 'sk' })).info, '2 models available');
  assert.equal(calls.at(-1).url, 'https://api.openai.com/v1/models'); assert.equal(calls.at(-1).o.headers.authorization, 'Bearer sk');
  answer = { models: [1] }; assert.equal((await K.test('gemini', { key: 'g' })).info, '1 models available');
  assert.equal(calls.at(-1).o.headers['x-goog-api-key'], 'g');
  answer = {}; assert.equal((await K.test('custom', { key: 'c', base: 'https://x.test/v1/' })).info, 'Key accepted');
  assert.equal(calls.at(-1).url, 'https://x.test/v1/models');
  assert.equal((await K.test('ollama')).info, 'Key accepted'); assert.equal(calls.at(-1).o.headers.authorization, undefined);
  assert.equal((await K.test('openrouter', { key: 'o' })).info, 'Key accepted');
  answer = { data: { label: 'work' } }; assert.equal((await K.test('openrouter', { key: 'o' })).info, 'Key "work"');
  answer = { account: { name: 'Acme' } }; assert.equal((await K.test('kit', { key: 'k' })).account, 'Acme');
  assert.equal(calls.at(-1).o.headers['X-Kit-Api-Key'], 'k');
  answer = { user: { email: 'me@x.test' } }; assert.equal((await K.test('kit', { key: 'k' })).account, 'me@x.test');
  answer = {}; assert.equal((await K.test('kit', { key: 'k' })).account, '');
  await assert.rejects(K.test('kit'), /Add your Kit V4 API key/);
  a.close();
});

test('model lists in either price format are converted; bad prices count as variable', async () => {
  const a = await openApp(), M = a.NL.models;
  const api = M.compact({ data: [{ id: 'v/a', pricing: { prompt: '', completion: '-1' } }, { id: 'v/b', pricing: { prompt: 'x', completion: null } }, { id: '' }, null, { id: 7 }] });
  assert.deepEqual(plain(api.map(m => [m.id, m.name, m.context_length, m.prompt, m.completion])), [['v/a', 'v/a', 0, null, null], ['v/b', 'v/b', 0, null, null]]);
  const own = M.compact([{ id: 'v/c', prompt: '', completion: -2 }, { id: 'v/d', prompt: 'x', completion: 3 }, { id: 'v/e' }]);
  assert.deepEqual(plain(own.map(m => [m.prompt, m.completion])), [[null, null], [null, 3], [null, null]]);
  assert.equal(M.compact({ models: [{ id: 'v/f' }] }).length, 1);
  assert.equal(M.compact(null).length, 0); assert.equal(M.compact({}).length, 0);
  assert.equal(M.group([{ id: 'v/x', name: 'no colon' }])[0].label, 'v');
  assert.equal(M.search([{ id: 'v/x', name: 'n' }], null).length, 1);
  a.close();
});

test('the model list survives bad caches, bad answers, full storage and a missing bundled copy', async () => {
  const good = { data: [{ id: 'v/a', name: 'A' }] };
  for (const cache of ['not json', 'null', '{"models":1}', '{"models":[]}']) {
    const a = await openApp({ local: { 'cnc-models-v1': cache } }), M = a.NL.models;
    assert.equal(M.current(), null); assert.equal(M.find('v/a'), null);
    a.w.Storage.prototype.setItem = () => { throw new Error('full'); };
    const calls = stub(a, () => reply(good));
    assert.equal((await M.load()).source, 'live', cache);
    assert.equal((await M.load()).source, 'live'); assert.equal(calls.length, 1, 'kept in memory');
    assert.equal(M.find('v/a').name, 'A'); assert.equal(M.find('v/zz'), null); assert.equal(M.current().models.length, 1);
    a.close();
  }
  const why = async (live, bundled) => {
    const a = await openApp();
    stub(a, url => (url === a.NL.models.LIVE ? live() : bundled()));
    const d = await a.NL.models.load(); a.close(); return d;
  };
  let d = await why(() => reply('', 503), () => reply({ models: [{ id: 'v/a' }] }));
  assert.deepEqual([d.source, d.savedAt, d.error], ['bundled', '', 'OpenRouter answered 503']);
  d = await why(() => reply({ data: [] }), () => reply('', 404));
  assert.equal(d.source, 'none'); assert.equal(d.models.length, 0); assert.equal(d.error, 'OpenRouter sent an empty list; The bundled model list is missing');
  d = await why(() => { throw {}; }, () => reply({ savedAt: 's', models: [] }));
  assert.deepEqual([d.error, d.savedAt], ['blocked', 's']);
});

test('old AI settings are normalised to an API-key route', async () => {
  const a = await openApp(), n = v => plain(a.NL.ai.normalize(v));
  const empty = { provider: 'auto', model: '', via: '' };
  assert.deepEqual(n(null), empty); assert.deepEqual(n('claude'), empty);
  assert.deepEqual(n({ provider: 'openrouter', model: 'm' }), { provider: 'auto', model: 'm', via: '' });
  assert.deepEqual(n({}), empty); assert.deepEqual(n({ provider: 'auto' }), empty);
  assert.deepEqual(n({ provider: 'chrome', model: 'nano', base: 'b' }), empty);
  assert.deepEqual(n({ provider: 'groq', model: 'l', via: 'x' }), { provider: 'groq', model: 'l', via: 'x' });
  const route = a.NL.ai.routeWith;
  assert.equal(route(null, null).ok, false); assert.equal(route({ model: 'm' }).need, 'openrouter');
  assert.equal(route({ provider: 'gone', model: 'm' }, {}).ok, false);
  assert.doesNotMatch(route({ model: 'qwen/q' }, {}).reason, /or add a/);
  assert.equal(a.NL.ai.directModel('openai', 'openai/gpt-4.1'), 'gpt-4.1');
  a.close();
});

test('each provider gets its own request shape with the API key, and replies become text', async () => {
  const a = await start(), AI = a.NL.ai;
  for (const id of ['anthropic', 'gemini', 'openrouter']) await a.NL.keys.set(id, { key: 'key-' + id });
  let answer;
  const calls = stub(a, () => reply(answer));
  answer = { content: [{ text: 'Hel' }, {}, { text: 'lo' }] };
  assert.equal(await AI.complete('hi', { provider: 'anthropic', model: 'claude-x' }), 'Hello');
  assert.equal(calls.at(-1).url, 'https://api.anthropic.com/v1/messages'); assert.equal(calls.at(-1).o.headers['x-api-key'], 'key-anthropic');
  assert.equal(calls.at(-1).body.messages[0].content, 'hi');
  answer = {}; assert.equal(await AI.complete('hi', { provider: 'anthropic', model: 'claude-x' }), '');
  answer = { candidates: [{ content: { parts: [{ text: 'Ge' }, {}] } }] };
  assert.equal(await AI.complete('hi', { provider: 'gemini', model: 'g 1' }), 'Ge');
  assert.match(calls.at(-1).url, /\/models\/g%201:generateContent$/); assert.equal(calls.at(-1).o.headers['x-goog-api-key'], 'key-gemini');
  answer = {}; assert.equal(await AI.complete('hi', { provider: 'gemini', model: 'g' }), '');
  answer = { choices: [{ message: { content: 'Or' } }] };
  assert.equal(await AI.complete('hi', { model: 'meta/llama' }), 'Or');
  const h = calls.at(-1).o.headers;
  assert.deepEqual([h.authorization, h['HTTP-Referer'], h['X-Title']], ['Bearer key-openrouter', 'http://localhost', 'Custom Newsletter Creator']);
  answer = {}; assert.equal(await AI.complete('hi', { model: 'meta/llama' }), '');
  await assert.rejects(AI.complete('hi', { model: '' }), /Choose a model/);
  a.close();
});

test('provider errors keep the most useful message, and JSON is dug out of a reply', async () => {
  const a = await openApp(), j = (body, st) => a.NL.ai._json(reply(body, st === undefined ? 400 : st, 'Bad'));
  await assert.rejects(j({ error: { message: 'no credit' } }), /Request failed \(400\): no credit/);
  await assert.rejects(j({ error: 'plain' }), /: plain/);
  await assert.rejects(j({ error: { code: 9 } }), /\{"code":9\}/);
  await assert.rejects(j({ message: 'msg' }), /: msg/);
  await assert.rejects(j('<html>'), /: <html>/);
  await assert.rejects(j({}), /: Bad/);
  assert.equal((await j('text', 200)).raw, 'text');
  assert.equal(a.NL.ai.parseJSON('```json\n{"a":1}\n```').a, 1);
  for (const t of ['none', '} {', null]) assert.throws(() => a.NL.ai.parseJSON(t), /did not contain JSON/);
  a.close();
});

test('prompts carry the issue, only the included parts, and no key', async () => {
  const a = await openApp(), AI = a.NL.ai, s = a.NL.sampleState();
  s.meta = Object.assign(s.meta, { name: 'Weekly', tagline: 'Tag', issue: 3, subject: 'Subj', preheader: 'Pre' });
  s.topics = [{ title: 'Kept', include: true, subs: [{ title: 'Yes' }, { title: 'No', include: false }] }, { title: 'Dropped', include: false, subs: [] }, { title: 'Bare', subs: [] }];
  assert.match(AI.ctx(s), /^Newsletter: "Weekly" - Tag\. Issue 3\./);
  assert.match(AI.ctx({ meta: { name: 'N' }, delivery: { frequency: 'weekly' } }), /^Newsletter: "N"\. Issue 1\. Sending frequency: weekly\./);
  assert.match(AI.topicPrompt(s, s.topics[0]), /Keep these subdivision titles.*"Yes", "No"/);
  assert.match(AI.topicPrompt(s, s.topics[2]), /Choose 3 or 4 useful subdivisions/);
  const issue = AI.issuePrompt(s);
  assert.match(issue, /"Kept" \(subdivisions: Yes, No\); "Bare"\./); assert.doesNotMatch(issue, /Dropped/);
  assert.match(AI.subjectPrompt(s), /covers: Kept \(Yes\); Bare \(\)\n/);
  assert.match(AI.polishPrompt(s), /Current subject: "Subj"\. Current preheader: "Pre"/);
  a.close();
});

test('hand-off files and the webhook payload list only permitted recipients', async () => {
  const a = await openApp(), s = a.NL.sampleState();
  s.meta = Object.assign(s.meta, { name: 'Weekly', issue: 2, fromName: 'Ann', subject: 'Subj' }); s.delivery.sendAt = '2027-01-02T09:00';
  s.subscribers = [{ email: 'yes@x.test', first_name: 'Y', consent: 'confirmed', source: 'form', consentDate: '2026-01-01' }, { email: 'no@x.test', consent: 'pending' }];
  const h = a.NL.ai.handoff(s, '<p>hi</p>');
  assert.equal(h.kind, 'newsletter-handoff'); assert.equal(h.html, '<p>hi</p>'); assert.equal(h.send_at, '2027-01-02T09:00');
  assert.deepEqual(plain(h.recipients.map(r => r.email)), ['yes@x.test']);
  const brief = a.NL.ai.agentBrief(s, '<p>hi</p>');
  assert.match(brief, /From name: Ann\n- Send time: 2027-01-02T09:00\n/); assert.match(brief, /\(1\).*yes@x\.test/); assert.doesNotMatch(brief, /no@x\.test/);
  s.meta.fromName = ''; s.delivery.sendAt = '';
  assert.match(a.NL.ai.agentBrief(s, ''), /From name: Weekly\n- Send time: now, after confirmation/);
  assert.equal(a.NL.webhookPayload(s, '').send_at, null);
  a.close();
});

test('Kit requests use the given or the saved key and report what Kit said', async () => {
  const a = await start(), kit = a.NL.kit;
  let answer = reply({ ok: 1 });
  const calls = stub(a, () => answer);
  await assert.rejects(kit.req({}, '/subscribers', {}), /Add your Kit V4 API key/); assert.equal(calls.length, 0);
  await a.NL.keys.set('kit', { key: 'saved' });
  const body = kit.subscriberBody({ email: 'r@x.test' });
  assert.deepEqual(plain(body), { email_address: 'r@x.test', first_name: null });
  assert.equal(kit.subscriberBody({ email: 'r@x.test', first_name: 'R' }).first_name, 'R');
  assert.equal((await kit.req(null, '/subscribers', body)).ok, 1);
  assert.equal(calls.at(-1).url, 'https://api.kit.com/v4/subscribers'); assert.equal(calls.at(-1).o.headers['X-Kit-Api-Key'], 'saved'); assert.equal(calls.at(-1).body.email_address, 'r@x.test');
  await kit.req({ apiKey: 'typed' }, '/x', {}); assert.equal(calls.at(-1).o.headers['X-Kit-Api-Key'], 'typed');
  for (const call of [() => kit.req({}, '/x', {}), () => kit.get({}, '/x')]) {
    answer = reply({ errors: ['a', 'b'] }, 422); await assert.rejects(call(), /Kit 422: a; b/);
    answer = reply('oops', 500); await assert.rejects(call(), /Kit 500: oops/);
    answer = reply({}, 500, 'Server Error'); await assert.rejects(call(), /Kit 500: Server Error/);
    answer = reply('fine'); assert.equal((await call()).raw, 'fine');
  }
  a.close();
});

test('a Kit broadcast includes only the options that were set, and its cURL never holds a key', async () => {
  const a = await openApp(), s = a.NL.sampleState(), kit = a.NL.kit;
  Object.assign(s.meta, { name: 'Weekly', issue: 4, subject: 'S', preheader: '', fromEmail: '' }); s.kit = { apiKey: 'secret' };
  const bare = kit.broadcastBody(s, '<p/>');
  assert.equal(bare.description, 'Weekly - Issue 4'); assert.equal(bare.preview_text, ''); assert.equal(bare.send_at, null); assert.equal(bare.public, false);
  for (const k of ['email_template_id', 'email_address', 'subscriber_filter']) assert.ok(!(k in bare), k);
  Object.assign(s.meta, { preheader: 'P', fromEmail: 'me@x.test' }); s.kit = { apiKey: 'secret', isPublic: true, sendAt: '2027-01-02T09:00:00Z', templateId: '12', tagIds: '3, 4 x' };
  const full = plain(kit.broadcastBody(s, '<p/>'));
  assert.deepEqual([full.preview_text, full.public, full.send_at, full.email_template_id, full.email_address], ['P', true, '2027-01-02T09:00:00.000Z', 12, 'me@x.test']);
  assert.deepEqual(full.subscriber_filter, [{ any: [{ type: 'tag', ids: [3, 4] }] }]);
  const curl = kit.curl('/broadcasts', full);
  assert.match(curl, /--url https:\/\/api\.kit\.com\/v4\/broadcasts/); assert.match(curl, /YOUR_KIT_V4_KEY/); assert.doesNotMatch(curl, /secret/);
  a.close();
});
