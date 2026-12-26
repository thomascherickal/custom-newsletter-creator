/* The Account window: auto-lock, change PIN, backup and restore, earlier work, deleting the user. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, until, wait } from './app.mjs';

const start = async () => { const a = await openApp(); await a.signUp(); await a.ready(); return a; };
const heading = (a, text) => until(() => a.$$('.scrim h2').find(h => h.textContent === text), text);
const gone = a => until(() => !a.$('.scrim'), 'window closed');
const toast = (a, re) => until(() => a.$$('.toast').some(t => re.test(t.textContent)), String(re));
async function choose(a, id) { a.act('openAccount'); await heading(a, 'Account'); a.click('.scrim [data-mbtn=' + id + ']'); }
const type = (a, values) => { for (const [n, v] of Object.entries(values)) a.fill('.scrim [name=' + n + ']', v); };

test('auto-lock time is chosen in Account and kept', async () => {
  const a = await start();
  assert.equal(a.NL.auth.idleMinutes(), 15);
  a.act('openAccount'); await heading(a, 'Account');
  assert.match(a.$('.scrim').textContent, /Signed in as thomas@example\.com/);
  assert.equal(a.$('#autoLock').value, '15'); assert.equal(a.$('.scrim [data-mbtn=old]'), null);
  a.fill('#autoLock', '60'); assert.equal(a.NL.auth.idleMinutes(), 60);
  assert.equal(JSON.parse(a.local()['cnc-prefs-v1']).autoLock, 60);
  a.click('.scrim [data-mbtn=close]'); await gone(a);
  await choose(a, 'lock'); await until(() => a.reloads === 1, 'locked');
  Object.defineProperty(a.NL.vault, 'user', { get: () => null, configurable: true });
  a.act('openAccount'); await heading(a, 'Account');
  assert.equal(a.$('.scrim p b').textContent, '', 'no email to show');
  a.click('.scrim [data-mbtn=close]'); await gone(a);
  assert.deepEqual(a.errors, []); a.close();
});

test('changing the PIN needs matching new PINs and the current one, then shows a new reset PIN', async () => {
  const a = await start(), V = a.NL.vault;
  const open = async () => { await choose(a, 'pin'); await heading(a, 'Change PIN'); };
  await open(); a.click('.scrim [data-mbtn=cancel]'); await gone(a);
  await open(); type(a, { now: '48151623', next: '27182818', again: '27182819' }); a.click('.scrim [data-mbtn=ok]');
  await toast(a, /do not match/);
  await open(); type(a, { now: '00000001', next: '27182818', again: '27182818' }); a.click('.scrim [data-mbtn=ok]');
  await toast(a, /current PIN is not right/);
  await open(); type(a, { now: '48151623', next: '27182818', again: '27182818' }); a.click('.scrim [data-mbtn=ok]');
  await heading(a, 'Your new secret reset PIN');
  assert.match(a.$('.scrim .reset-pin').textContent, /^\d{4} \d{4}$/);
  a.click('.scrim [data-mbtn=ok]');
  await assert.rejects(V.signIn('thomas@example.com', '48151623'), /Wrong PIN/);
  await V.signIn('thomas@example.com', '27182818');
  a.close();
});

test('backup saves a sealed file, restore opens the file picker, and a failure is shown', async () => {
  const a = await start(), saved = [];
  a.NL.cap.downloads = { save: async ({ filename, data }) => saved.push({ filename, text: await data.text() }) };
  await a.NL.library.save(a.NL.sampleState(), 'kept'); await a.NL.ideas.add('an idea');
  await choose(a, 'backup'); await until(() => saved.length, 'file');
  assert.match(saved[0].filename, /-backup-\d{4}-\d\d-\d\d\.json$/);
  assert.equal(JSON.parse(saved[0].text).format, 'CNC-SEALED-V1');
  let picked = 0; a.$('#fileJson').addEventListener('click', () => picked++);
  await choose(a, 'restore'); await until(() => picked === 1, 'picker');
  a.NL.backup.make = async () => { throw new Error('No space left'); };
  await choose(a, 'backup'); await toast(a, /No space left/);
  a.close();
});

test('merging a backup adds only what is missing', async () => {
  const a = await start(), B = a.NL.backup;
  assert.equal(B.is(null), false); assert.equal(B.is({ kind: 'other' }), false); assert.equal(B.is({ kind: 'cnc-backup' }), true);
  const entry = (id, savedAt) => ({ entry: { id, savedAt }, state: { meta: { name: id }, kit: { apiKey: 'x' } } });
  const data = { library: [entry('old', '2026-01-01'), entry('new', '2026-02-01')], ideas: [{ id: 'i1' }] };
  assert.deepEqual(Object.assign({}, await B.merge(data)), { issues: 2, ideas: 1 });
  assert.deepEqual([...(await a.NL.library.list())].map(x => x.id), ['new', 'old']);
  assert.doesNotMatch(JSON.stringify(await a.NL.library.load('new')), /apiKey/);
  assert.deepEqual(Object.assign({}, await B.merge(data)), { issues: 0, ideas: 0 });
  a.close();
});

test('earlier work can be brought in from Account with the old password', async () => {
  const a = await start();
  /* a stage file locked with a password that is not the one typed, so it cannot be opened */
  a.w.localStorage.setItem('store/stage-1.json', JSON.stringify({ alg: 'AES-GCM', iv: '00'.repeat(12), ct: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAA' }));
  const open = async () => { await choose(a, 'old'); await heading(a, 'Unlock this file'); };
  await open(); a.click('.scrim [data-mbtn=cancel]'); await gone(a);
  await open(); type(a, { v: 'wrong' }); a.click('.scrim [data-mbtn=ok]'); await toast(a, /That password did not open it/);
  a.w.localStorage.removeItem('store/stage-1.json');
  a.w.localStorage.setItem('cnc-state-v1', JSON.stringify({ meta: { name: 'From Before' } }));
  await open(); type(a, { v: 'anything' }); a.click('.scrim [data-mbtn=ok]'); await toast(a, /earlier newsletter is open/);
  assert.equal(a.$('[data-bind="meta.name"]').value, 'From Before');
  assert.ok((await a.NL.library.list()).some(x => x.note === 'Draft before bringing in earlier work'));
  a.close();
});

test('deleting the user needs the PIN, then erases the folder and reloads', async () => {
  const a = await start(), open = async () => { await choose(a, 'remove'); await heading(a, 'Delete this user?'); };
  await open(); a.click('.scrim [data-mbtn=cancel]'); await gone(a);
  await open(); type(a, { pin: '00000001' }); a.click('.scrim [data-mbtn=ok]'); await toast(a, /PIN is not right/);
  assert.equal(await a.NL.vault.hasUsers(), true);
  assert.equal(a.local()['cnc-last-email'], 'thomas@example.com');
  await open(); type(a, { pin: '48151623' }); a.click('.scrim [data-mbtn=ok]'); await until(() => a.reloads === 1, 'reload');
  assert.equal(await a.NL.vault.hasUsers(), false);
  assert.equal(a.local()['cnc-last-email'], undefined);
  assert.deepEqual([...(await a.NL.vault.files.list(''))], []);
  a.close();
});

test('deleting the user still works where local storage refuses changes', async () => {
  const a = await start();
  a.w.Storage.prototype.removeItem = () => { throw new Error('off'); };
  await choose(a, 'remove'); await heading(a, 'Delete this user?'); type(a, { pin: '48151623' }); a.click('.scrim [data-mbtn=ok]');
  await until(() => a.reloads === 1, 'reload');
  await wait(20);
  assert.equal(await a.NL.vault.hasUsers(), false);
  a.close();
});
