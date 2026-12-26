/* The sign-in screen's less common paths: storage off, double submits, the wait, idle lock, earlier work. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, until, wait } from './app.mjs';

const unlocked = a => until(() => !a.w.document.body.hasAttribute('data-locked'), 'unlock');
const errorText = (a, re) => until(() => re.test(a.$('#authErr').textContent), String(re));
/* A device that already has thomas@example.com, showing the sign-in form. */
async function returning(local = {}) {
  const a = await openApp(); await a.NL.vault.create('thomas@example.com', '48151623');
  const b = await openApp({ idb: a.idb, local }); a.close(); return b;
}

test('the new PINs must match, and a second submit while busy is ignored', async () => {
  const a = await openApp(), V = a.NL.vault;
  a.fill('#authEmail', 'a@b.co'); a.fill('#authPin', '48151623'); a.fill('#authAgain', '48151624'); a.submit();
  await errorText(a, /two PINs do not match/); assert.equal(await V.hasUsers(), false);
  let calls = 0; const create = V.create; V.create = (...x) => { calls++; return create(...x); };
  a.fill('#authAgain', '48151623'); a.submit(); a.submit();
  a.click('#authCard [data-mode]');
  await until(() => a.$('#resetPin'), 'reset PIN'); assert.equal(calls, 1);
  a.close();
});

test('a missing field counts as empty, and an error without a message still says something', async () => {
  const a = await returning();
  a.fill('#authEmail', 'thomas@example.com'); a.$('#authPin').remove(); a.submit();
  await errorText(a, /Wrong PIN/);
  a.NL.vault.signIn = async () => { throw {}; };
  a.submit(); await errorText(a, /Something went wrong/);
  assert.equal(a.$('#authSubmit').disabled, false); assert.equal(a.$('#authSubmit').textContent, 'Sign in');
  a.NL.vault.signIn = async () => { a.$('#authSubmit').remove(); throw new Error('Gone'); };
  a.submit(); await errorText(a, /Gone/);
  a.close();
});

test('sign-in works where local storage is off, and damaged try counts are ignored', async () => {
  for (const tries of ['{', 'null']) {
    const a = await returning({ 'cnc-tries': tries });
    assert.equal(a.$('#authSubmit').disabled, false);
    a.close();
  }
  const a = await returning();
  const off = () => { throw new Error('off'); };
  Object.assign(a.w.Storage.prototype, { getItem: off, setItem: off, removeItem: off });
  a.NL.auth.show('login');
  assert.equal(a.$('#authEmail').value, '');
  a.fill('#authEmail', 'thomas@example.com'); a.fill('#authPin', '00000001'); a.submit(); await errorText(a, /Wrong PIN/);
  a.fill('#authPin', '48151623'); a.submit(); await unlocked(a);
  a.close();
});

test('the wait counts down, then the button works again', async () => {
  const a = await returning({ 'cnc-tries': JSON.stringify({ n: 5, until: Date.now() + 900 }) });
  assert.match(a.$('#authErr').textContent, /Wait 1 seconds/); assert.equal(a.$('#authSubmit').disabled, true);
  a.submit(); assert.ok(a.w.document.body.hasAttribute('data-locked'));
  await until(() => a.$('#authErr').textContent === '', 'wait over');
  assert.equal(a.$('#authSubmit').disabled, false);
  a.close();
});

test('the wait can end after the form has gone', async () => {
  const a = await returning({ 'cnc-tries': JSON.stringify({ n: 5, until: Date.now() + 500 }) });
  a.$('#authCard').innerHTML = '';
  await wait(1200);
  assert.deepEqual(a.errors, []); a.close();
});

test('the app locks after the idle time, but not while in use, hidden or signed out', async () => {
  const a = await openApp(), auth = a.NL.auth, real = a.w.Date.now;
  let saves = 0; const later = min => { a.w.Date.now = () => real() + min * 60000; };
  later(60); auth.idle(); await wait(30); assert.equal(a.reloads, 0, 'signed out');
  a.w.Date.now = real;
  await a.signUp(); await a.ready();
  auth.beforeLock = async () => { saves++; return false; };
  auth.idle(); assert.equal(saves, 0);
  later(16);
  Object.defineProperty(a.w.document, 'hidden', { value: true, configurable: true });
  a.w.document.dispatchEvent(new a.w.Event('visibilitychange')); assert.equal(saves, 0);
  a.w.document.dispatchEvent(new a.w.Event('keydown')); auth.idle(); assert.equal(saves, 0, 'a key press restarts the clock');
  later(40);
  Object.defineProperty(a.w.document, 'hidden', { value: false, configurable: true });
  a.w.document.dispatchEvent(new a.w.Event('visibilitychange'));
  await until(() => saves === 1, 'idle lock'); assert.equal(a.reloads, 0, 'not locked when the save fails');
  assert.equal(await auth.lock(), false);
  auth.beforeLock = null; assert.equal(await auth.lock(), true); assert.equal(a.reloads, 1);
  auth.idleMinutes = () => 0; later(500); auth.idle(); await wait(20); assert.equal(a.reloads, 1, 'never');
  a.close();
});

const locked = JSON.stringify({ alg: 'AES-GCM', iv: '00'.repeat(12), ct: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAA' });

test('earlier work behind the old password can be tried or skipped at first sign-up', async () => {
  const a = await openApp({ local: { 'store/stage-1.json': locked } });
  a.fill('#authEmail', 'a@b.co'); a.fill('#authPin', '48151623'); a.fill('#authAgain', '48151623'); a.submit();
  await until(() => a.$('#resetPin'), 'reset PIN'); a.$('#resetSaved').click(); a.$('#resetDone').click();
  await until(() => a.$('#oldForm'), 'old password form');
  const send = () => a.$('#oldForm').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  a.fill('#oldPass', 'wrong'); send(); await errorText(a, /That password did not open it/);
  assert.equal(a.$('#authSubmit').disabled, false);
  a.NL.legacy.migrate = async () => { throw new Error('Disk trouble'); };
  send(); await errorText(a, /Disk trouble/);
  a.click('#oldSkip'); await unlocked(a);
  assert.equal(a.local()['store/stage-1.json'], locked, 'the old copy stays');
  a.close();
});

test('the right old password, or a failing check, moves on', async () => {
  for (const migrate of [async p => (p ? 'done' : 'password'), async p => { if (p) return 'done'; throw new Error('unreadable'); }]) {
    const a = await openApp(); a.NL.legacy.migrate = migrate;
    a.fill('#authEmail', 'a@b.co'); a.fill('#authPin', '48151623'); a.fill('#authAgain', '48151623'); a.submit();
    await until(() => a.$('#resetPin'), 'reset PIN'); a.$('#resetSaved').click(); a.$('#resetDone').click();
    await until(() => a.$('#oldForm'), 'old password form');
    a.fill('#oldPass', 'right'); a.$('#oldForm').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
    await unlocked(a); a.close();
  }
});
