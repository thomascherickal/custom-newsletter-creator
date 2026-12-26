/* js/app.js: AI, API keys, Kit, sending, files, project actions and boot. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { start, until, wait, reply, read } from './cov-app-harness.test.mjs';

const MODELS = { data: [
  { id: 'openai/gpt-x', name: 'OpenAI: GPT X', context_length: 2000000, pricing: { prompt: '0.000000001', completion: '0.000002' } },
  { id: 'free/one', name: 'Free: One', context_length: 8000, pricing: { prompt: '0', completion: '0' } },
  { id: 'vary/two', name: 'Vary: Two', pricing: { prompt: '-1', completion: '-1' } }
] };
/* One fake network: OpenRouter's list and chat, Kit and a webhook. */
function net(a) {
  const n = { calls: [], ai: '{}', aiStatus: 200, list: () => reply(MODELS), kit: () => reply({}), hook: () => reply({}), key: () => reply({ data: { label: 'mine' } }) };
  a.w.fetch = async (url, o = {}) => {
    n.calls.push({ url, o });
    if (url.endsWith('/api/v1/models')) return n.list();
    if (url === 'data/openrouter-models.json') return reply(read('data/openrouter-models.json'));
    if (url.endsWith('/chat/completions')) return n.aiStatus === 200 ? reply({ choices: [{ message: { content: n.ai } }] }) : reply({ error: { message: 'model down' } }, n.aiStatus);
    if (url.startsWith('https://openrouter.ai/api/v1/key')) return n.key();
    if (url.startsWith('https://api.kit.com/')) return n.kit(url, o);
    return n.hook(url, o);
  };
  return n;
}
const withKey = async a => { await a.NL.keys.set('openrouter', { key: 'or-test-key' }); a.state.ai = { provider: 'auto', model: 'openai/gpt-x', via: '' }; };
const ready = async opts => { const a = await start(opts); a.NL = a.w.NL; return a; };
const card = (a, id) => a.$('.modal [data-slot="' + id + '"]') || a.$('[data-slot="' + id + '"]');

test('AI settings: pick, search, filter, own model, refresh and test', async () => {
  const a = await ready(), n = net(a);
  const openIt = async () => { a.act('openAi'); await a.modal('AI settings'); await until(() => /models/.test(a.$('#aiListInfo').textContent), 'list'); };
  await openIt();
  assert.match(a.$('#aiListInfo').textContent, /3 models, just updated from OpenRouter\./);
  assert.match(a.$('#aiRoute').textContent, /No model chosen Choose a model/);
  const rows = () => a.$$('[data-model]').map(b => b.dataset.model);
  assert.equal(rows().length, 3);
  assert.match(a.$('[data-model="openai/gpt-x"]').textContent, /2M context · \$0\.001 in \/ \$2 out/);
  assert.match(a.$('[data-model="vary/two"]').textContent, /price varies/);
  assert.match(a.$('[data-model="free/one"]').textContent, /8K context.*Free/);
  a.click('[data-model="openai/gpt-x"] b'); assert.equal(a.state.ai.model, 'openai/gpt-x');
  assert.equal(a.$('[data-model="openai/gpt-x"]').getAttribute('aria-pressed'), 'true');
  assert.match(a.$('#aiRoute').textContent, /GPT X Add an API key/);
  a.fill('#aiFind', 'zzz'); assert.match(a.$('#aiModels').textContent, /No model matches/);
  a.fill('#aiFind', ''); a.check('#aiFree', true); assert.deepEqual(rows(), ['free/one']); a.check('#aiFree', false);
  a.check('#aiVia', true); assert.equal(a.state.ai.via, 'openrouter'); a.check('#aiVia', false); assert.equal(a.state.ai.via, '');
  a.fire('#aiOwnModel', 'change');
  a.click('#aiOwnUse'); await a.said(/model ID first/);
  a.fill('#aiOwnProv', 'groq'); a.fill('#aiOwnModel', ' llama-9 '); a.click('#aiOwnUse');
  assert.deepEqual({ ...a.state.ai }, { provider: 'groq', model: 'llama-9', via: '' });
  assert.match(a.$('#aiRoute').textContent, /llama-9 \(Groq\)/);
  const before = n.calls.length; const btn = a.click('#aiRefresh'); assert.ok(btn.disabled); await until(() => !btn.disabled, 'refreshed'); assert.ok(n.calls.length > before);
  a.click('.modal h2');
  a.check('#aiFree', true); a.check('#aiVia', true); a.click('.scrim [data-mbtn=close]'); await wait(20);
  await openIt(); assert.ok(a.$('#aiFree').checked && a.$('#aiVia').checked, 'the filters are remembered'); a.check('#aiFree', false); a.check('#aiVia', false); assert.ok(a.$('.ownmodel').open); assert.equal(a.$('#aiOwnModel').value, 'llama-9');
  a.fill('#aiOwnModel', 'x'); a.click('.scrim [data-mbtn=test]'); await a.said(/API key/);
  await withKey(a); n.ai = '  OK  '; await openIt(); a.click('.scrim [data-mbtn=test]'); await a.said(/The model replied, via OpenRouter: OK/);
  assert.equal(a.state.ai.model, 'openai/gpt-x');
  a.clearToasts(); n.aiStatus = 500; await openIt(); a.click('.scrim [data-mbtn=test]'); await a.said(/model down/);
  await openIt(); a.fire('#aiKeysLink', 'click'); await a.modal('API keys'); a.click('.scrim [data-mbtn=close]');
  await openIt(); a.click('.scrim [data-mbtn=keys]'); await a.modal('API keys'); a.click('.scrim [data-mbtn=close]');
  assert.deepEqual(a.errors, []); a.close();
});

