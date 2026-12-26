/* js/app.js: what happens while the app loads, and after sign-in. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, start, until, wait } from './cov-app-harness.test.mjs';

test('a hash in the address opens that stage', async () => {
  const a = await start({ hash: '#stage-3' }); assert.match(a.$('#stage h1').textContent, /Stage 3/); a.close();
});

test('damaged or blocked preferences fall back to defaults', async () => {
  const a = await boot({ local: { 'cnc-prefs-v1': 'not json' } }); assert.deepEqual({ ...a.ctx.prefs.appColorsBy }, {}); assert.equal(a.ctx.prefs.device, undefined); a.close();
  const b = await boot({ before: w => { const get = w.Storage.prototype.getItem, set = w.Storage.prototype.setItem; w.Storage.prototype.getItem = function (k) { if (k === 'cnc-prefs-v1') throw new Error('off'); return get.call(this, k); }; w.Storage.prototype.setItem = function (k, v) { if (k === 'cnc-prefs-v1') throw new Error('off'); return set.call(this, k, v); }; } });
  b.ctx.savePrefs(); assert.equal(b.ctx.savePrefs(), false); assert.deepEqual(b.errors, []); b.close();
});

test('the service worker is registered on load, but not inside claude.ai', async () => {
  const reg = [];
  const sw = w => Object.defineProperty(w.navigator, 'serviceWorker', { configurable: true, value: { register: u => { reg.push(u); return Promise.reject(new Error('x')); } } });
  const a = await boot({ before: sw }); a.w.dispatchEvent(new a.w.Event('load')); await wait(20); assert.ok(reg.length && reg.every(u => u === 'sw.js')); a.close();
  const seen = reg.length;
  const got = { save: async () => {} };
  const b = await boot({ before: w => { sw(w); w.claude = { use: async n => (n === 'downloads' ? got : null) }; } });
  b.w.dispatchEvent(new b.w.Event('load')); await wait(20); assert.equal(reg.length, seen); assert.equal(b.w.NL.cap.downloads, got); b.close();
  const c = await boot({ before: w => { w.claude = { use: async () => null }; } }); await wait(10); assert.equal(c.w.NL.cap.downloads, undefined); c.close();
  const d = await boot({ before: w => { w.claude = { use: async () => { throw new Error('no'); } }; } }); await wait(10); assert.deepEqual(d.errors, []); d.close();
  const e = await boot({ before: w => { sw(w); }, url: 'https://app.test/' }); e.close();
});

test('an odd address leaves the preview without an asset base', async () => {
  const a = await start(); const U = a.w.URL;
  a.w.URL = function () { throw new Error('no base'); };
  a.goto(5); a.w.URL = U; await wait(150); assert.match(a.$('#pv').srcdoc, /<html/i); a.close();
});

test('a failed sign-in screen says why', async () => {
  const a = await boot({ beforeApp: w => { w.NL.auth.start = async () => { throw new Error('no crypto here'); }; } });
  await a.said(/no crypto here/); a.close();
});

/* sign in once, lock, then open again on the same device */
async function again(opts = {}) {
  const a = await start(); a.ctx.state.meta.name = 'Saved Name'; a.ctx.state.stage = 3; await a.ctx.flush();
  const b = await boot(Object.assign({ idb: a.idb, local: a.local() }, opts)); b.close0 = () => { a.close(); b.close(); };
  return b;
}

test('welcome back continues where you left off, naming any damaged stage', async () => {
  const b = await again();
  await b.signIn(); await b.answer('Welcome back', 'restore'); await b.ready();
  assert.equal(b.state.meta.name, 'Saved Name'); assert.equal(b.state.stage, 3); b.close0();
  const c = await again({ hash: '#stage-2' });
  const load = c.w.NL.persist.loadStages; c.w.NL.persist.loadStages = async () => Object.assign(await load(), { broken: [4] });
  await c.signIn(); const m = await c.modal('Welcome back'); assert.match(m.textContent, /Stage 4 could not be read/);
  c.click('.scrim [data-mbtn=restore]'); await c.ready(); assert.equal(c.state.stage, 2); c.close0();
});

