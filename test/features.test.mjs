import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, until, wait } from './app.mjs';

const start = async opts => { const a = await openApp(opts); await a.signUp(); await a.ready(); return a; };
const libraryNames = async a => [...(await a.NL.library.list())].map(x => x.name);
async function openFile(a, text) {
  const input = a.$('#fileJson'); Object.defineProperty(input, 'files', { configurable: true, value: [{ text: async () => text }] });
  input.dispatchEvent(new a.w.Event('change'));
}

test('all six stages draw without errors', async () => {
  const a = await start();
  for (let i = 1; i <= 6; i++) { assert.match(a.$('#stage h1').textContent, new RegExp('Stage ' + i)); a.act('next'); }
  assert.deepEqual(a.errors, []); a.close();
});

test('library: opening an issue keeps the current draft and the do-not-email list', async () => {
  const a = await start();
  a.fill('[data-bind="meta.name"]', 'First'); await wait(600);
  a.act('openLibrary'); a.click('#libSave'); await until(() => a.$('[data-lib=open]'), 'saved row');
  const id = a.$('#libList li').dataset.id; a.click('[data-mbtn=close]');
  a.fill('[data-bind="meta.name"]', 'Second'); await wait(600);
  const f = await a.NL.vault.readJSON('store/stage-3.json'); f.suppress = ['reader.one@example.com']; await a.NL.vault.writeJSON('store/stage-3.json', f);
  await a.NL.auth.lock.call(null); await a.NL.vault.writeJSON('store/stage-3.json', f);
  const b = await openApp({ idb: a.idb, local: a.local() }); await b.signIn(); await b.continueDraft();
  b.act('openLibrary'); b.click(await until(() => b.$('li[data-id="' + id + '"] [data-lib=open]'), 'row'));
  await until(() => b.$('[data-bind="meta.name"]').value === 'First', 'opened'); await wait(700);
  assert.deepEqual(await libraryNames(b), ['Second', 'First']);
  const s3 = await b.NL.vault.readJSON('store/stage-3.json');
  assert.ok(!s3.subscribers.some(x => x.email === 'reader.one@example.com'), 'unsubscribed reader stays out');
  assert.deepEqual(b.errors, []); a.close(); b.close();
});

test('starting fresh erases all saved data for the account', async () => {
  const a = await start(); a.fill('[data-bind="meta.name"]', 'Do Not Lose'); await a.NL.auth.lock();
  const b = await openApp({ idb: a.idb, local: a.local() }); await b.signIn();
  b.click(await until(() => b.$('[data-mbtn=fresh]'), 'welcome')); await b.ready();
  assert.deepEqual(await libraryNames(b), []);
  assert.notEqual(b.$('[data-bind="meta.name"]')?.value, 'Do Not Lose'); a.close(); b.close();
});

test('ideas: keep one, then turn it into a section', async () => {
  const a = await start(), n = a.NL.sampleState().topics[0].subs.length;
  a.act('openIdeas'); a.$('#ideaText').value = 'Read this one https://example.com/a?b=1).';
  a.$('#ideaForm').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => a.$('[data-idea=use]'), 'idea'); assert.equal(a.$('#ideaCount').textContent, '1');
  assert.equal(a.$('#ideaList a').href, 'https://example.com/a?b=1');
  a.click('[data-idea=use]'); await until(() => a.$('#ideaCount').textContent === '', 'used'); await wait(500);
  const subs = (await a.NL.vault.readJSON('store/stage-1.json')).topics[0].subs;
  assert.equal(subs.length, n + 1); assert.equal(subs.at(-1).link, 'https://example.com/a?b=1'); a.close();
});

test('a page shared from a phone lands in Ideas and leaves the address bar', async () => {
  const a = await start({ search: '?title=Good+read&url=https%3A%2F%2Fexample.com%2Fx' });
  await until(() => a.$('#ideaCount').textContent === '1', 'idea');
  assert.equal((await a.NL.ideas.list())[0].text, 'Good read'); assert.equal(a.w.location.search, ''); a.close();
});

