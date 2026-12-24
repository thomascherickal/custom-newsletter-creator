import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto as c } from 'node:crypto';
import { openApp, until, wait } from './app.mjs';

const allFiles = async a => Promise.all((await a.NL.vault.files.list('')).map(async p => [p, await a.NL.vault.files.read(p)]));

test('first run sets an 8-digit PIN, shows a reset PIN once, and saves nothing readable', async () => {
  const a = await openApp();
  assert.equal(a.$('#authTitle').textContent, 'Set up your PIN');
  const code = await a.signUp();
  assert.match(code, /^\d{8}$/);
  await a.ready();
  assert.equal(a.$('#authGate').hidden, true);
  a.fill('[data-bind="meta.name"]', 'Secret Gazette'); await wait(700);
  const dump = JSON.stringify([await allFiles(a), a.local()].map(x => JSON.stringify(x)));
  for (const s of ['Secret Gazette', 'reader.one@example.com', '48151623', code]) assert.ok(!dump.includes(s), s + ' must not be readable');
  assert.ok(!JSON.stringify(await allFiles(a)).includes('thomas@example.com'));
  assert.deepEqual(a.errors, []); a.close();
});

test('the draft survives a reload, and a wrong PIN does not open it', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  a.fill('[data-bind="meta.name"]', 'Morning Post'); a.act('lockApp'); await until(() => a.reloads === 1, 'reload');
  const b = await openApp({ idb: a.idb, local: a.local() });
  assert.equal(b.$('#authTitle').textContent, 'Sign in');
  b.fill('#authPin', '99887766'); b.submit(); await until(() => b.$('#authErr').textContent === 'Wrong PIN.', 'error');
  assert.ok(b.w.document.body.hasAttribute('data-locked'));
  await b.signIn(); await b.continueDraft();
  assert.equal(b.$('[data-bind="meta.name"]').value, 'Morning Post');
  a.close(); b.close();
});

test('a forgotten PIN is reset with the reset PIN; both old numbers stop working', async () => {
  const a = await openApp(); const code = await a.signUp(); await a.ready();
  a.fill('[data-bind="meta.name"]', 'Kept Weekly'); await a.w.NL.auth.lock();
  const V = a.NL.vault, next = await V.resetPin('thomas@example.com', code, '27182818');
  assert.notEqual(next, code);
  await assert.rejects(V.signIn('thomas@example.com', '48151623'), /Wrong PIN/);
  await assert.rejects(V.resetPin('thomas@example.com', code, '31415926'), /does not match/);
  await V.signIn('THOMAS@example.com ', '27182818');
  assert.equal((await V.readJSON('store/stage-1.json')).meta.name, 'Kept Weekly');
  a.close();
});

test('the reset screen works end to end', async () => {
  const a = await openApp(); const code = await a.signUp(); await a.ready(); await a.NL.auth.lock();
  const b = await openApp({ idb: a.idb, local: a.local() });
  b.click('#authCard [data-mode=forgot]');
  b.fill('#authCode', code); b.fill('#authPin', '27182818'); b.fill('#authAgain', '27182818'); b.submit();
  await until(() => b.$('#resetPin'), 'new reset PIN');
  b.$('#resetSaved').click(); b.$('#resetDone').click(); await b.continueDraft();
  assert.deepEqual(b.errors, []); a.close(); b.close();
});

test('five wrong tries start a wait that a reload does not clear', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  const b = await openApp({ idb: a.idb, local: a.local() });
  for (let i = 0; i < 5; i++) { b.fill('#authPin', '9988776' + i); b.submit(); await until(() => /Wrong|Wait/.test(b.$('#authErr').textContent) && !/One moment/.test(b.$('#authSubmit').textContent), 'answer ' + i); if (i < 4) b.$('#authErr').textContent = ''; }
  assert.match(b.$('#authErr').textContent, /Wait \d+ seconds/);
  const d = await openApp({ idb: a.idb, local: b.local() });
  assert.match(d.$('#authErr').textContent, /Wait \d+ seconds/); assert.equal(d.$('#authSubmit').disabled, true);
  a.close(); b.close(); d.close();
});

