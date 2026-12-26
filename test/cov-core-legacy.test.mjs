/* Work saved by versions before PIN sign-in, against fake browser storage and real Web Crypto. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { read, root } from './app.mjs';

const PASSWORD = 'old pass', SALT = Buffer.from('7a4f19c20e8b4d63a15c9e02f384b716', 'hex');
const b64 = v => Buffer.from(v).toString('base64');
const plain = v => JSON.parse(JSON.stringify(v));

async function keyFor(password) {
  const base = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt: SALT, iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
async function seal(value, key) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { alg: 'AES-GCM', iv: Buffer.from(iv).toString('hex'), ct: b64(ct) };
}
const store = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { m, getItem: k => (m.has(k) ? m.get(k) : null), removeItem: k => { m.delete(k); } };
};
const blocked = { getItem() { throw new Error('off'); }, removeItem() { throw new Error('off'); } };

/* files: what the old version left in the private file system (null: no file system at all) */
function load({ local = store(), session = store(), files = null, keep = () => true } = {}) {
  const saved = {};
  const dir = files && {
    getFileHandle: async n => { if (!(n in files)) throw new Error('NotFound'); return { getFile: async () => ({ text: async () => files[n] }) }; },
    removeEntry: async n => { if (!(n in files)) throw new Error('NotFound'); delete files[n]; }
  };
  const NL = {
    sampleState: () => ({ sample: true }),
    persist: {
      savePayloads: async p => { for (const n of Object.keys(p)) if (keep(n)) saved[n] = p[n]; },
      saveStages: async s => { if (keep('1')) saved[1] = s; },
      loadStages: async () => ({ stages: saved })
    }
  };
  const sandbox = {
    NL, localStorage: local, sessionStorage: session, crypto: webcrypto, atob, TextEncoder, TextDecoder,
    navigator: dir ? { storage: { getDirectory: async () => ({ getDirectoryHandle: async () => dir }) } } : {}
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  new vm.Script(read('js/legacy.js'), { filename: fileURLToPath(new URL('js/legacy.js', root)) }).runInContext(ctx);
  return { legacy: ctx.NL.legacy, saved, local, session, files };
}

test('nothing to move: no file system, or storage switched off', async () => {
  const a = load();
  assert.equal(await a.legacy.find(), null);
  assert.equal(await a.legacy.migrate(), 'none');
  assert.equal(await load({ local: blocked, session: blocked }).legacy.find(), null);
});

test('plain state is copied over the sample, then removed with the old keys', async () => {
  const a = load({ local: store({ 'cnc-state-v1': '{"mine":1}', cnc_auth_v1: 'x' }), session: store({ cnc_enc_v1: 'y' }) });
  assert.equal(await a.legacy.migrate(), 'done');
  assert.deepEqual(plain(a.saved[1]), { sample: true, mine: 1 });
  assert.equal(a.local.m.size, 0); assert.equal(a.session.m.size, 0);
});

test('encrypted stages open with the old password, from files and from session storage', async () => {
  const key = await keyFor(PASSWORD);
  const files = { 'stage-1.json': JSON.stringify(await seal({ n: 1 }, key)) };
  const a = load({ files, session: store({ 'store/stage-2.json': '{"n":2}' }) });
  assert.equal(await a.legacy.migrate(PASSWORD), 'done');
  assert.deepEqual(plain(a.saved), { 1: { n: 1 }, 2: { n: 2 } });
  assert.deepEqual(files, {});
});

test('a locked copy asks for the password and is left in place', async () => {
  const sealed = JSON.stringify(await seal({ n: 1 }, await keyFor(PASSWORD)));
  for (const stored of [{}, { cnc_enc_v1: 'short' }]) { // no stored key, and one that cannot be imported
    const a = load({ local: store({ 'store/stage-1.json': sealed, ...stored }) });
    assert.equal(await a.legacy.migrate(), 'password');
    assert.equal(a.local.m.get('store/stage-1.json'), sealed); assert.deepEqual(a.saved, {});
  }
});

test('when only some stages open, the old keys and the unread stage are kept', async () => {
  const files = { 'stage-1.json': '{"n":1}', 'stage-2.json': 'broken' };
  const a = load({ files, local: store({ cnc_auth_v1: 'x' }) });
  assert.equal(await a.legacy.migrate(), 'done');
  assert.deepEqual(Object.keys(files), ['stage-2.json']);
  assert.equal(a.local.m.get('cnc_auth_v1'), 'x');
});

test('the stored key opens old stages without a password', async () => {
  const key = await keyFor(PASSWORD), raw = b64(await webcrypto.subtle.exportKey('raw', key));
  const a = load({ local: store({ cnc_enc_v1: raw, 'store/stage-4.json': JSON.stringify(await seal({ n: 4 }, key)) }) });
  assert.equal(await a.legacy.migrate(), 'done');
  assert.deepEqual(plain(a.saved), { 4: { n: 4 } });
});

test('a copy that cannot be read back leaves the earlier work untouched', async () => {
  for (const init of [{ 'store/stage-3.json': '{"n":3}' }, { 'cnc-state-v1': '{}' }]) {
    const a = load({ local: store(init), keep: () => false });
    await assert.rejects(a.legacy.migrate(), /could not be checked/);
    assert.equal(a.local.m.size, 1);
  }
});

test('storage that refuses to delete does not undo a finished move', async () => {
  const local = store({ 'store/stage-1.json': '{"n":1}' });
  local.removeItem = () => { throw new Error('off'); };
  const a = load({ local, files: {} });
  assert.equal(await a.legacy.migrate(), 'done');
  assert.deepEqual(plain(a.saved), { 1: { n: 1 } });
});

test('only old-style envelopes count as locked', () => {
  const { legacy } = load();
  assert.equal(legacy.isLocked({ alg: 'AES-GCM', ct: 'x' }), true);
  for (const env of [null, {}, { alg: 'AES-GCM' }, { alg: 'AES-GCM', ct: 'x', format: 'new' }]) assert.equal(legacy.isLocked(env), false);
});

test('opening an old file uses the stored key, else asks for the old password', async () => {
  const key = await keyFor(PASSWORD), env = await seal({ hello: 'there' }, key);
  const never = () => { throw new Error('asked'); };
  const withKey = load({ local: store({ cnc_enc_v1: b64(await webcrypto.subtle.exportKey('raw', key)) }) });
  assert.deepEqual(plain(await withKey.legacy.openFile(env, never)), { hello: 'there' });
  const wrongKey = load({ local: store({ cnc_enc_v1: b64(new Uint8Array(32)) }) });
  assert.deepEqual(plain(await wrongKey.legacy.openFile(env, async () => PASSWORD)), { hello: 'there' });
  await assert.rejects(load().legacy.openFile(env, async () => null), /old password is needed/);
  await assert.rejects(load().legacy.openFile(env, async () => 'nope'), /did not open/);
});