test('encrypted backup opens on another device with the old PIN, and replaces nothing', async () => {
  const a = await start(); a.fill('[data-bind="meta.name"]', 'Travelling Paper'); await wait(600);
  await a.NL.library.save(a.NL.sampleState(), 'x'); await a.NL.ideas.add('carry me');
  const draft = a.NL.persist.applyStages(a.NL.sampleState(), (await a.NL.persist.loadStages()).stages); draft.kit.apiKey = 'kit_secret'; draft.ai.apiKey = 'sk-secret';
  const file = await a.NL.backup.make(draft); assert.ok(!file.includes('Travelling'));
  const inside = JSON.stringify(await a.NL.vault.unseal(JSON.parse(file), async () => null)); assert.ok(!/kit_secret|sk-secret|apiKey/.test(inside), 'no key in the backup');
  const b = await openApp(); await b.signUp('other@example.com', '27182818'); await b.ready();
  await openFile(b, file);
  const box = await until(() => b.$('.scrim input[name=v]'), 'PIN question'); box.value = '48151623'; b.click('[data-mbtn=ok]');
  await until(() => b.$('[data-bind="meta.name"]').value === 'Travelling Paper', 'draft');
  await until(async () => (await b.NL.library.list()).length === 2, 'library: own draft and restored issue');
  assert.equal((await b.NL.ideas.list()).length, 1);
  await wait(500); assert.doesNotMatch(JSON.stringify(await b.NL.vault.readJSON('store/stage-6.json')), /kit_secret|sk-secret/);
  a.close(); b.close();
});

test('a file that is not a newsletter is refused and changes nothing', async () => {
  const a = await start();
  for (const t of ['not json', '{"a":1}', 'null']) { await openFile(a, t); await until(() => a.$('.toast.bad'), 'refusal'); a.$('.toast.bad').remove(); }
  assert.equal(a.$('[data-bind="meta.name"]').value, 'The Singularity Point'); a.close();
});

test('command palette finds and runs commands from the keyboard', async () => {
  const a = await start(), key = (el, k, o = {}) => el.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
  key(a.w.document.body, 'k', { ctrlKey: true }); const input = a.$('.cmd input');
  input.value = 'app theme play'; input.dispatchEvent(new a.w.Event('input', { bubbles: true }));
  assert.equal(a.$$('.cmd li').length, 1); key(input, 'Enter');
  assert.equal(a.w.document.documentElement.dataset.look, 'playful'); assert.equal(a.$('.scrim'), null); a.close();
});

test('issue score reacts to the issue, and free subject ideas use only its words', async () => {
  const a = await openApp(), Q = a.NL.quality, s = a.NL.sampleState(), before = Q.review(s);
  assert.equal(before.items.reduce((n, x) => n + x.points, 0), 100);
  s.meta.subject = 'BUY NOW!!'; assert.ok(Q.review(s).score <= before.score - 30);
  s.style.textOverride = '#0e0d09'; assert.ok(Q.review(s).items.some(x => /too close in colour/.test(x.text)));
  assert.ok(Q.readingEase('The cat sat on the mat. '.repeat(10)) > 90);
  assert.ok(Q.readingEase('Organisational interdependencies necessitate comprehensive administrative reconsideration. '.repeat(6)) < 20);
  const o = Q.subjects(a.NL.sampleState()); assert.ok(o.length >= 4); assert.equal(o[0].subject, 'Give the model a role and a reader');
  s.topics = []; assert.equal(Q.subjects(s).length, 0); a.close();
});

test('planner handles month ends and writes a valid calendar', async () => {
  const a = await openApp(), P = a.NL.planner, s = a.NL.sampleState();
  s.meta.date = '2027-01-31'; s.delivery.frequency = 'monthly';
  assert.deepEqual([...P.dates(s, 4)].map(x => x.date), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  s.delivery.frequency = 'fortnightly'; assert.equal(P.dates(s, 2)[1].date, '2027-02-14');
  s.delivery.frequency = 'one-off'; assert.equal(P.dates(s, 6).length, 1);
  s.meta.name = 'Tea, scones; and a very long newsletter name that has to be folded \u2603 somewhere';
  const ics = P.ics(s, P.dates(s, 1));
  assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); assert.match(ics.replace(/\r\n /g, ''), /SUMMARY:Send Tea\\, scones\\; and/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201/); a.close();
});

test('only API-key routes exist: copy-and-paste and Chrome built-in AI are refused', async () => {
  const a = await openApp();
  a.w.LanguageModel = { availability: async () => 'available', create: async () => { throw new Error('must not be used'); } };
  for (const provider of ['chrome', 'manual']) await assert.rejects(a.NL.ai.complete('hi', { provider, model: 'x' }), /Choose a model/);
  assert.equal(a.NL.ai.manualHandler, undefined); assert.equal(a.NL.ai.chrome, undefined); a.close();
});
