import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openApp, until, wait, root } from './app.mjs';

/* The catalogue as it was before the 500-topic version: every one of its topics must survive with the same 5 sections.
   Read from git when available, else from the overrides list itself. */
function oldCatalogue(NL) {
  try {
    const src = execFileSync('git', ['show', '39d915f:js/catalog.js'], { cwd: fileURLToPath(root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const lines = [...src.matchAll(/^\s*'([^'|]+)\|([^']+)',?$/gm)].map(m => [m[1], m[2].split(';')]);
    if (lines.length) return lines;
  } catch (e) { /* not a git checkout */ }
  return NL.topicOverrides.map(l => { const [n, s] = l.split('|'); return [n, s.split(';')]; });
}

test('catalogue: 25 categories of 20 topics, 500 unique names, 5 sections each', async () => {
  const a = await openApp(), { NL } = a;
  assert.equal(NL.topicGroups.length, 25);
  for (const g of NL.topicGroups) { assert.equal(g.topics.length, 20, g.name); assert.equal(g.subs.length, 5, g.name); }
  assert.equal(new Set(NL.topicGroups.map(g => g.name.toLowerCase())).size, 25);
  const names = NL.topicGroups.flatMap(g => g.topics);
  assert.equal(names.length, 500); assert.equal(new Set(names.map(n => n.toLowerCase())).size, 500, 'no duplicate topics');
  assert.deepEqual([...NL.topicPresets], [...names]); assert.equal(NL.categories.length, 500);
  for (const n of names) {
    const subs = NL.starterSubs(n);
    assert.equal(subs.length, 5, n);
    assert.ok(subs.every(s => s.starter === true && s.include === true && s.title && s.body && s.id), n);
    assert.equal(NL.categoryOf(n.toUpperCase()).name, n); assert.ok(NL.groupOf(n));
  }
  assert.deepEqual([...NL.starterSubs('Not a catalogue topic')], []);
  a.close();
});

test('catalogue: every earlier topic is kept with its exact 5 section titles', async () => {
  const a = await openApp(), { NL } = a, old = oldCatalogue(NL);
  assert.ok(old.length >= 48, 'earlier catalogue found: ' + old.length);
  for (const [name, subs] of old) {
    assert.ok(NL.categoryOf(name), 'kept: ' + name);
    assert.deepEqual([...NL.starterSubs(name).map(s => s.title)], [...subs], name);
  }
  assert.deepEqual([...NL.starterSubs('Artificial Intelligence').map(s => s.title)], ['Model releases', 'Research highlights', 'AI tools to try', 'Prompting tips', 'Ethics and policy']);
  a.close();
});

test('stage 1: grouped picker, live search keeps focus, a chip adds the topic with 5 sections', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  const groups = a.$$('#stage details.tgroup');
  assert.equal(groups.length, 25); assert.equal(a.$$('#stage .tgroup .chip').length, 500);
  const pickedGroups = new Set(a.NL.sampleState().topics.map(t => a.NL.groupOf(t.title)).filter(Boolean));
  for (const d of groups) assert.equal(d.open, pickedGroups.has(d.dataset.group), d.dataset.group + ' open only if it holds a selected topic');
  assert.match(a.$('#topicCount').textContent, new RegExp('^' + a.NL.sampleState().topics.length + ' selected'));

  const box = a.$('#topicFilter'); box.focus();
  const type = v => { const el = a.$('#topicFilter'); el.value = v; el.dispatchEvent(new a.w.Event('input', { bubbles: true })); };
  type('quantum');
  let shown = a.$$('#stage .tgroup .chip').filter(b => !b.hidden);
  assert.deepEqual(shown.map(b => b.dataset.title), ['Quantum Computing']);
  assert.equal(a.w.document.activeElement, box, 'search box keeps focus while typing');
  assert.equal(a.$('#topicFilter'), box, 'typing does not re-render the stage');
  const qGroup = shown[0].closest('details'); assert.ok(qGroup.open && !qGroup.hidden);
  assert.equal(a.$$('#stage details.tgroup').filter(d => !d.hidden).length, 1);
  type('zzzz no such topic'); assert.equal(a.$$('#stage .tgroup .chip').filter(b => !b.hidden).length, 0); assert.equal(a.$('#topicNone').hidden, false);
  type('cricket'); shown = a.$$('#stage .tgroup .chip').filter(b => !b.hidden);
  assert.deepEqual(shown.map(b => b.dataset.title), ['Cricket']);

  a.click(shown[0]);
  const t = await until(() => a.$('#stage')?.textContent.includes('Results and recap') && true, 'Cricket in Selected');
  assert.ok(t);
  const chip = a.$('#stage .chip[data-title="Cricket"]');
  assert.equal(chip.getAttribute('aria-pressed'), 'true'); assert.equal(a.$('#topicFilter').value, 'cricket', 'search survives the re-render');
  assert.equal(a.w.document.activeElement, chip, 'focus returns to the chip');
  await wait(600);
  const saved = (await a.NL.vault.readJSON('store/stage-1.json')).topics.find(x => x.title === 'Cricket');
  assert.deepEqual([...saved.subs.map(s => s.title)], ['Results and recap', 'Player spotlight', 'Transfers and news', 'Upcoming fixtures', 'Stat of the week']);
  assert.ok(saved.subs.every(s => s.starter));

  type(''); assert.equal(a.$$('#stage .tgroup .chip').filter(b => b.hidden).length, 0);
  assert.ok(a.$('#stage details.tgroup[data-group="Sports"]').open, 'the Sports group now holds a selection, so it stays open');
  a.click(chip); assert.equal(a.$('#stage .chip[data-title="Cricket"]').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(a.errors, []); a.close();
});

test('command palette finds any of the 500 topics and adds it', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  const key = (el, k, o = {}) => el.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
  key(a.w.document.body, 'k', { ctrlKey: true }); const input = a.$('.cmd input');
  input.value = 'origami'; input.dispatchEvent(new a.w.Event('input', { bubbles: true }));
  assert.equal(a.$$('.cmd li').length, 1); assert.match(a.$('.cmd li').textContent, /Origami & Paper Crafts.*Add topic/);
  input.value = 'a'; input.dispatchEvent(new a.w.Event('input', { bubbles: true }));
  assert.ok(a.$$('.cmd li').length <= 40, 'only the top matches are drawn');
  input.value = 'origami'; input.dispatchEvent(new a.w.Event('input', { bubbles: true })); key(input, 'Enter');
  assert.equal(a.$('.scrim'), null);
  assert.equal(a.$('#stage .chip[data-title="Origami & Paper Crafts"]').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(a.errors, []); a.close();
});

test('stage 1: Enter in the search adds the only match and keeps typing in the search box', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  const box = a.$('#topicFilter'); box.focus(); box.value = 'pottery'; box.dispatchEvent(new a.w.Event('input', { bubbles: true }));
  box.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.equal(a.$('#stage .chip[data-title="Pottery & Ceramics"]').getAttribute('aria-pressed'), 'true');
  assert.equal(a.w.document.activeElement, a.$('#topicFilter'));
  assert.ok([...a.$$('.chosen li span')].some(s => s.textContent.startsWith('Pottery & Ceramics')));
  assert.deepEqual(a.errors, []); a.close();
});
