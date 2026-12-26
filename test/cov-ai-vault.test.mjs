/* The vault: its localStorage fallback, storage failures, reset PIN choice and sealed files. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { openApp, read, root } from './app.mjs';

const list = async (V, p = '') => [...await V.files.list(p)];

test('where IndexedDB is off, everything is kept encrypted in localStorage', async () => {
  const throwing = { open() { throw new Error('off'); } };
  const failing = { open() { const rq = {}; setTimeout(() => rq.onerror(), 0); return rq; } };
  for (const idb of [throwing, failing]) {
    const a = await openApp({ idb }), V = a.NL.vault;
    await V.create('a@b.co', '48151623');
    await V.writeJSON('note.json', { secret: 'Gazette' });
    assert.equal((await V.readJSON('note.json')).secret, 'Gazette');
    assert.equal(await V.readJSON('none.json'), null);
    assert.ok(Object.keys(a.local()).some(k => k.startsWith('cnc-vault/users/') && k.endsWith('/note.json')));
    assert.doesNotMatch(JSON.stringify(a.local()), /Gazette/);
    assert.equal((await list(V, 'users/')).length, 2);
    await V.removeFile('note.json'); assert.equal((await list(V)).length, 1);
    await V.writeJSON('two.json', 1); await V.wipeUserData(); assert.equal((await list(V)).length, 1, 'the sign-in stays');
    a.close();
  }
});

test('a refused storage transaction is an error, not an empty result', async () => {
  for (const [event, error, message] of [['onerror', new Error('Quota full'), /Quota full/], ['onabort', null, /Storage refused the change/]]) {
    const indexedDB = { open() {
      const rq = {};
      rq.result = { transaction() { const t = { error, objectStore: () => ({ getAllKeys: () => ({}) }) }; setTimeout(() => t[event](), 0); return t; } };
      setTimeout(() => rq.onsuccess(), 0); return rq;
    } };
    const ctx = vm.createContext({ indexedDB }); ctx.window = ctx;
    new vm.Script(read('js/vault.js'), { filename: fileURLToPath(new URL('js/vault.js', root)) }).runInContext(ctx);
    await assert.rejects(ctx.NL.vault.hasUsers(), message);
  }
});

test('the reset PIN is never the PIN, a simple pattern, or another user\'s reset PIN', async () => {
  const a = await openApp(), V = a.NL.vault, c = a.w.crypto, queue = [];
  c.getRandomValues = arr => { if (arr.length === 8 && queue.length) { arr.set([...queue.shift()].map(Number)); return arr; } return Object.getPrototypeOf(c).getRandomValues.call(c, arr); };
  try {
    queue.push('31415926');
    assert.equal(await V.create('one@x.co', '48151623'), '31415926');
    queue.push('27182818', '12345678', '31415926', '16180339');
    assert.equal(await V.create('two@x.co', '27182818'), '16180339');
    assert.equal(queue.length, 0);
  } finally { delete c.getRandomValues; }
  for (const p of ['11111111', '12345678', '87654321', '12121212', '20262026']) assert.equal(V.weakPin(p), true, p);
  assert.equal(V.weakPin('48151623'), false);
  a.close();
});

test('creating a user checks the email and duplicates, and asks to keep storage if it can', async () => {
  const a = await openApp(), V = a.NL.vault;
  await assert.rejects(V.create('not-an-email', '48151623'), /valid email/);
  await assert.rejects(V.readJSON('x'), /Sign in first/);
  assert.equal(V.user, null);
  let asked = 0;
  const storage = value => Object.defineProperty(a.w.navigator, 'storage', { get: value, configurable: true });
  storage(() => ({ persist() { asked++; } })); await V.create('a@x.co', '48151623'); assert.equal(asked, 1);
  storage(() => ({})); await V.create('b@x.co', '48151623');
  storage(() => { throw new Error('blocked'); }); await V.create('c@x.co', '48151623');
  await assert.rejects(V.create(' A@X.co', '48151623'), /already has a PIN/);
  await assert.rejects(V.signIn('nobody@x.co', '48151623'), /No user with that email/);
  assert.equal(V.user.email, 'c@x.co');
  a.close();
});

test('a damaged file says so, and a sealed file from another user needs their PIN', async () => {
  const a = await openApp(), V = a.NL.vault;
  await V.create('one@x.co', '48151623');
  await V.files.write('users/' + V.user.id + '/bad.json', '{"iv":"AA==","ct":"AA=="}');
  await assert.rejects(V.readJSON('bad.json'), e => e.damaged === true && /bad\.json is damaged/.test(e.message));
  const env = JSON.parse(await V.seal({ n: 1 }));
  assert.equal(V.isSealed(env), true); assert.equal(V.isSealed(null), false); assert.equal(V.isSealed({}), false);
  assert.equal((await V.unseal(env, () => assert.fail('own file needs no PIN'))).n, 1);
  await V.create('two@x.co', '27182818');
  await assert.rejects(V.unseal(env, async () => null), /A PIN is needed/);
  await assert.rejects(V.unseal(env, async () => '00000001'), /did not open the file/);
  assert.equal((await V.unseal(env, async () => ' 48151623 ')).n, 1);
  a.close();
});
