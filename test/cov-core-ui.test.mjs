/* Theme dialog, library, ideas and the command palette, driven through the real app. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { openApp, read, root, until, wait } from './app.mjs';

const start = async opts => { const a = await openApp(opts); await a.signUp(); await a.ready(); return a; };
const plain = v => JSON.parse(JSON.stringify(v));
const key = (a, el, k, o = {}) => { const e = new a.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }); el.dispatchEvent(e); return e; };
const toast = (a, re) => until(() => a.$$('.toast').find(t => re.test(t.textContent)), 'toast ' + re);
const input = (a, el, v) => { el.value = v; el.dispatchEvent(new a.w.Event('input', { bubbles: true })); };

test('theme dialog: pick a theme, a preset and single colours, then go back to the theme\'s own', async () => {
  const a = await start(), html = a.w.document.documentElement, bg = () => html.style.getPropertyValue('--bg');
  a.act('openAppearance');
  const box = await until(() => a.$('.scrim .modal'), 'dialog');
  a.click('.theme-card[data-look=dark]');
  assert.equal(html.dataset.look, 'dark');
  assert.equal(box.querySelector('.theme-card[data-look=dark]').getAttribute('aria-pressed'), 'true');
  a.click('[data-preset=ocean]');
  assert.equal(bg(), '#06101c');
  assert.equal(box.querySelector('[data-col=primary]').value, '#4ea3ff');
  assert.equal(box.querySelector('[data-preset=ocean]').getAttribute('aria-pressed'), 'true');
  input(a, box.querySelector('[data-col=darkBg]'), '#101010');
  assert.equal(bg(), '#101010');
  assert.equal(box.querySelector('[data-preset=ocean]').getAttribute('aria-pressed'), 'false');
  a.click('[data-colreset]');
  assert.equal(bg(), '');
  input(a, box.querySelector('[data-col=link]'), '#ff0000'); // first change starts from what is on screen
  assert.ok(html.style.getPropertyValue('--gold'));
  input(a, box.querySelector('.theme-card'), 'x'); box.querySelector('p').click(); // neither changes anything
  assert.equal(html.dataset.look, 'dark');
  a.click('[data-mbtn=close]'); await wait(20);
  a.act('openAppearance'); assert.equal(a.$('.scrim [data-col=link]').value, '#ff0000');
  a.click('.scrim [data-mbtn=close]');
  a.click('#themeStrip [data-v=techno]'); assert.equal(html.dataset.look, 'techno');
  assert.deepEqual(a.errors, []); a.close();
});

test('stage 5 design controls fold behind one button that remembers its state', async () => {
  const a = await start(), toggle = () => a.$('#stage .ctl-toggle');
  a.click('#rail [data-n=\"5\"]'); await until(toggle, 'toggle');
  assert.equal(toggle().getAttribute('aria-expanded'), 'false');
  a.click(toggle());
  assert.equal(toggle().getAttribute('aria-expanded'), 'true'); assert.equal(a.$('#stage .controls').dataset.open, 'true');
  a.click('#rail [data-n=\"1\"]'); a.click('#rail [data-n=\"5\"]'); await until(toggle, 'toggle again');
  assert.equal(toggle().getAttribute('aria-expanded'), 'true');
  a.$('#stage').appendChild(a.w.document.createElement('i')); await wait(20);
  assert.equal(a.$$('#stage .ctl-toggle').length, 1);
  a.click(toggle()); assert.equal(toggle().getAttribute('aria-expanded'), 'false'); a.close();
});

test('library: entries are saved, updated in place, listed and deleted only after a second press', async () => {
  const a = await start(), { library } = a.NL;
  const state = a.NL.sampleState(); state.meta.subject = undefined;
  const one = await library.save(state);
  assert.equal(one.subject, ''); assert.equal(one.note, '');
  await library.save(state, 'again', one.id);
  assert.equal((await library.list()).length, 1);
  await a.NL.vault.writeJSON('library.json', [{ ...one, words: 'many' }]);
  a.act('openLibrary');
  const row = await until(() => a.$('#libList li small'), 'row');
  assert.match(row.textContent, /No subject yet.*, 0 words$/);
  a.click('#libList li div'); // not a button
  a.click('[data-lib=remove]');
  const sure = await until(() => a.$('[data-lib=remove][data-sure]'), 'confirm');
  assert.equal(sure.textContent, 'Delete for good?'); assert.equal((await library.list()).length, 1);
  a.click(sure);
  await until(() => /Nothing saved yet/.test(a.$('#libList').textContent), 'empty');
  assert.equal(await library.load(one.id), null);
  a.click('#libSave'); await until(() => a.$('[data-lib=open]'), 'saved by hand');
  assert.equal((await library.list())[0].note, 'Saved by hand'); a.close();
});

test('library: a missing issue or an unreadable index is reported', async () => {
  const a = await start(), { library } = a.NL;
  const entry = await library.save(a.NL.sampleState(), 'x');
  await a.NL.vault.removeFile('library/' + entry.id + '.json');
  a.act('openLibrary'); a.click(await until(() => a.$('[data-lib=open]'), 'row'));
  await toast(a, /could not be found/);
  assert.equal(a.$('[data-lib=open]').disabled, false);
  const save = library.save; library.save = async () => { throw new Error('Disk is full'); };
  a.click('#libSave'); await toast(a, /Disk is full/);
  library.save = save; a.click('.scrim [data-mbtn=close]');
  library.list = async () => { throw new Error('Index unreadable'); };
  a.act('openLibrary'); await toast(a, /Index unreadable/); a.close();
});

test('ideas: parsing, sections from links, and the empty list', async () => {
  const a = await start(), { ideas } = a.NL;
  assert.equal(await ideas.add('   '), null);
  assert.deepEqual(plain(ideas.parse('Good  read https://example.com/a).')), { text: 'Good read ).', url: 'https://example.com/a' });
  const link = ideas.toSection({ text: '', url: 'https://www.example.com/post' });
  assert.deepEqual([link.title, link.linkLabel, link.body], ['example.com/post', 'Read more', '']);
  const note = ideas.toSection({ text: 'First line. Second line.', url: '' });
  assert.deepEqual([note.title, note.linkLabel, note.link], ['First line.', '', '']);
  await ideas.add('https://www.example.com/only');
  await ideas.add('just a thought');
  a.act('openIdeas');
  await until(() => a.$$('#ideaList li').length === 2, 'two ideas');
  assert.match(a.$('#ideaList').textContent, /Saved link/);
  a.click('#ideaList li div');
  a.$('#ideaForm').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true })); await wait(100);
  assert.equal(a.$$('#ideaList li').length, 2, 'an empty form keeps nothing');
  a.$('#ideaText').value = 'typed here';
  a.$('#ideaForm').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => a.$$('#ideaList li').length === 3, 'kept'); assert.equal(a.$('#ideaText').value, '');
  a.click('[data-idea=remove]'); await until(() => a.$$('#ideaList li').length === 2, 'two again');
  a.click('[data-idea=remove]'); await until(() => a.$$('#ideaList li').length === 1, 'one left');
  a.click('[data-idea=remove]'); await until(() => /No ideas yet/.test(a.$('#ideaList').textContent), 'none');
  assert.equal(a.$('#ideaCount').textContent, ''); a.close();
});

test('ideas: with no topics there is nowhere to add them, and failures are reported', async () => {
  const a = await start(), { ideas } = a.NL;
  await ideas.add('keep me');
  a.act('openIdeas'); a.click(await until(() => a.$('[data-idea=remove]'), 'idea'));
  await wait(100); a.click('.scrim [data-mbtn=close]');
  await ideas.add('keep me too');
  const add = ideas.add, remove = ideas.remove, list = ideas.list;
  a.act('openIdeas'); await until(() => a.$('[data-idea=remove]'), 'idea');
  ideas.add = async () => { throw new Error('Cannot keep'); };
  a.$('#ideaForm').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true })); await toast(a, /Cannot keep/);
  ideas.remove = async () => { throw new Error('Cannot delete'); };
  a.click('[data-idea=remove]'); await toast(a, /Cannot delete/);
  a.click('.scrim [data-mbtn=close]');
  ideas.list = async () => { throw new Error('Ideas unreadable'); };
  a.act('openIdeas'); await toast(a, /Ideas unreadable/);
  a.click('.scrim [data-mbtn=close]');
  Object.assign(ideas, { add, remove, list });
  for (const x of await list()) await remove(x.id);
  await add('no home'); a.click('#rail [data-n=\"1\"]');
  while (a.$('[data-act=removeTopic]')) { a.act('removeTopic'); if (a.$('[data-mbtn=ok]')) a.click('[data-mbtn=ok]'); await wait(20); }
  a.act('openIdeas'); await until(() => a.$('[data-idea=remove]'), 'idea');
  assert.equal(a.$('[data-idea=use]'), null); a.close();
});

/* library.js against a stand-in for the app, for what the real app cannot produce */
test('opening another issue tidies it: do-not-email list, stage and undo history', async () => {
  const listeners = {}, calls = [];
  const NL = { ext: [], esc: String, sampleState: () => ({}), keys: { scrub: s => { delete s.kit.apiKey; } } };
  const sandbox = { NL, URLSearchParams, location: { search: '', pathname: '/', hash: '' } };
  sandbox.window = sandbox;
  new vm.Script(read('js/library.js'), { filename: fileURLToPath(new URL('js/library.js', root)) }).runInContext(vm.createContext(sandbox));
  const ctx = { A: listeners, state: { ai: 'mine' }, merge: (d, v) => v, go: n => calls.push(['go', n]), resetUndo: () => calls.push(['reset']), toast: () => {} };
  sandbox.NL.ext[0](ctx);
  ctx.replaceState({ suppress: 'not a list', subscribers: [{ email: 'a@b.c' }] });
  assert.deepEqual(plain(ctx.state), { suppress: [], subscribers: [{ email: 'a@b.c' }], ai: 'mine', kit: {} });
  assert.deepEqual(calls, [['go', 1], ['reset']]);
  calls.length = 0; delete ctx.resetUndo;
  ctx.state = { suppress: [' A@B.C ', ''] };
  ctx.replaceState({ stage: 4, subscribers: [{ email: 'a@b.c' }] });
  assert.deepEqual(plain([ctx.state.suppress, ctx.state.subscribers]), [['a@b.c'], []]);
  assert.deepEqual(calls, [['go', 4]]);
  await ctx.takeShared(); // nothing shared: nothing happens
});