test('AI settings: cached and bundled lists say so, and failures are reported', async () => {
  const a = await ready(), n = net(a);
  const openIt = async () => { a.act('openAi'); await a.modal('AI settings'); };
  const load = a.NL.models.load;
  a.NL.models.load = async () => ({ models: [], source: 'cache', savedAt: new Date().toISOString(), error: 'x' });
  await openIt(); await until(() => /saved on this device/.test(a.$('#aiListInfo').textContent)); assert.match(a.$('#aiListInfo').textContent, /could not be reached/); a.click('.scrim [data-mbtn=close]');
  a.NL.models.load = async () => ({ models: [], source: 'bundled', savedAt: '2026-01-01' });
  await openIt(); await until(() => /bundled copy from 2026-01-01/.test(a.$('#aiListInfo').textContent)); a.click('.scrim [data-mbtn=close]');
  a.NL.models.load = async () => ({ models: [], source: 'none', savedAt: '' });
  await openIt(); await until(() => a.$('#aiListInfo').textContent === '0 models.'); 
  a.NL.models.load = async () => { throw new Error('list broke'); };
  a.click('#aiRefresh'); await a.said(/list broke/); a.click('.scrim [data-mbtn=close]');
  a.clearToasts(); await openIt(); await a.said(/list broke/); a.click('.scrim [data-mbtn=close]');
  a.NL.models.load = load;
  const keys = a.NL.keys.load;
  a.NL.keys.load = async () => { throw new Error('vault shut'); };
  a.clearToasts(); a.act('openAi'); await a.said(/vault shut/); assert.equal(a.$('.scrim'), null);
  a.clearToasts(); a.act('openKeys'); await a.said(/vault shut/);
  a.NL.keys.load = keys;
  assert.deepEqual(a.errors, []); a.close();
});

test('AI actions draft topics, a whole issue, subjects and polish; without a key nothing is called', async () => {
  const a = await ready(), n = net(a);
  a.goto(2);
  a.act('aiTopic', '[data-i="0"]'); await a.modal('AI settings'); a.click('.scrim [data-mbtn=close]');
  a.state.ai = { provider: 'auto', model: 'openai/gpt-x', via: '' };
  a.ctx.renderStage(); a.act('aiIssue'); await a.modal('API keys'); a.click('.scrim [data-mbtn=close]');
  a.act('openIdeas'); await a.modal('Ideas'); await a.ctx.A.aiTopic({ dataset: { i: '0' }, textContent: 'x' });
  assert.equal(a.$$('.scrim').length, 1, 'no second dialog over an open one'); a.click('.scrim [data-mbtn=close]');
  assert.equal(n.calls.filter(c => c.url.endsWith('/chat/completions')).length, 0);
  await withKey(a); a.ctx.renderStage();
  const t = () => a.state.topics[0], old = t().subs[0].title, count = t().subs.length, keep = t().subs[1];
  Object.assign(keep, { body: 'keep me', linkLabel: 'old label' });
  n.ai = JSON.stringify({ intro: 'New intro', subs: [
    { title: old.toUpperCase(), body: 'Fresh body', link: 'https://x.test/a', linkLabel: 'See' },
    { title: keep.title, body: '', link: 'https://x.test/b' },
    { title: t().subs[2] ? t().subs[2].title : 'q', body: 'b', link: 'javascript:alert(1)' },
    { title: 'Brand new', body: 'n', link: 'ftp://no' }, { link: 'https://x.test/c' }] });
  const btn = a.$('[data-act=aiTopic][data-i="0"]'), during = [], fetch = a.w.fetch;
  a.w.fetch = (...x) => { during.push([btn.textContent, btn.disabled]); return fetch(...x); };
  a.click(btn); await until(() => during.length, 'request'); assert.deepEqual(during[0], ['Working...', true]); a.w.fetch = fetch;
  await a.said(/Drafted/);
  assert.equal(t().intro, 'New intro'); assert.equal(t().subs[0].body, 'Fresh body'); assert.equal(t().subs[0].linkLabel, 'See');
  assert.equal(t().subs[1].body, 'keep me'); assert.equal(t().subs[1].linkLabel, 'old label'); assert.equal(t().subs[1].link, 'https://x.test/b');
  const added = [...t().subs].slice(count); assert.deepEqual(added.map(s => [s.title, s.link]), [['Brand new', ''], ['Section', 'https://x.test/c']].slice(-added.length));
  n.ai = '{}'; a.clearToasts(); a.act('aiTopic', '[data-i="0"]'); await a.said(/Drafted/); assert.equal(t().intro, 'New intro');

  n.ai = JSON.stringify({ intro: 'I', subject: 'S', preheader: 'P', topics: [
    { title: t().title.toUpperCase(), intro: 'ti', subs: [{ title: 'Only', body: 'b' }] }, { subs: [] }, { title: 'Extra', subs: 'no' }] });
  const topics = a.state.topics.length; a.act('aiIssue'); await a.said(/Issue drafted/);
  assert.equal(a.state.meta.subject, 'S'); assert.equal(a.state.meta.preheader, 'P'); assert.equal(a.state.meta.intro, 'I');
  assert.deepEqual([...t().subs].map(s => s.title), ['Only']); assert.equal(t().intro, 'ti');
  assert.deepEqual([...a.state.topics].slice(topics).map(x => x.title), ['Topic', 'Extra']);
  n.ai = '{}'; a.clearToasts(); a.act('aiIssue'); await a.said(/Issue drafted/); assert.equal(a.state.meta.subject, 'S');

  a.goto(6); n.ai = JSON.stringify({ options: [{ subject: 'One', preheader: 'uno' }, {}] });
  a.act('aiSubjects'); await until(() => a.$('[data-act=pickSubject]'), 'options');
  a.act('pickSubject', '[data-k="0"]'); assert.equal(a.state.meta.subject, 'One'); assert.equal(a.state.meta.preheader, 'uno');
  n.ai = JSON.stringify({ options: [{}] }); a.act('aiSubjects'); await until(() => a.$('[data-act=pickSubject]'));
  a.act('pickSubject', '[data-k="0"]'); assert.equal(a.state.meta.subject, '');
  n.ai = '{}'; a.act('aiSubjects'); await wait(50);
  a.act('freeSubjects'); assert.ok(a.$('[data-act=pickSubject]'));
  a.act('tab5', '[data-v="ai"]');
  n.ai = JSON.stringify({ subject: 'Polished' }); a.act('aiPolish'); await a.said(/Polished/); assert.equal(a.state.meta.subject, 'Polished');
  a.clearToasts(); n.ai = 'no json here'; a.act('aiPolish'); await a.said(/did not contain JSON/);
  n.aiStatus = 500; a.clearToasts(); a.act('aiSubjects'); await a.said(/model down/);
  a.act('aiPolish'); await wait(50); a.ctx.A.aiTopic({ dataset: { i: '0' } }); a.ctx.A.aiIssue(undefined); await wait(50);
  a.state.ai = null; a.act('tab5', '[data-v="ai"]'); assert.match(a.$('#stage').textContent, /No model chosen/);
  a.state.topics = []; a.act('freeSubjects'); await a.said(/at least one section/);
  assert.deepEqual(a.errors, []); a.close();
});

