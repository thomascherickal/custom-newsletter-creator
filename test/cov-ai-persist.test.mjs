/* Stage files: what goes in them, saving, opening, and the other-tab warning. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, until, wait } from './app.mjs';

const start = async (before) => { const a = await openApp(); before?.(a); await a.signUp(); await a.ready(); return a; };

test('a bare state still splits into six stage files, without secrets', async () => {
  const a = await openApp(), P = a.NL.persist;
  const p = P.stagePayloads({ extra: { token: 't', list: [{ password: 'p', ok: 1 }] }, apiKey: 'k' });
  assert.equal(p[1].meta.name, undefined);
  assert.equal(JSON.stringify(p[6].extra), '{"list":[{"ok":1}]}'); assert.ok(!('apiKey' in p[6]));
  assert.equal(JSON.stringify(P.withoutKeys({ a: 1 })), '{"a":1}');
  const kept = P.stagePayloads({ meta: { novel: 'n' }, kit: { apiKey: 'k', remember: true }, ai: { apiKey: 'k', remember: true } });
  assert.equal(kept[6].meta.novel, 'n'); assert.equal(kept[6].kit.apiKey, 'k'); assert.equal(kept[6].ai.apiKey, 'k');
  const out = P.applyStages({ meta: { a: 1 }, x: 1 }, { 1: null, 2: 'junk', 3: { stageFile: 3, savedAt: 's', x: 2 } });
  assert.equal(JSON.stringify(out), '{"meta":{"a":1},"x":2}');
  assert.equal(P.applyStages({ x: 1 }, { 1: { x: 2 } }, (o, n) => o + n).x, 3);
  a.close();
});

test('stage files download sealed and without keys, open again, and can be cleared', async () => {
  const a = await start(), P = a.NL.persist, files = [];
  const state = a.NL.sampleState(); state.kit.apiKey = 'kit_SECRET';
  await P.downloadStages(state, async (name, type, text) => files.push({ name, type, text }));
  await P.downloadStages(state, async name => files.push({ name }), 'mine');
  assert.equal(files[0].name, 'newsletter-stage-1.json'); assert.equal(files[11].name, 'mine-stage-6.json');
  const six = await P.openFile(files[5].text);
  assert.equal(six.stageFile, 6); assert.equal(six.kit.apiKey, '');
  assert.equal((await P.openFile('{"a":1}')).a, 1);
  a.NL.legacy.openFile = async (env, ask) => ({ old: env.alg, asked: ask });
  assert.equal((await P.openFile('{"alg":"AES-GCM","ct":"x"}', 'q')).old, 'AES-GCM');
  await P.savePayloads({ 2: { stageFile: 2, note: 'x' } });
  assert.equal((await P.loadStages()).stages[2].note, 'x');
  await P.clearStages();
  assert.equal((await P.loadStages()).found, false);
  a.close();
});

test('a damaged stage file is reported; a storage failure is passed on', async () => {
  const a = await start(), P = a.NL.persist, V = a.NL.vault;
  await V.files.write('users/' + V.user.id + '/store/stage-3.json', 'garbage');
  assert.equal(JSON.stringify((await P.loadStages()).broken), '[3]');
  V.readJSON = async () => { throw new Error('Storage refused'); };
  await assert.rejects(P.loadStages(), /Storage refused/);
  a.close();
});

test('a save from another tab of the same user warns once a minute', async () => {
  const sent = []; let chan;
  const a = await start(x => { x.w.BroadcastChannel = class { constructor() { chan = this; } postMessage(m) { sent.push(m); } }; });
  await until(() => sent.some(m => m.kind === 'save'), 'save announced');
  const user = a.NL.vault.user.id, tab = sent[0].tab;
  let warned = 0; const P = a.NL.persist, shown = P.onOtherTab; P.onOtherTab = () => warned++;
  const from = data => chan.onmessage({ data });
  sent.length = 0;
  from(null); from({ user: 'someone else', tab: 'z', kind: 'save' }); from({ user, tab, kind: 'save' });
  assert.equal(warned, 0); assert.equal(sent.length, 0);
  from({ user, tab: 'other', kind: 'save' });
  assert.equal(warned, 1); assert.equal(sent[0].kind, 'here');
  from({ user, tab: 'other', kind: 'here' }); assert.equal(warned, 1); assert.equal(sent.length, 1);
  P.onOtherTab = shown; shown(); assert.match(a.$$('.toast.bad').at(-1).textContent, /also open in another tab/);
  chan.postMessage = () => { throw new Error('closed'); };
  const s = a.NL.sampleState(); s.meta.name = 'Changed'; await P.saveStages(s);
  assert.equal((await P.loadStages()).stages[1].meta.name, 'Changed');
  a.close();
});

test('saving works where BroadcastChannel is missing or refused, and after sign-out it announces nothing', async () => {
  for (const Channel of [undefined, class { constructor() { throw new Error('blocked'); } }]) {
    const a = await start(x => { x.w.BroadcastChannel = Channel; });
    assert.equal((await a.NL.persist.loadStages()).found, true);
    a.close();
  }
  const sent = [];
  const a = await start(x => { x.w.BroadcastChannel = class { postMessage(m) { sent.push(m); } }; });
  await wait(400); sent.length = 0;
  const V = a.NL.vault; V.writeJSON = async () => {};
  Object.defineProperty(V, 'user', { get: () => null, configurable: true });
  await a.NL.persist.saveStages(a.NL.sampleState());
  assert.equal(sent.length, 0);
  a.close();
});