test('command palette: opens only when unlocked, and moves by keyboard and mouse', async () => {
  const a = await start(), body = a.w.document.body, open = () => a.$('.cmd');
  for (const o of [{}, { ctrlKey: true, shiftKey: true }, { ctrlKey: true, altKey: true }]) key(a, body, 'k', o);
  key(a, body, 'j', { ctrlKey: true });
  body.setAttribute('data-locked', ''); key(a, body, 'k', { ctrlKey: true }); body.removeAttribute('data-locked');
  assert.equal(open(), null);
  key(a, body, 'K', { metaKey: true });
  const inp = a.$('.cmd input'), at = () => a.$('.cmd [aria-selected=true]')?.dataset.i;
  assert.equal(a.$$('.cmd li').length, 40);
  key(a, body, 'k', { ctrlKey: true }); assert.equal(a.$$('.cmd').length, 1);
  key(a, inp, 'ArrowDown'); assert.equal(at(), '1');
  key(a, inp, 'ArrowUp'); key(a, inp, 'ArrowUp'); assert.equal(at(), '39');
  assert.equal(key(a, inp, 'Tab').defaultPrevented, true);
  key(a, inp, 'x');
  input(a, inp, 'qqqqzz');
  assert.match(open().textContent, /Nothing matches/); assert.equal(inp.getAttribute('aria-activedescendant'), '');
  key(a, inp, 'ArrowDown'); key(a, inp, 'Enter'); assert.ok(open(), 'nothing to run, so it stays open');
  a.click('.cmd input'); assert.ok(open());
  key(a, inp, 'Escape'); assert.equal(open(), null);
  a.$('[data-act=openLibrary]').focus(); key(a, body, 'k', { ctrlKey: true }); a.click('.scrim'); assert.equal(open(), null);
  assert.equal(a.w.document.activeElement, a.$('[data-act=openLibrary]'), 'focus goes back');
  a.act('openCommands'); a.click('.cmd li[data-i="1"]');
  assert.match(a.$('#stage h1').textContent, /Stage 2/); a.close();
});