test('start fresh erases local data; if it cannot, the draft is kept', async () => {
  const b = await again(); b.w.localStorage.setItem('cnc-other', '1'); b.w.localStorage.setItem('unrelated', '1');
  await b.signIn(); await b.answer('Welcome back', 'fresh'); await b.ready();
  assert.equal(b.state.meta.name, 'My Newsletter'); assert.equal(b.w.localStorage.getItem('cnc-other'), null); assert.equal(b.w.localStorage.getItem('unrelated'), '1'); assert.ok(b.w.localStorage.getItem('cnc-last-email')); b.close0();

  const c = await again(); const rm = c.w.Storage.prototype.removeItem;
  c.w.localStorage.setItem('cnc-other', '1'); c.w.Storage.prototype.removeItem = function () { throw new Error('storage off'); };
  await c.signIn(); await c.answer('Welcome back', 'fresh'); await c.ready(); assert.equal(c.state.meta.name, 'My Newsletter'); c.w.Storage.prototype.removeItem = rm; c.close0();

  for (const hash of ['', '#stage-5']) {
    const d = await again({ hash });
    d.w.NL.vault.wipeUserData = async () => { throw new Error('locked file'); };
    await d.signIn(); await d.answer('Welcome back', 'fresh'); await d.said(/draft was kept: locked file/);
    assert.equal(d.state.meta.name, 'Saved Name'); assert.equal(d.state.stage, hash ? 5 : 3); d.close0();
  }
});

test('a draft without a stage opens at stage 1, and old saved keys move into the vault', async () => {
  for (const mode of ['restore', 'fail']) {
    const b = await again();
    const load = b.w.NL.persist.loadStages;
    b.w.NL.persist.loadStages = async () => { const r = await load(); Object.values(r.stages).forEach(p => { delete p.stage; }); r.stages[6].kit = { apiKey: 'kit_old' }; return r; };
    const apply = b.w.NL.persist.applyStages; b.w.NL.persist.applyStages = (...x) => Object.assign(apply(...x), { stage: 0 });
    if (mode === 'fail') b.w.NL.vault.wipeUserData = async () => { throw new Error('no'); };
    await b.signIn(); await b.answer('Welcome back', mode === 'fail' ? 'fresh' : 'restore'); await b.ready();
    assert.equal(b.state.stage, 1); await b.said(/moved into the encrypted key store/); assert.equal(b.w.NL.keys.key('kit'), 'kit_old'); b.close0();
  }
});

test('a shared page that cannot be kept is reported', async () => {
  const a = await boot({ beforeApp: w => { w.NL.ext.push(c => { c.takeShared = async () => { throw new Error('share lost'); }; }); } });
  await a.signUp(); await a.said(/share lost/); a.close();
});

test('if the work cannot be loaded, nothing changes and the app reloads', async () => {
  const b = await boot({ beforeApp: w => { w.NL.persist.loadStages = async () => { throw new Error('vault damaged'); }; } });
  await b.signUp(); const m = await b.modal('Your work could not be loaded'); assert.match(m.textContent, /vault damaged/);
  b.click('.scrim [data-mbtn=ok]'); await until(() => b.reloads === 1, 'reload');
  assert.equal(await b.ctx.flush(), true, 'nothing is saved before the draft has loaded'); b.close();
});

test('nothing is saved while the app is still locked, and it loads with no extensions registered', async () => {
  const a = await boot(); let saves = 0; a.w.NL.persist.saveStages = async () => { saves++; };
  a.ctx.save(); await wait(320); assert.equal(saves, 0); a.close();
  const b = await boot({ beforeApp: w => { delete w.NL.ext; } }); assert.match(b.$('#stage h1').textContent, /Stage 1/); assert.deepEqual(b.errors, []); b.close();
});

test('an AI action reports a key store that cannot be opened', async () => {
  const a = await start(); a.goto(6); a.act('tab5', '[data-v="ai"]');
  a.w.NL.ai.route = async () => { throw new Error('vault shut'); };
  a.act('aiPolish'); await a.said(/vault shut/); assert.equal(a.$('.scrim'), null); a.close();
});