test('API key cards: show, save, test and remove', async () => {
  const a = await ready(), n = net(a);
  a.act('openKeys'); await a.modal('API keys');
  const inp = id => card(a, id).querySelector('[data-keyin]'), msg = id => card(a, id).querySelector('.keymsg').textContent;
  const press = (id, k) => a.click(card(a, id).querySelector('[data-key="' + k + '"]'));
  const said = (id, re) => until(() => re.test(msg(id)), id + ' ' + re);
  press('openrouter', 'show'); assert.equal(inp('openrouter').type, 'text');
  press('openrouter', 'show'); assert.equal(inp('openrouter').type, 'password');
  press('openrouter', 'save'); await said('openrouter', /Paste a key first/);
  press('openrouter', 'test'); await said('openrouter', /Paste a key or save one first/);
  inp('openrouter').value = 'or-abcd1234'; press('openrouter', 'test'); await said('openrouter', /Works\. Key "mine"\. Select Save/);
  press('openrouter', 'save'); await said('openrouter', /Saved on this device\./);
  assert.match(card(a, 'openrouter').textContent, /1234/);
  press('openrouter', 'test'); await said('openrouter', /^Works\. Key "mine"\.$/);
  inp('openrouter').value = 'or-abcd1234'; press('openrouter', 'test'); await said('openrouter', /^Works\. Key "mine"\.$/);
  n.key = () => reply({ message: 'bad key' }, 401); press('openrouter', 'test'); await said('openrouter', /bad key/);
  press('openrouter', 'remove'); await said('openrouter', /Removed/); assert.equal(a.NL.keys.has('openrouter'), false);

  const base = id => card(a, id).querySelector('[data-keybase]');
  base('custom').value = 'nonsense'; press('custom', 'save'); await said('custom', /must start with http/);
  base('custom').value = 'https://llm.test/v1'; press('custom', 'save'); await said('custom', /Address saved/);
  assert.equal(a.NL.keys.get('custom').base, 'https://llm.test/v1');
  base('ollama').value = base('ollama').value; press('ollama', 'save'); await said('ollama', /Address saved/);
  assert.equal(a.NL.keys.get('ollama'), null, 'the default address is not stored');
  n.hook = () => reply({ data: [1, 2] }); base('lmstudio').value = ''; press('lmstudio', 'test'); await said('lmstudio', /Works\. 2 models/);
  press('custom', 'test'); await said('custom', /Paste a key or save one first/);

  /* Kit's card */
  n.kit = () => reply({ account: { name: 'My Kit' } });
  inp('kit').value = 'kit_1'; press('kit', 'test'); await said('kit', /Connected to Kit account: My Kit\. Select Save key/);
  press('kit', 'save'); await said('kit', /Saved/);
  press('kit', 'test'); await said('kit', /^Connected to Kit account: My Kit\.$/); assert.match(card(a, 'kit').textContent, /Kit account: My Kit/);
  n.kit = () => reply({}); inp('kit').value = 'kit_1'; press('kit', 'test'); await said('kit', /^Connected to Kit\.$/);
  press('kit', 'remove'); await said('kit', /Removed/);
  /* a card with its optional parts missing still answers */
  const c = card(a, 'openai'); c.querySelector('.keymsg').remove(); press('openai', 'save'); await wait(30);
  a.click(c.querySelector('[data-key=show]')); c.querySelector('[data-keyin]').remove(); press('openai', 'save'); await wait(30);
  press('openai', 'test'); await wait(30);
  const other = c.querySelector('[data-key=save]'); other.dataset.key = 'other'; a.click(other); await wait(20);
  /* redrawing a card that has no message line */
  const set = a.NL.keys.remove; a.NL.keys.remove = async () => {}; card(a, 'mistral').querySelector('[data-key=remove]').disabled = false;
  press('mistral', 'remove'); await said('mistral', /Removed/); a.NL.keys.remove = set;
  a.click('.modal h2');
  a.click('.scrim [data-mbtn=close]');
  assert.deepEqual(a.errors, []); a.close();
});