test('only 8 digits are required: simple PINs work, and random PINs are 8 digits', async () => {
  const a = await openApp(), V = a.NL.vault;
  for (const p of ['1234567', '123456789', '1234abcd', '']) await assert.rejects(V.create('x@y.com', p), /PIN/, p);
  const simple = ['11111111', '12345678', '87654321', '12121212', '20262026', '00000000'];
  for (const [i, p] of simple.entries()) { await V.create('s' + i + '@y.com', p); await V.signIn('s' + i + '@y.com', p); }
  for (let i = 0; i < 200; i++) assert.match(V.randomPin(), /^\d{8}$/);
  a.close();
});

test('two users on one device cannot read each other, and removing one leaves the other', async () => {
  const a = await openApp(), V = a.NL.vault;
  await V.create('one@x.com', '48151623'); await V.writeJSON('note.json', { who: 'one' });
  await V.create('two@x.com', '48151623'); assert.equal(await V.readJSON('note.json'), null);
  await assert.rejects(V.removeUser('00000001'), /not right/); await V.removeUser('48151623');
  await V.signIn('one@x.com', '48151623'); assert.equal((await V.readJSON('note.json')).who, 'one');
  await assert.rejects(V.signIn('two@x.com', '48151623'), /No user/);
  a.close();
});

/* Files in the format written by the password version of the app. */
const hex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
async function oldStages(password, payloads) {
  const base = await c.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt: hex('7a4f19c20e8b4d63a15c9e02f384b716'), iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const out = {};
  for (const [n, p] of Object.entries(payloads)) {
    const iv = c.getRandomValues(new Uint8Array(12));
    out['store/stage-' + n + '.json'] = JSON.stringify({ v: 1, alg: 'AES-GCM', store: 'store', iv: Buffer.from(iv).toString('hex'), ct: Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(p)))).toString('base64') });
  }
  return { files: out, raw: Buffer.from(await c.subtle.exportKey('raw', key)).toString('base64') };
}
const old = { 1: { stageFile: 1, meta: { name: 'Old Gazette', issue: 7 } }, 6: { stageFile: 6, meta: { subject: 'Hello again' } } };

test('work from the password version moves in after asking for the old password, then the old copy goes', async () => {
  const { files } = await oldStages('correct horse', old);
  const a = await openApp({ local: files }); await a.signUp();
  await until(() => a.$('#oldPass'), 'old password screen');
  a.$('#oldPass').value = 'wrong'; a.$('#oldForm').dispatchEvent(new a.w.Event('submit', { cancelable: true, bubbles: true }));
  await until(() => /did not open/.test(a.$('#authErr').textContent), 'refusal');
  assert.ok(a.w.localStorage.getItem('store/stage-1.json'), 'old copy stays after a wrong password');
  a.$('#oldPass').value = 'correct horse'; a.$('#oldForm').dispatchEvent(new a.w.Event('submit', { cancelable: true, bubbles: true }));
  await a.continueDraft();
  assert.equal(a.$('[data-bind="meta.name"]').value, 'Old Gazette');
  assert.equal(a.w.localStorage.getItem('store/stage-1.json'), null);
  a.close();
});

test('remembered old keys and plain old drafts move in without a question', async () => {
  const { files, raw } = await oldStages('pw', old);
  const a = await openApp({ local: { ...files, cnc_enc_v1: raw, cnc_auth_v1: 'x' } }); await a.signUp(); await a.continueDraft();
  assert.equal(a.$('[data-bind="meta.name"]').value, 'Old Gazette');
  assert.equal(a.w.localStorage.getItem('cnc_enc_v1'), null);
  const s = a.NL.sampleState(); s.meta.name = 'Plain Times';
  const b = await openApp({ local: { 'cnc-state-v1': JSON.stringify(s) } }); await b.signUp(); await b.continueDraft();
  assert.equal(b.$('[data-bind="meta.name"]').value, 'Plain Times'); assert.equal(b.w.localStorage.getItem('cnc-state-v1'), null);
  a.close(); b.close();
});

test('the app locks itself when idle', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  a.NL.auth.idle(); assert.equal(a.reloads, 0);
  const now = a.w.Date.now; a.w.Date.now = () => now() + 16 * 60000; a.NL.auth.idle(); a.w.Date.now = now;
  await until(() => a.reloads === 1, 'lock'); a.close();
});
