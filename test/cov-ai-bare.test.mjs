/* Each module on its own, in an empty global: it creates its namespace and works without the rest of the app. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { read, root } from './app.mjs';

function load(file, globals = {}) {
  const listeners = {};
  const ctx = vm.createContext(Object.assign({ document: { addEventListener(t, f) { listeners[t] = f; }, getElementById: () => null }, setInterval() {} }, globals));
  ctx.window = ctx;
  new vm.Script(read(file), { filename: fileURLToPath(new URL(file, root)) }).runInContext(ctx);
  return { ctx, listeners };
}

test('integrations.js alone offers the key slots and leaves sample data and delivery methods alone', () => {
  const { ctx } = load('js/integrations.js');
  assert.equal(ctx.NL.keySlot('openai').base, 'https://api.openai.com/v1');
  assert.equal(ctx.NL.keySlot('nope'), null);
  assert.equal(ctx.NL.sampleState, undefined);
});

test('account.js and persistence.js alone register their extensions', () => {
  for (const f of ['js/account.js', 'js/persistence.js']) assert.equal(load(f).ctx.NL.ext.length, 1, f);
});

test('vault.js alone refuses to make a user where the browser has no Web Crypto', async () => {
  for (const crypto of [undefined, {}]) await assert.rejects(load('js/vault.js', { crypto }).ctx.NL.vault.create('a@b.co', '48151623'), /blocks encryption/);
});

test('auth.js alone locks after 15 idle minutes by default and reloads the page to lock', async () => {
  let reloads = 0;
  const { ctx } = load('js/auth.js', { location: { reload() { reloads++; } } });
  assert.equal(ctx.NL.auth.idleMinutes(), 15);
  assert.equal(await ctx.NL.auth.lock(), true);
  assert.equal(reloads, 1);
});