test('Kit: tags, import, broadcast and cURL', async () => {
  const a = await ready(), n = net(a); let copied = [];
  Object.defineProperty(a.w.navigator, 'clipboard', { configurable: true, value: { writeText: async t => copied.push(t) } });
  a.goto(6); a.act('tab5', '[data-v="kit"]');
  assert.match(a.$('#stage').textContent, /which is not set yet/);
  a.state.subscribers = [];
  a.act('kitCurl', '[data-k="sub"]'); await a.said(/cURL command copied/); assert.match(copied.at(-1), /reader@example\.com/);
  a.act('kitCurl', '[data-k="bc"]'); await wait(20); assert.match(copied.at(-1), /\/broadcasts/);
  a.act('kitTags'); await a.said(/Add your Kit V4 API key/);
  await a.NL.keys.set('kit', { key: 'kit_1' }); n.kit = () => reply({}); a.clearToasts(); a.ctx.renderStage(); a.act('kitTags'); await a.said(/no tags yet/);
  n.kit = () => reply({ tags: [{ id: 5, name: 'VIP' }, { id: 6, name: 'All' }] }); a.act('kitTags'); await until(() => a.$('[data-act=toggleTag]'));
  a.state.kit.tagIds = ''; a.act('toggleTag', '[data-id="5"]'); a.act('toggleTag', '[data-id="6"]'); assert.equal(a.state.kit.tagIds, '5, 6');
  a.act('toggleTag', '[data-id="5"]'); assert.equal(a.state.kit.tagIds, '6');

  a.state.subscribers = [1, 2, 3].map(i => ({ email: 'r' + i + '@x.test', consent: 'confirmed', first_name: 'R' })); a.ctx.renderStage();
  a.act('kitCurl', '[data-k="sub"]'); await wait(20); assert.match(copied.at(-1), /r1@x\.test/);
  let k = 0; n.kit = () => (++k === 2 ? reply({ errors: ['nope'] }, 422) : reply({}));
  a.act('kitImport'); await a.said(/2 subscribers sent to Kit/); assert.match(a.$('.log').textContent, /added or updated: 2, failed: 1\s*r2@x\.test: Kit 422: nope/);
  n.kit = () => reply({ errors: ['bad'] }, 401); a.clearToasts(); a.act('kitImport'); await a.said(/0 subscribers sent/); assert.match(a.$('.log').textContent, /failed: 1/);
  n.kit = () => reply({}); a.clearToasts(); a.act('kitImport'); await a.said(/3 subscribers/); assert.ok(!/failed/.test(a.$('.log').textContent));

  a.state.meta.subject = ''; a.act('kitBroadcast'); await a.said(/subject line first/);
  a.state.meta.subject = 'Hello'; a.state.kit.sendAt = ''; n.kit = () => reply({ broadcast: { id: 9, subject: 'Hello K' } });
  a.ctx.renderStage(); const sent = a.state.history.length; a.act('kitBroadcast'); await a.said(/Broadcast created/);
  assert.equal(a.state.history.at(-1).method, 'Kit draft'); assert.equal(a.state.history.length, sent + 1); assert.match(a.$('.log').textContent, /Draft created: broadcast 9 "Hello K"\./);
  a.state.kit.sendAt = '2027-01-02T10:00'; a.ctx.renderStage(); assert.equal(a.$('[data-act=kitBroadcast]').textContent, 'Schedule broadcast');
  n.kit = () => reply({ broadcast: { send_at: 'soon' } }); a.act('kitBroadcast'); await until(() => /Scheduled: broadcast  "Hello" for soon/.test(a.$('.log').textContent));
  assert.equal(a.state.history.at(-1).method, 'Kit scheduled');
  n.kit = () => reply({}); a.act('kitBroadcast'); await until(() => /Scheduled: broadcast  "Hello"\./.test(a.$('.log').textContent));
  n.kit = () => { throw new TypeError('Failed to fetch'); }; a.act('kitBroadcast'); await until(() => /network blocked here/.test(a.$('.log').textContent));
  n.kit = () => reply('oops', 500); a.act('kitBroadcast'); await until(() => /Kit 500: oops/.test(a.$('.log').textContent));
  assert.deepEqual(a.errors, []); a.close();
});