test('command palette: every kind of command runs', async () => {
  const a = await start(), body = a.w.document.body, ran = [];
  a.w.HTMLElement.prototype.scrollIntoView = function () { ran.push('scroll'); };
  const run = (q, group) => {
    key(a, body, 'k', { ctrlKey: true }); input(a, a.$('.cmd input'), q);
    const li = a.$$('.cmd li').find(x => !group || x.querySelector('small').textContent.startsWith(group));
    assert.ok(li, 'command ' + q); a.click(li);
  };
  const closeDialogs = async () => { await wait(30); a.$$('.scrim').forEach(s => s._close('cancel')); };
  run('save current draft to library'); await toast(a, /Saved to the library/);
  assert.equal((await a.NL.library.list()).length, 1);
  const save = a.NL.library.save; a.NL.library.save = async () => { throw new Error('No room'); };
  run('save current draft to library'); await toast(a, /No room/); a.NL.library.save = save;
  for (const q of ['keep an idea', 'open library', 'keyboard shortcuts', 'ai settings', 'api keys', 'account and pin']) { run(q, 'Action'); await closeDialogs(); }
  run('kit api key'); assert.match(a.$('#stage h1').textContent, /Stage 6/);
  assert.equal(a.w.document.activeElement, a.$('#kitKeyCard [data-keyin]'));
  run('dark', 'App theme'); assert.equal(a.w.document.documentElement.dataset.look, 'dark');
  run('playful', 'Newsletter look'); await until(async () => { await wait(500); return (await a.NL.vault.readJSON('store/stage-1.json')).theme.palette === 'paper-party'; }, 'look applied');
  run('give the model a role'); assert.equal(a.w.document.activeElement.value, 'Give the model a role and a reader');
  run('gardening', 'Add topic'); await toast(a, /"Gardening" added/);
  run('gardening', 'Remove topic');
  /* a section with no title is listed as such */
  a.click('#rail [data-n=\"2\"]'); a.fill('.sub-h input[type=text]', '');
  run('untitled section'); assert.match(a.$('#stage h1').textContent, /Stage 2/);
  for (const q of ['copy newsletter html', 'download newsletter html', 'copy markdown', 'save project file', 'save encrypted backup', 'add issue dates', 'undo', 'redo']) {
    run(q, 'Action'); await closeDialogs();
  }
  run('lock the app', 'Action'); await until(() => a.reloads === 1, 'locked'); a.close();
});