test('stage 6: webhook, email app, copies and downloads', async () => {
  const a = await ready(), n = net(a); const copied = [];
  Object.defineProperty(a.w.navigator, 'clipboard', { configurable: true, value: { writeText: async t => copied.push(t) } });
  a.goto(6); a.act('tab5', '[data-v="webhook"]');
  a.act('sendHook'); await a.said(/webhook URL first/);
  a.fill('[data-bind="webhook.url"]', 'https://hook.test/x'); a.act('sendHook'); await a.said(/Webhook accepted/);
  assert.equal(JSON.parse(n.calls.at(-1).o.body).app, 'custom-newsletter-creator'); assert.equal(a.state.history.at(-1).method, 'Webhook'); assert.match(a.$('.log').textContent, /200 S200/);
  n.hook = () => reply({}, 418); a.act('sendHook'); await a.said(/Webhook answered 418/);
  n.hook = () => { throw new Error('down'); }; a.act('sendHook'); await until(() => /down \(check the URL/.test(a.$('.log').textContent));
  const copy = async (act, re) => { const k = copied.length; a.click('#stage [data-act="' + act + '"]'); await until(() => copied.length > k, act); assert.match(copied.at(-1), re); };
  await copy('copyPayload', /"app": "custom-newsletter-creator"/);
  await copy('copyHtml', /<html/i); await a.ctx.copy('plain'); await a.said(/^Text copied$/); await copy('copyMd', /^#/m); await copy('copyText', /\w/);
  a.act('tab5', '[data-v="ai"]'); await copy('copyHandoff', /newsletter-handoff/);
  const dl = (act, re) => { a.click('#stage [data-act="' + act + '"]'); assert.match(a.clicks.at(-1).name, re); };
  dl('dlHandoff', /-issue-\d+-handoff\.json$/); dl('dlBrief', /handoff\.md$/); dl('dlHtml', /issue-\d+\.html$/); dl('dlMd', /\.md$/); dl('dlJson', /-project\.json$/);
  a.state.meta.name = '!!!'; dl('dlJson', /^newsletter-project\.json$/);
  a.state.meta.name = ''; dl('dlJson', /^newsletter-project\.json$/);
  a.act('tab5', '[data-v="export"]'); assert.match(a.$('#stage').textContent, /custom-HTML/);

  a.state.subscribers = []; a.act('tab5', '[data-v="mailapp"]'); assert.ok(a.$('[data-act=mailto]').disabled);
  a.state.subscribers = [{ email: 'a@x.test', consent: 'confirmed' }, { email: 'b@x.test', consent: 'unknown' }]; a.ctx.renderStage();
  await copy('copyEmails', /^a@x\.test$/);
  a.state.meta.subject = ''; a.state.meta.name = 'Named'; a.act('mailto'); let href = decodeURIComponent(a.clicks.at(-1).href); assert.match(href, /^mailto:\?bcc=a@x\.test&subject=Named&/); await a.said(/did not open/);
  a.state.meta.subject = 'Subj'; a.state.topics[0].subs[0].body = 'long '.repeat(600); a.act('mailto'); href = decodeURIComponent(a.clicks.at(-1).href); assert.match(href, /subject=Subj/); assert.match(href, /\[Trimmed\./);
  a.state.topics = []; a.state.meta.intro = ''; a.state.cta.on = false; a.state.sponsors = []; a.act('mailto'); assert.ok(!/Trimmed/.test(decodeURIComponent(a.clicks.at(-1).href)));
  assert.deepEqual(a.errors, []); a.close();
});

test('copy and download fall back when the browser refuses', async () => {
  const a = await ready();
  const clip = f => Object.defineProperty(a.w.navigator, 'clipboard', { configurable: true, value: { writeText: f } });
  clip(async () => { throw new Error('denied'); });
  let ran = 0; a.w.document.execCommand = () => { ran++; return true; };
  await a.ctx.copy('hello'); await a.said(/^Text copied$/); await a.ctx.copy('hello', 'Thing'); await a.said(/Thing copied/); assert.equal(ran, 2); assert.equal(a.$('textarea[style]'), null);
  a.w.document.execCommand = () => { throw new Error('no'); }; await a.ctx.copy('x'); await a.said(/Copy was blocked/);
  a.clearToasts(); a.w.document.execCommand = () => true; await a.ctx.copy('x', ''); await a.said(/Text copied/);

  const saved = [];
  a.NL.cap.downloads = { save: async x => saved.push(x.filename) };
  await a.ctx.download('a.txt', 'text/plain', 'x'); assert.deepEqual(saved, ['a.txt']); assert.equal(a.clicks.length, 0);
  a.NL.cap.downloads = { save: async () => { throw Object.assign(new Error('no'), { code: 'declined' }); } };
  await a.ctx.download('b.txt', 'text/plain', 'x'); assert.equal(a.clicks.length, 0);
  a.NL.cap.downloads = { save: async () => { throw new Error('broken'); } };
  a.w.claude = {}; await a.ctx.download('c.txt', 'text/plain', 'x'); assert.equal(a.clicks.at(-1).name, 'c.txt'); await a.said(/use the Copy buttons/);
  a.NL.cap.downloads = { save: async () => { throw null; } };
  await a.ctx.download('d.txt', 'text/plain', 'x'); assert.equal(a.clicks.at(-1).name, 'd.txt');
  delete a.NL.cap.downloads; delete a.w.claude;
  const copied = []; clip(async t => copied.push(t));
  a.w.URL.createObjectURL = () => { throw new Error('blocked'); };
  await a.ctx.download('e.txt', 'text/plain', 'the data'); await until(() => copied.length); assert.equal(copied[0], 'the data');
  assert.deepEqual(a.errors, []); a.close();
});

test('pre-flight check reflects each state of the issue', async () => {
  const a = await ready(); a.goto(6);
  const items = () => a.$$('.checklist li').map(li => li.className + '|' + li.textContent);
  const draw = () => { a.ctx.renderStage(); return items().join('\n'); };
  const s = a.state;
  Object.assign(s.meta, { subject: '', preheader: '', address: '', unsubscribeUrl: '' });
  s.topics.forEach(t => { t.include = false; }); s.subscribers = []; s.delivery.method = 'kit'; s.kit.liquid = false; s.sponsors = []; s.social = []; s.cta.on = false; s.hero = null; s.logo = null;
  let t = draw();
  assert.match(t, /bad\|Add a subject line/); assert.match(t, /warn\|Add a preheader/); assert.match(t, /bad\|Include at least one section/);
  assert.match(t, /No local list\. Kit will use/); assert.match(t, /warn\|Add a postal address/); assert.match(t, /bad\|Add an unsubscribe link/); assert.match(t, /Images are linked or absent/);
  s.delivery.method = 'mailapp'; assert.match(draw(), /warn\|Your email list is empty/);
  s.delivery.method = 'kit'; s.kit.liquid = true; t = draw(); assert.match(t, /\|Sender postal address present/); assert.match(t, /\|Unsubscribe link present/);
  s.delivery.method = 'export'; assert.match(draw(), /warn\|Add an unsubscribe link/);
  s.delivery.method = 'ai'; assert.match(draw(), /warn\|Add an unsubscribe link/);

  s.delivery.method = 'webhook';
  Object.assign(s.meta, { subject: 'FREE cash!! ' + 'x'.repeat(60), preheader: 'p', address: '1 Road', unsubscribeUrl: 'https://x.test/u' });
  s.subscribers = [{ email: 'a@x.test', consent: 'unknown' }];
  t = draw(); assert.match(t, /consider shortening/); assert.match(t, /warn\|The subject contains "FREE"/); assert.match(t, /1 subscribers on your list/);
  assert.match(t, /bad\|Nobody on your list/); assert.match(t, /1 reader without confirmed permission/);
  s.subscribers = [{ email: 'info@x.test', consent: 'confirmed', role: true }, { email: 'b@x.test' }, { email: 'c@x.test' }];
  t = draw(); assert.match(t, /1 reader has confirmed/); assert.match(t, /2 readers without/); assert.match(t, /1 role addresses/);
  s.subscribers = [1, 2].map(i => ({ email: i + '@x.test', consent: 'confirmed' })); assert.match(draw(), /2 readers have confirmed/);

  s.topics.forEach(x => { x.include = true; });
  const subs = s.topics[0].subs;
  s.topics.forEach(x => x.subs.forEach(y => { y.starter = false; y.body = ''; y.link = ''; }));
  s.meta.subject = 'Calm news'; t = draw(); assert.match(t, /No starter text left/); assert.match(t, /No common spam-trigger/);
  subs[0].starter = true; assert.match(draw(), /1 section still has starter/); subs[1].starter = true; assert.match(draw(), /2 sections still have/);

  subs[0].link = 'https://good.test/a'; subs[0].body = '[a](http://plain.test) [b](nodot) [c](mailto:x@y.z)';
  s.cta.on = true; s.cta.url = 'https://cta.test'; s.social = [{ url: 'https://s.test' }, { url: 'https://' }, { url: '' }];
  t = draw(); assert.match(t, /bad\|2 broken or incomplete links: nodot, mailto:x@y\.z/); assert.match(t, /warn\|1 links use http/);
  subs[0].body = ''; s.cta.url = ''; assert.match(draw(), /\|2 links look well formed/);

  const sp = { id: 's', name: 'Acme', dates: [s.meta.date], sample: true, ctaUrl: '', links: [{ url: 'https://l.test' }], social: [{ url: 'https://' }, { url: '' }] };
  s.sponsors = [sp]; s.sponsorCfg.disclose = false; t = draw();
  assert.match(t, /warn\|The booked sponsor "Acme" is a sample/); assert.match(t, /warn\|The sponsor block is not labelled/); assert.match(t, /bad\|The sponsor button has no link/);
  Object.assign(sp, { sample: false, ctaUrl: 'https://acme.test', links: undefined, social: undefined }); s.sponsorCfg.disclose = true; t = draw();
  assert.match(t, /Sponsor for this issue: Acme/); assert.match(t, /labelled "Sponsored"/); assert.match(t, /Sponsor button has a link/);

  s.hero = { src: 'data:image/png;base64,AA', alt: '' }; assert.match(t = draw(), /warn\|1 embedded images/); assert.match(t, /1 images have no alt/);
  s.hero.alt = 'a'; s.hero.src = 'https://x.test/i.png'; assert.match(draw(), /All images have alt/);

  /* the list updates while typing */
  a.fill('[data-bind="meta.subject"]', 'urgent'); assert.match(items().join('\n'), /contains "urgent"/);
  a.$('#scoreCard').remove(); a.$('.checklist').remove(); a.fill('[data-bind="meta.subject"]', 'ok');
  assert.deepEqual(a.errors, []); a.close();
});

test('stage 6 fields, footer links, history and the next issue', async () => {
  const a = await ready(); a.goto(6);
  a.state.social = []; a.ctx.renderStage();
  a.act('addPlatform'); assert.equal(a.state.social[0].label, a.NL.socialPlatforms[0].name);
  a.$('#platformPick').value = '1'; a.act('addPlatform'); a.act('addSocial'); assert.deepEqual([...a.state.social].map(x => x.label), [a.NL.socialPlatforms[0].name, a.NL.socialPlatforms[1].name, '']);
  a.act('moveSocial', '[data-i="1"]'); assert.equal(a.state.social[0].label, a.NL.socialPlatforms[1].name);
  a.ctx.A.moveSocial({ dataset: { i: '0', d: '-1' } }); a.ctx.A.moveSocial({ dataset: { i: '2', d: '1' } }); assert.equal(a.state.social.length, 3);
  a.act('removeSocial', '[data-i="0"]'); assert.equal(a.state.social.length, 2);
  a.$('#platformPick').remove(); a.ctx.A.addPlatform(); assert.equal(a.state.social.length, 3);
  a.state.meta.greetingOn = true; a.state.kit.isPublic = true; a.state.kit.liquid = true; a.ctx.A.tab5({ dataset: { v: 'kit' } });
  assert.ok(a.$('[data-bind="meta.greetingOn"]').checked && a.$('[data-bind="kit.isPublic"]').checked && a.$('[data-bind="kit.liquid"]').checked);

  a.state.delivery.method = 'kit'; a.state.meta.subject = ''; a.act('markShipped'); await a.said(/Logged as shipped/);
  assert.equal(a.state.history.at(-1).subject, a.state.meta.name); assert.match(a.$('.hist').textContent, /Issue/);
  assert.equal((await a.NL.library.list())[0].note, 'Shipped');
  const save = a.NL.library.save; a.NL.library.save = async () => { throw new Error('full'); };
  a.state.meta.subject = 'Sub'; a.state.delivery.method = 'nothing'; a.act('markShipped'); await a.said(/not kept in the library: full/);
  assert.equal(a.state.history.at(-1).method, 'Manual'); a.NL.library.save = save;

  const issue = Number(a.state.meta.issue);
  a.act('nextIssue'); await a.answer('Start the next issue?', 'cancel'); assert.equal(Number(a.state.meta.issue), issue);
  a.act('nextIssue'); await a.answer('Start the next issue?', 'ok');
  assert.equal(a.state.meta.issue, issue + 1); assert.equal(a.state.stage, 2); assert.equal(a.state.meta.subject, ''); assert.equal(a.state.hero, null);
  assert.ok(a.state.topics.every(t => t.image === null && t.subs.every(s => !s.body && !s.link && s.include)));
  a.state.meta.issue = ''; a.goto(6); a.act('nextIssue'); const m = await a.modal('Start the next'); assert.match(m.textContent, /issue 1\./);
  a.click('.scrim [data-mbtn=ok]'); await wait(20); assert.equal(a.state.meta.issue, 1);
  assert.deepEqual(a.errors, []); a.close();
});

test('project dialog: save, open, sample, blank and reset', async () => {
  const a = await ready();
  const open = async id => { a.act('openProject'); await a.answer('Project', id); };
  await open('json'); assert.match(a.clicks.at(-1).name, /-project\.json$/);
  let picked = 0; a.$('#fileJson').click = () => { picked++; }; await open('open'); assert.equal(picked, 1);
  await open('stages'); await a.said(/six encrypted stage files/); assert.equal(a.clicks.filter(c => /stage-\d\.json$/.test(c.name)).length, 6);
  const dls = a.NL.persist.downloadStages; a.NL.persist.downloadStages = async () => { throw new Error('nope stages'); };
  await open('stages'); await a.said(/nope stages/); a.NL.persist.downloadStages = dls;
  await open('close');
  a.state.meta.name = 'Mine'; a.state.ai.model = 'keep/this';
  await open('blank'); await a.answer('Replace current', 'cancel'); assert.equal(a.state.meta.name, 'Mine');
  await open('blank'); await a.answer('Replace current', 'ok'); assert.equal(a.state.meta.name, 'My Newsletter'); assert.equal(a.state.topics.length, 0); assert.equal(a.state.ai.model, 'keep/this');
  await open('sample'); await a.answer('Replace current', 'ok'); assert.notEqual(a.state.meta.name, 'My Newsletter'); assert.equal(a.state.ai.model, 'keep/this');

  const reset = async id => { a.act('resetAll'); await a.answer('Reset all stages?', id); await wait(50); };
  a.state.meta.name = 'Mine'; await reset('cancel'); assert.equal(a.state.meta.name, 'Mine');
  await reset('blank'); await a.said(/All stages reset/); assert.equal(a.state.meta.name, 'My Newsletter');
  a.clearToasts(); await reset('default'); await a.said(/All stages reset/); assert.notEqual(a.state.meta.name, 'My Newsletter');
  const save = a.NL.library.save; a.NL.library.save = async () => { throw new Error('quota'); };
  a.state.meta.name = 'Stays'; await reset('blank'); await a.said(/Not reset.*quota/); assert.equal(a.state.meta.name, 'Stays'); a.NL.library.save = save;
  a.act('lockApp'); await until(() => a.reloads === 1, 'locked');
  assert.deepEqual(a.errors, []); a.close();
});

test('opening files: project, stage files, backup and rubbish', async () => {
  const a = await ready();
  const open = text => a.file('#fileJson', [].concat(text).map(t => ({ text: async () => t })));
  a.file('#fileJson', []); a.file('#fileJson', null);
  open('not json'); await a.said(/not a newsletter file/);
  a.clearToasts(); open('{"a":1}'); await a.said(/not a newsletter file/);
  a.clearToasts(); open('null'); await a.said(/not a newsletter file/);
  a.clearToasts(); open('{"meta":{},"topics":1}'); await a.said(/not a newsletter file/);
  a.clearToasts(); open('{"meta":{"name":"From file"},"topics":[]}'); await a.said(/Project opened/); assert.equal(a.state.meta.name, 'From file');
  a.clearToasts(); open(['{"stageFile":1,"meta":{"name":"Staged"}}', '{"stageFile":2,"topics":[]}']); await a.said(/Opened 2 stage files/); assert.equal(a.state.meta.name, 'Staged');
  const backup = await a.NL.backup.make(a.state); a.state.meta.name = 'Changed';
  a.clearToasts(); open(backup); await a.said(/Backup restored: \d+ library issues and 0 ideas/); assert.equal(a.state.meta.name, 'Staged');
  a.clearToasts(); a.NL.persist.openFile = async () => { throw new Error('sealed tight'); }; open('{}'); await a.said(/sealed tight/);
  assert.deepEqual(a.errors, []); a.close();
});

test('saving failures, notices, install prompt and leaving the page', async () => {
  const a = await ready();
  const leave = () => { const e = new a.w.Event('beforeunload', { cancelable: true }); a.w.dispatchEvent(e); return e; };
  await wait(400); assert.ok(!leave().defaultPrevented);
  const save = a.NL.persist.saveStages; a.NL.persist.saveStages = async () => { throw new Error('disk'); };
  a.fill('[data-bind="meta.name"]', 'Unsaved'); assert.ok(leave().defaultPrevented);
  await a.said(/Not saved\. Storage may be full/); assert.match(a.$('#saved').textContent, /Not saved: disk/);
  assert.equal(await a.ctx.flush(), false);
  a.$('#saved').remove(); assert.equal(await a.ctx.flush(), false);
  a.NL.persist.saveStages = async () => { a.ctx.save(); }; assert.equal(await a.ctx.flush(), true); assert.ok(leave().defaultPrevented, 'an edit made during a save is still unsaved');
  a.NL.persist.saveStages = save; await a.ctx.flush(); assert.ok(!leave().defaultPrevented);

  const btn = a.$('#installBtn'); a.act('openProject'); a.click('.scrim [data-mbtn=close]');
  await a.ctx.A.install();
  let prompted = 0; const ev = new a.w.Event('beforeinstallprompt', { cancelable: true }); Object.assign(ev, { prompt: () => prompted++, userChoice: Promise.resolve() });
  a.w.dispatchEvent(ev); assert.ok(ev.defaultPrevented); assert.ok(!btn.hidden);
  a.click(btn); await until(() => btn.hidden); assert.equal(prompted, 1);
  btn.hidden = false; a.w.dispatchEvent(new a.w.Event('appinstalled')); assert.ok(btn.hidden); await a.said(/Installed/);
  a.clearToasts(); a.ctx.toast('quick'); a.ctx.toast('slow', true); await wait(2900); assert.deepEqual(a.toasts(), ['slow']); await wait(3300); assert.deepEqual(a.toasts(), []);
  const p = a.ctx.modal('Plain', '<p>x</p>', [{ id: 'ok', label: 'OK' }]); a.key('Escape'); assert.equal((await p).id, 'cancel');
  const q = a.ctx.modal('Default', '<p>x</p>'); a.click('.scrim [data-mbtn=close]'); assert.equal((await q).id, 'close');
  const r = a.ctx.modal('Fields', '<input type="checkbox" name="c" checked><input name="t" value="v">', []); a.$('.scrim .acts').innerHTML = '<button data-mbtn="ok">ok</button>'; a.click('[data-mbtn=ok]');
  assert.deepEqual({ ...(await r).el._values }, { c: true, t: 'v' });
  assert.equal(a.ctx.getPath('nothing.here.at.all'), undefined);
  assert.deepEqual({ ...a.ctx.merge({ meta: { a: 1 }, subscribers: [], delivery: { consent: true } }, { meta: { b: 2 }, subscribers: [{ email: 'e' }, { email: 'f', consent: 'asked' }], delivery: null }).meta }, { a: 1, b: 2 });
  const m = a.ctx.merge({ subscribers: [], delivery: {} }, { subscribers: [{ email: 'e', source: 'mine' }] }); assert.equal(m.subscribers[0].consent, 'unknown'); assert.equal(m.subscribers[0].source, 'mine');
  const c = a.ctx.merge({ subscribers: [], delivery: { consent: true } }, { subscribers: [{ email: 'e' }] }); assert.equal(c.subscribers[0].consent, 'confirmed'); assert.equal(c.subscribers[0].source, 'Added before permission tracking');
  assert.equal(a.ctx.merge({ x: { y: 1 }, subscribers: [] }, { x: 'text' }).x.y, 1);
  a.ctx.prefs.appColors = { id: 'custom', primary: '#ff0000', secondary: '#00ff00', success: '#0000ff', link: '#ffff00', darkBg: '#000000', lightBg: '#ffffff' };
  a.ctx.applyAppTheme(); assert.equal(a.ctx.prefs.appColors, undefined); assert.equal(a.ctx.prefs.appColorsBy.dark.primary, '#ff0000');
  a.$('#themeName').remove(); a.$('#themeStrip').remove(); a.$('meta[name=theme-color]').remove(); a.ctx.applyAppTheme();
  a.$('#undoBtn').remove(); a.$('#redoBtn').remove(); a.ctx.renderStage();
  assert.deepEqual(a.errors, []); a.close();
});