test('command palette copes with a missing Kit card and a missing catalogue', async () => {
  const a = await start(), body = a.w.document.body;
  const run = q => { key(a, body, 'k', { ctrlKey: true }); input(a, a.$('.cmd input'), q); a.click('.cmd li[data-i="0"]'); };
  const get = a.w.document.getElementById.bind(a.w.document);
  a.w.document.getElementById = id => (id === 'kitKeyCard' ? null : get(id));
  run('kit api key'); assert.match(a.$('#stage h1').textContent, /Stage 6/);
  a.w.document.getElementById = id => (id === 'kitKeyCard' ? a.w.document.createElement('div') : get(id));
  run('kit api key'); assert.notEqual(a.w.document.activeElement, a.$('#kitKeyCard [data-keyin]'), 'a card with no key field is left alone');
  a.w.document.getElementById = get;
  a.NL.categories = undefined;
  key(a, body, 'k', { ctrlKey: true }); input(a, a.$('.cmd input'), 'add topic'); assert.match(a.$('.cmd').textContent, /Nothing matches/);
  a.close();
});

test('library and ideas: open a saved issue, add an idea as a section, and take a shared page', async () => {
  const a = await start({ search: '?text=Shared+note' });
  await until(async () => (await a.NL.ideas.list()).length === 1, 'shared'); await toast(a, /Kept in Ideas/);
  assert.equal(a.w.location.search, '');
  const saved = a.NL.sampleState(); saved.meta.name = 'Older Issue';
  await a.NL.library.save(saved, 'x');
  a.act('openIdeas'); a.click(await until(() => a.$('[data-idea=use]'), 'idea'));
  await toast(a, /Added to/); await until(() => /No ideas yet/.test(a.$('#ideaList').textContent), 'used up');
  a.click('.scrim [data-mbtn=close]');
  a.act('openLibrary'); a.click(await until(() => a.$('[data-lib=open]'), 'row'));
  await toast(a, /Opened/);
  assert.equal(a.$('.scrim'), null); assert.equal(a.$('[data-bind="meta.name"]').value, 'Older Issue');
  assert.equal((await a.NL.library.list()).length, 2, 'the draft was put away first'); a.close();
});
