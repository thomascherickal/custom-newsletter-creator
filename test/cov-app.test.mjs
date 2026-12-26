/* js/app.js: stages, topics, sections, preview, history, keyboard, drag and drop. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { start, until, wait, reply } from './cov-app-harness.test.mjs';

test('the rail, back and next move between stages and mark finished ones', async () => {
  const a = await start(), title = () => a.$('#stage h1').textContent;
  assert.ok(a.$('#prevBtn').disabled);
  a.act('next'); assert.match(title(), /Stage 2/); assert.equal(a.w.location.hash, '#stage-2');
  a.act('prev'); assert.match(title(), /Stage 1/);
  a.goto(6); assert.equal(a.$('#nextBtn').textContent, 'Back to stage 1');
  a.act('next'); assert.match(title(), /Stage 1/);
  const done = () => a.$$('#rail button.done').map(b => b.dataset.n);
  Object.assign(a.state, { history: [{ issue: 1, subject: 's', method: 'x', at: 0 }], previewed: true });
  a.state.sponsorCfg.skip = true; a.state.delivery.method = 'export';
  a.ctx.go(1);
  assert.deepEqual(done(), ['1', '2', '3', '4', '5', '6']);
  a.state.meta.name = ''; a.state.delivery.method = 'kit'; a.state.subscribers = []; a.state.previewed = false; a.state.sponsorCfg.skip = false; a.state.sponsors = []; a.state.history = []; a.state.topics = [];
  a.ctx.go(1); assert.deepEqual(done(), []);
  a.ctx.go(99); assert.match(title(), /Stage 6/); a.ctx.go(-3); assert.match(title(), /Stage 1/);
  a.w.history.replaceState = () => { throw new Error('sandboxed'); };
  a.ctx.go(2); assert.match(title(), /Stage 2/, 'a sandboxed history does not stop navigation');
  a.w.location.hash = '#stage-4'; await until(() => /Stage 4/.test(title()), 'hashchange');
  a.fire(a.w.document.body, 'click'); a.w.dispatchEvent(new a.w.Event('hashchange'));
  a.w.location.hash = '#nowhere'; await wait(30); assert.match(title(), /Stage 4/);
  a.close();
});

test('topics: search, pick, add your own, reorder and remove', async () => {
  const a = await start(), titles = () => [...a.state.topics.map(t => t.title)];
  const chip = () => a.$$('#topicGroups .chip');
  const sum = a.$('.tgroup > summary'), group = sum.parentElement.dataset.group, was = sum.parentElement.open;
  a.click(sum); await wait(20); a.ctx.renderStage();
  assert.equal(a.$('.tgroup[data-group="' + group + '"]').open, !was, 'the choice survives a redraw');
  a.fill('#topicFilter', 'zzzzqqq'); assert.ok(!a.$('#topicNone').hidden); assert.ok(a.$$('.tgroup').every(d => d.hidden));
  a.ctx.renderStage(); assert.ok(!a.$('#topicNone').hidden); assert.equal(a.$('#topicFilter').value, 'zzzzqqq');
  a.fill('#topicFilter', 'quantum'); assert.ok(a.$('#topicNone').hidden);
  const hits = chip().filter(b => !b.hidden); assert.ok(hits.length >= 1 && hits.every(b => /quantum/i.test(b.dataset.title + b.dataset.group)));
  a.ctx.renderStage(); assert.equal(chip().filter(b => !b.hidden).length, hits.length);
  a.fill('#topicFilter', ''); assert.ok(chip().every(b => !b.hidden));
  a.$('#topicNone').remove(); a.fill('#topicFilter', 'cricket'); a.fill('#topicFilter', '');
  const fresh = chip().find(b => b.getAttribute('aria-pressed') === 'false'), name = fresh.dataset.title, n = titles().length;
  a.click(fresh); assert.equal(titles().length, n + 1); assert.equal(a.state.topics.at(-1).subs.length, 5);
  a.click(chip().find(b => b.dataset.title === name)); assert.equal(titles().length, n, 'a second tap removes it');
  const stray = a.$('#topicGroups .chip[aria-pressed=false]'); stray.removeAttribute('data-group');
  a.click(stray); assert.equal(titles().length, n + 1);
  a.act('addTopic'); assert.equal(a.w.document.activeElement.id, 'customTopic', 'empty input gets the focus');
  a.fill('#customTopic', 'porn reviews'); a.act('addTopic'); await a.said(/NSFW/); assert.equal(a.$('#customTopic').value, '');
  a.fill('#customTopic', titles()[0].toUpperCase()); a.act('addTopic'); await a.said(/already in/);
  a.fill('#customTopic', 'Chennai food walks'); a.key('Enter', {}, a.$('#customTopic'));
  const mine = a.state.topics.at(-1); assert.equal(mine.title, 'Chennai food walks'); assert.equal(mine.subs.length, 5);
  assert.ok(mine.subs.every(s => s.starter && s.body));
  const preset = a.w.NL.categories.map(c => c.name).find(x => !titles().includes(x));
  a.fill('#customTopic', preset); a.act('addTopic'); assert.equal(a.state.topics.at(-1).subs.length, 5);
  assert.ok(a.$('.chosen li'));
  a.fill('#topicFilter', 'zzzzqqq'); a.key('Enter', {}, a.$('#topicFilter'));
  a.fill('#topicFilter', preset.toLowerCase()); const count = titles().length;
  const only = chip().filter(b => !b.hidden);
  assert.equal(only.length, 1); a.key('Enter', {}, a.$('#topicFilter')); assert.equal(titles().length, count - 1);
  a.key('a', {}, a.$('#topicFilter'));
  a.fill('#topicFilter', '');
  a.goto(2);
  const order = titles();
  a.act('moveTopic', '[data-i="1"][data-d="-1"]'); assert.deepEqual(titles().slice(0, 2), [order[1], order[0]]);
  a.ctx.A.moveTopic({ dataset: { i: '0', d: '-1' } }); assert.equal(titles()[0], order[1], 'cannot move above the top');
  a.ctx.A.moveTopic({ dataset: { i: String(titles().length - 1), d: '1' } }); assert.equal(titles().length, order.length);
  a.act('removeTopic', '[data-i="0"]'); await a.answer('Remove "', 'cancel'); assert.equal(titles().length, order.length);
  a.act('removeTopic', '[data-i="0"]'); await a.answer('Remove "', 'ok'); assert.equal(titles().length, order.length - 1);
  a.state.topics[0].subs = []; a.act('removeTopic', '[data-i="0"]'); await wait(20); assert.equal(titles().length, order.length - 2, 'an empty topic goes without asking');
  a.state.topics[0].subs = []; a.ctx.go(1); assert.match(a.$('.chosen').textContent, /No sections yet/); a.goto(2);
  a.state.topics = []; a.ctx.renderStage(); assert.match(a.$('#stage').textContent, /No topics yet/);
  a.fire('#stage a[data-act=goto]', 'click'); assert.match(a.$('#stage').textContent, /No topics yet\. Pick at least one/);
  assert.deepEqual(a.errors, []); a.close();
});

test('sections: templates, copy, move, delete and the standard set', async () => {
  const a = await start(); a.goto(2);
  const t = () => a.state.topics[0], names = () => [...t().subs.map(s => s.title)], n = names().length;
  a.act('addSub', '[data-i="0"]'); assert.equal(names().at(-1), 'New section');
  a.$('[data-tpl="0"]').value = '1'; a.act('addSub', '[data-i="0"]'); assert.equal(names().at(-1), a.w.NL.sectionTemplates[1].title);
  a.ctx.A.addSub({ dataset: { i: '0' } }); a.$('[data-tpl="0"]').remove(); a.ctx.A.addSub({ dataset: { i: '0' } });
  assert.equal(names().length, n + 4); a.ctx.renderStage();
  a.act('dupSub', '[data-i="0"][data-j="0"]'); assert.equal(names()[1], names()[0] + ' (copy)'); assert.notEqual(t().subs[0].id, t().subs[1].id);
  const before = names();
  a.act('moveSub', '[data-i="0"][data-j="0"][data-d="1"]'); assert.deepEqual(names().slice(0, 2), [before[1], before[0]]);
  a.ctx.A.moveSub({ dataset: { i: '0', j: '0', d: '-1' } }); a.ctx.A.moveSub({ dataset: { i: '0', j: String(names().length - 1), d: '1' } });
  assert.equal(names().length, before.length);
  a.act('removeSub', '[data-i="0"][data-j="0"]'); assert.equal(names().length, before.length - 1);
  a.state.topics.push({ id: 'z', title: a.w.NL.categories[0].name, include: false, subs: [] }); a.ctx.renderStage();
  assert.match(a.$('#stage').textContent, /No sections yet/);
  const i = a.state.topics.length - 1;
  a.act('refillSubs', '[data-i="' + i + '"]'); await a.said(/5 sections added/); assert.equal(a.state.topics[i].subs.length, 5);
  a.act('refillSubs', '[data-i="' + i + '"]'); await a.said(/already here/);
  Object.assign(a.state.topics[0].subs[0], { include: false, image: { src: 'https://x.test/a.png' }, title: '', link: 'https://x.test', linkLabel: 'Go', starter: true });
  a.state.cta.on = false; a.ctx.renderStage();
  assert.match(a.$('#stage').textContent, /Starter text/); assert.ok(a.$('.sub.off details[open]'));
  a.check('[data-bind="cta.on"]', true); assert.ok(a.$('[data-bind="cta.url"]'));
  a.act('setCtaPos', '[data-v="top"]'); assert.equal(a.state.cta.position, 'top');
  assert.equal(a.$('[data-act=setCtaPos][data-v=top]').getAttribute('aria-pressed'), 'true');
  a.check('[data-bind="topics.0.include"]', false); assert.ok(a.$('.topic.off'));
  a.fill('[data-bind="topics.0.subs.0.body"]', 'mine'); assert.equal(a.state.topics[0].subs[0].starter, false);
  const name = a.state.topics[0].title;
  a.$('[data-bind="topics.0.title"]').value = 'porn'; a.fire('[data-bind="topics.0.title"]', 'input');
  assert.equal(a.state.topics[0].title, name);
  a.fire('[data-bind="topics.0.title"]', 'change'); assert.equal(a.$('[data-bind="topics.0.title"]').value, name); await a.said(/NSFW/);
  delete a.state.topics[0].title; a.$('[data-bind="topics.0.title"]').value = 'porn'; a.fire('[data-bind="topics.0.title"]', 'change');
  assert.equal(a.$('[data-bind="topics.0.title"]').value, '');
  assert.deepEqual(a.errors, []); a.close();
});

test('theme, looks, layout, method and numeric fields', async () => {
  const a = await start();
  a.ctx.A.applyLook({ dataset: { v: 'nope' } });
  const look = a.w.NL.looks[2]; a.act('applyLook', '[data-v="' + look.id + '"]');
  assert.equal(a.state.layout, look.layout); assert.equal(a.state.theme.palette, look.theme.palette);
  a.act('setPalette', '[data-id="' + a.w.NL.palettes[1].id + '"]'); assert.equal(a.state.theme.palette, a.w.NL.palettes[1].id);
  a.act('setMode', '[data-v="auto"]'); assert.equal(a.state.theme.mode, 'auto');
  a.fill('[data-bind="meta.issue"]', '7'); assert.strictEqual(a.state.meta.issue, 7);
  a.goto(3);
  a.act('setLayout', '[data-v="cards"]'); assert.equal(a.state.layout, 'cards');
  a.act('setMethod', '[data-v="webhook"]'); assert.equal(a.state.delivery.method, 'webhook');
  a.fill('[data-bind="delivery.frequency"]', 'monthly'); assert.equal(a.state.delivery.frequency, 'monthly');
  const plain = a.w.document.createElement('input'); a.$('#stage').appendChild(plain); a.fire(plain, 'input'); a.fire(a.w.document, 'change');
  a.close();
});

test('lists: adding from the box, removing, clearing and importing a CSV', async () => {
  const a = await start(); a.goto(3);
  a.state.subscribers = [{ email: 'a@x.test', consent: 'confirmed' }, { email: 'b@x.test', consent: 'unknown' }]; a.ctx.renderStage();
  a.act('removeEmail', '[data-i="0"]'); assert.deepEqual([...a.state.subscribers].map(s => s.email), ['b@x.test']);
  a.act('clearList'); await a.answer('Clear the whole list?', 'cancel'); assert.equal(a.state.subscribers.length, 1);
  a.act('clearList'); await a.answer('Clear the whole list?', 'ok'); assert.equal(a.state.subscribers.length, 0);
  let picked = 0; a.$('#fileCsv').click = () => { picked++; };
  a.act('importCsv'); assert.equal(picked, 1);
  a.file('#fileCsv', []);
  a.file('#fileCsv', [new a.w.File(['email\ncara@x.test'], 'list.csv', { type: 'text/csv' })]);
  const m = await a.modal('Review import'); assert.match(m.textContent, /1 rows read from list\.csv/);
  assert.deepEqual(a.errors, []); a.close();
});

const editor = a => { a.goto(5); return a.$('#pv'); };

test('stage 5: preview, editing in place, device, colours and structure controls', async () => {
  const a = await start(); const f = editor(a);
  assert.match(f.srcdoc, /<html/i);
  /* stand in for the loaded preview document */
  const d = new a.w.DOMParser().parseFromString('<body><a href="https://x.test">l</a><p data-edit="meta.intro">old</p><b>plain</b></body>', 'text/html');
  const execs = []; d.execCommand = (...x) => execs.push(x);
  let scrolled; Object.defineProperty(f, 'contentDocument', { configurable: true, get: () => d });
  Object.defineProperty(f, 'contentWindow', { configurable: true, get: () => ({ scrollY: 40, scrollTo: (x, y) => { scrolled = y; } }) });
  a.act('setStyle', '[data-k="footerAlign"][data-v="left"]');
  await until(() => f.onload && f.srcdoc.length); await wait(150);
  f.onload(); assert.equal(scrolled, 40);
  const Ev = a.w.Event, fire = (el, type, extra) => { const e = new Ev(type, { bubbles: true, cancelable: true }); Object.assign(e, extra || {}); el.dispatchEvent(e); return e; };
  assert.ok(fire(d.querySelector('a'), 'click').defaultPrevented);
  assert.ok(!fire(d.querySelector('b'), 'click').defaultPrevented);
  const p = d.querySelector('p'); p.innerText = 'typed here\n'; fire(p, 'input'); assert.equal(a.state.meta.intro, 'typed here');
  fire(d.querySelector('b'), 'input'); fire(d, 'input'); assert.equal(a.state.meta.intro, 'typed here');
  assert.ok(!fire(d.querySelector('b'), 'paste').defaultPrevented);
  assert.ok(fire(p, 'paste', { clipboardData: { getData: () => 'pasted' } }).defaultPrevented);
  a.w.clipboardData = { getData: () => 'old-ie' }; fire(p, 'paste');
  assert.deepEqual(execs.map(x => x[2]), ['pasted', 'old-ie']);
  /* a sandbox that refuses access to the frame's window */
  Object.defineProperty(f, 'contentWindow', { configurable: true, get: () => { throw new Error('blocked'); } });
  a.act('setStyle', '[data-k="footerAlign"][data-v="center"]'); await wait(150); f.onload();
  Object.defineProperty(f, 'contentDocument', { configurable: true, get: () => null }); f.onload();

  a.act('setDevice', '[data-v="mobile"]'); assert.ok(a.$('#bed').classList.contains('mobile'));
  assert.match(a.local()['cnc-prefs-v1'], /"device":"mobile"/);
  a.act('setMode', '[data-v="dark"]'); assert.equal(a.state.theme.mode, 'dark');
  a.act('setAlign', '[data-v="left"]'); assert.equal(a.state.style.headerAlign, 'left');
  a.act('setButton', '[data-v="outline"]'); assert.equal(a.state.style.buttonStyle, 'outline');
  a.act('setPalette', '[data-id="' + a.w.NL.palettes[3].id + '"]'); assert.equal(a.state.theme.palette, a.w.NL.palettes[3].id);
  a.fill('[data-bind="style.accentOverride"]', '#123456'); assert.equal(a.state.style.accentOverride, '#123456');
  a.act('resetAccent'); assert.equal(a.state.style.accentOverride, '');
  a.fill('[data-bind="style.bgOverride"]', '#000001'); a.act('resetColors'); assert.equal(a.state.style.bgOverride, '');
  a.fill('[data-bind="style.width"]', '600'); assert.strictEqual(a.state.style.width, 600);
  assert.equal(a.$('[data-bind="style.width"]').parentElement.querySelector('output').textContent, '600px');
  a.$('[data-bind="style.width"]').parentElement.querySelector('output').remove(); a.fill('[data-bind="style.width"]', '620');
  a.fill('[data-bind="layout"]', 'digest'); assert.equal(a.state.layout, 'digest');
  a.check('#editToggle', true); assert.match(a.$('#stage').textContent, /Edit mode shows/);
  a.ctx.renderStage(); await wait(120);
  a.act('fullPreview'); assert.equal(a.clicks.at(-1).target, '_blank'); assert.equal(a.downloads.at(-1).blob.type, 'text/html');
  a.w.URL.createObjectURL = () => { throw new Error('no'); }; a.act('fullPreview'); await a.said(/blocked the new tab/);

  a.ctx.A.dfLogo(); assert.equal(a.state.logo.src, a.w.NL.DF_LOGO); assert.match(a.$('#stage .controls').textContent, /Logo width/);
  a.act('setLogoPlace', '[data-v="beside"]'); assert.equal(a.state.style.logoPlace, 'beside');
  /* a draft with the optional settings unset still draws with defaults */
  Object.assign(a.state.style, { logoPlace: '', mastheadStyle: '', headingStyle: 'pill', divider: '', showImages: false, accentOverride: '#abcdef', bgOverride: '#010101' });
  Object.assign(a.state.meta, { fromName: '', name: '', subject: '', preheader: '', greetingOn: true, greeting: '' });
  a.state.theme.mode = 'light'; a.state.topics[0].include = false; a.state.topics[0].subs[0].include = false;
  a.state.subscribers = [{ email: 'z@x.test', first_name: 'Zed' }];
  a.ctx.renderStage();
  assert.equal(a.$('.inbox .av').textContent, 'N'); assert.match(a.$('.inbox .sj').textContent, /Add a subject line/);
  assert.match(a.$('#stage .controls').textContent, /Hi Zed,/);
  Object.assign(a.state.meta, { fromName: 'Asha', subject: 'S', preheader: 'P', greeting: 'Yo' });
  a.state.theme.mode = 'dark'; a.ctx.renderStage(); assert.equal(a.$('.inbox .av').textContent, 'A');
  a.state.theme.mode = 'light'; a.state.logo = null; a.state.meta.greetingOn = false;
  delete a.state.style.footerAlign; delete a.state.style.accentOverride; a.ctx.renderStage();
  assert.match(a.$('#stage .controls').textContent, /No logo yet/);
  assert.equal(a.$('[data-k=footerAlign][data-v=center]').getAttribute('aria-pressed'), 'true');
  assert.equal(a.$('[data-bind="style.accentOverride"]').value, a.w.NL.palette(a.state, 'light').accent.toLowerCase());
  assert.ok(!a.$('[data-bind="meta.greetingOn"]').checked);
  a.state.subscribers = [{ email: 'n@x.test' }]; a.ctx.renderStage(); assert.match(a.$('#stage .controls').textContent, /Yo there,/);
  /* the frames' timers release the blob address of the full-size preview */
  const later = [], revoked = [], real = a.w.setTimeout;
  a.w.URL.createObjectURL = () => 'blob:full'; a.w.URL.revokeObjectURL = u => revoked.push(u);
  a.w.setTimeout = (fn, ms) => later.push([fn, ms]);
  a.ctx.A.fullPreview(); await a.ctx.download('a.txt', 'text/plain', 'x'); a.w.setTimeout = real;
  later.forEach(([fn]) => fn()); assert.deepEqual(later.map(x => x[1]), [60000, 4000]); assert.deepEqual(revoked, ['blob:full', 'blob:full']);
  a.goto(6); assert.ok(!a.$('[data-bind="meta.greetingOn"]').checked);
  delete a.state.meta.webUrl; a.ctx.renderStage(); assert.equal(a.$('[data-bind="meta.webUrl"]').value, '');
  /* the sponsor stage refreshes its own preview shortly after typing, when it has one */
  a.goto(4); const after = a.w.NL.ui.afterSponsors; let refreshed = 0;
  a.w.NL.ui.afterSponsors = () => refreshed++; a.fill('[data-bind="meta.date"]', '2027-02-03'); refreshed = 0; await wait(260); assert.equal(refreshed, 1);
  delete a.w.NL.ui.afterSponsors; a.fill('[data-bind="meta.date"]', '2027-02-04'); a.ctx.renderStage(); a.w.NL.ui.afterSponsors = after;
  /* a redraw puts the cursor back in the field being edited */
  a.goto(1); a.$('[data-bind="meta.name"]').focus(); a.ctx.renderStage(); assert.equal(a.w.document.activeElement.dataset.bind, 'meta.name');
  Object.defineProperty(a.w.document, 'activeElement', { configurable: true, get: () => null }); a.ctx.renderStage(); delete a.w.document.activeElement;
  assert.equal(a.ctx.merge({ x: 1, subscribers: [], delivery: {} }, { x: undefined }).x, 1);
  a.ctx.go(1); a.ctx.schedulePreview(); await wait(150);
  assert.deepEqual(a.errors, []); a.close();
});

test('undo and redo, by button and keyboard', async () => {
  const a = await start(), name = () => a.state.meta.name, first = name();
  a.act('undo'); assert.equal(name(), first, 'nothing to undo yet');
  a.ctx.A.undo(); a.ctx.A.redo();
  a.fill('[data-bind="meta.name"]', 'Two'); await wait(500);
  a.act('undo'); assert.equal(name(), first); await a.said(/Undone/);
  a.act('redo'); assert.equal(name(), 'Two'); await a.said(/Redone/);
  await wait(400);
  a.key('z', { ctrlKey: true }); assert.equal(name(), first);
  a.key('y', { metaKey: true }); assert.equal(name(), 'Two');
  for (let i = 0; i < 85; i++) { a.state.meta.tagline = 't' + i; await a.ctx.flush(); }
  let steps = 0; while (!a.$('#undoBtn').disabled && steps < 200) { a.ctx.A.undo(); steps++; }
  assert.equal(steps, 79, 'history keeps 80 states');
  a.close();
});

test('keyboard shortcuts', async () => {
  const a = await start(), stage = () => a.state.stage;
  a.key('ArrowRight', { altKey: true }); assert.equal(stage(), 2);
  a.key('ArrowLeft', { altKey: true }); assert.equal(stage(), 1);
  a.key('ArrowLeft', { altKey: true }); assert.equal(stage(), 1);
  a.ctx.go(6); a.key('ArrowRight', { altKey: true }); assert.equal(stage(), 6); a.ctx.go(1);
  const input = a.$('[data-bind="meta.name"]');
  a.key('ArrowRight', { altKey: true }, input); assert.equal(stage(), 1, 'typing keeps its keys');
  a.key('z', { ctrlKey: true, shiftKey: true }); a.key('q');
  assert.ok(a.key('s', { ctrlKey: true }, input).defaultPrevented); assert.match(a.clicks.at(-1).name, /-project\.json$/);
  a.key('?'); await wait(30); assert.ok(a.$('.scrim'), 'shortcuts dialog: ' + a.$$('.toast').map(t => t.textContent) + a.errors);
  await a.modal('Keyboard shortcuts');
  a.key('ArrowRight', { altKey: true }); assert.equal(stage(), 1, 'dialogs swallow shortcuts');
  a.key('a'); a.key('Escape'); assert.equal(a.$('.scrim'), null);
  a.fire('#stage [data-act=shortcuts]', 'click'); await a.modal('Keyboard shortcuts'); a.click('.scrim .modal'); assert.ok(a.$('.scrim'));
  a.click('.scrim'); assert.equal(a.$('.scrim'), null);
  a.ctx.A.shortcuts(); await a.answer('Keyboard', 'close');
  a.w.document.body.setAttribute('data-locked', 'true');
  a.key('ArrowRight', { altKey: true }); assert.equal(stage(), 1);
  const none = a.w.document.createElement('button'); none.setAttribute('data-act', 'noSuchAction'); a.w.document.body.appendChild(none); none.click();
  assert.deepEqual(a.errors, []); a.close();
});

test('images: upload, drop, link, generate and remove', async () => {
  const a = await start();
  let mode = 'ok', size = {};
  a.w.Image = class { set src(v) { setTimeout(() => { if (mode === 'ok') { Object.assign(this, size); this.onload(); } else this.onerror(); }, 0); } };
  const png = (name = 'my_nice-photo.png', type = 'image/png') => new a.w.File(['x'], name, { type });
  let picked = 0; a.$('#fileImg').click = () => { picked++; };
  a.file('#fileImg', [png()]); await wait(30); assert.equal(a.state.hero, null, 'no target chosen yet');
  a.act('imgUpload', '[data-path="hero"]'); assert.equal(picked, 1);
  size = { naturalWidth: 2400, naturalHeight: 1200 };
  a.file('#fileImg', [png()]); await until(() => a.state.hero, 'hero');
  assert.match(a.state.hero.src, /^data:image\/jpeg/); assert.equal(a.state.hero.alt, 'my nice photo'); await a.said(/Image added/);
  a.act('imgRemove', '[data-path="hero"]'); assert.equal(a.state.hero, null);
  const drop = (path, file) => { const z = a.$('[data-drop="' + path + '"]'); const over = a.fire(z.firstElementChild, 'dragover'); assert.ok(over.defaultPrevented); assert.ok(z.classList.contains('over')); a.fire(z, 'dragleave'); assert.ok(!z.classList.contains('over')); const e = new a.w.Event('drop', { bubbles: true, cancelable: true }); e.dataTransfer = { files: file ? [file] : [] }; z.dispatchEvent(e); assert.ok(e.defaultPrevented); };
  size = { width: 100, height: 50 };
  a.state.logo = null; drop('logo', png()); await until(() => a.state.logo, 'logo'); assert.match(a.state.logo.src, /^data:image\/png/); assert.equal(a.state.logo.alt, a.state.meta.name + ' logo'); await a.said(/Logo added/);
  assert.ok(a.$('[data-act=dfLogo]'));
  size = {};
  drop('topics.0.image', png('vector.svg', '')); await until(() => a.state.topics[0].image, 'svg'); assert.match(a.state.topics[0].image.src, /^data:image\/png/);
  a.state.sponsors = [{ logo: null }];
  const zone = a.w.document.createElement('div'); zone.dataset.drop = 'sponsors.0.logo'; a.$('#stage').appendChild(zone);
  const e = new a.w.Event('drop', { bubbles: true, cancelable: true }); e.dataTransfer = { files: [png()] }; zone.dispatchEvent(e);
  await until(() => a.state.sponsors[0].logo, 'sponsor logo'); assert.equal(a.state.sponsors[0].logo.alt, 'my nice photo logo');
  drop('hero', null); await a.said(/Drop an image file/);
  a.clearToasts(); drop('hero', new a.w.File(['x'], 'a.txt', { type: 'text/plain' })); await a.said(/Drop an image file/);
  const big = png(); Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 }); drop('hero', big); await a.said(/over 15 MB/);
  mode = 'bad'; drop('hero', png()); await a.said(/not an image the browser can read/);
  const Real = a.w.FileReader; a.w.FileReader = class { readAsDataURL() { setTimeout(() => this.onerror(), 0); } };
  drop('hero', png()); await a.said(/Could not read that file/); a.w.FileReader = Real;
  for (const t of ['dragover', 'dragleave', 'drop']) { a.fire(a.w.document.body, t); a.fire(a.w.document, t); }

  const url = async (path, value, id = 'ok') => { a.act('imgUrl', '[data-path="' + path + '"]'); const m = await a.modal('Image link'); m.querySelector('[name=v]').value = value; a.click(m.querySelector('[data-mbtn=' + id + ']')); await wait(30); };
  await url('hero', 'https://x.test/p.png', 'cancel'); assert.equal(a.state.hero, null);
  await url('hero', 'nope'); await a.said(/full https/); assert.equal(a.state.hero, null);
  a.w.claude = {};
  await url('hero', 'https://x.test/p.png '); assert.equal(a.state.hero.src, 'https://x.test/p.png'); await a.said(/inside claude\.ai/);
  delete a.w.claude;
  a.state.hero.alt = 'kept'; await url('hero', 'https://x.test/q.png'); assert.deepEqual({ ...a.state.hero }, { src: 'https://x.test/q.png', alt: 'kept', credit: '' });
  a.act('imgCover', '[data-path="hero"]'); assert.match(a.state.hero.src, /^data:image\/jpeg/); assert.match(a.state.hero.alt, /cover illustration$/);
  a.state.theme.mode = 'light'; a.ctx.A.imgCover({ dataset: { path: 'hero', q: 'A very long title that has to wrap over several lines of the cover art' } });
  a.state.topics.forEach((t, i) => { t.image = i === 0 ? { src: '' } : i === 1 ? { src: 'https://x.test/1.png' } : null; });
  const missing = a.state.topics.length - 1;
  a.act('autoCovers'); await a.said(new RegExp(missing + ' covers generated')); assert.ok(a.state.topics.every(t => t.image.src));
  a.act('autoCovers'); await a.said(/already has an image/);
  a.state.topics = []; a.ctx.renderStage(); assert.equal(a.$('[data-path="hero"][data-act=imgSearch]').dataset.q, a.state.meta.name);
  a.state.logo = null; a.state.hero = { src: a.w.NL.DF_LOGO }; a.ctx.renderStage(); assert.ok(a.$('img[src="icons/df-logo.jpg"]'));
  assert.deepEqual(a.errors, []); a.close();
});

test('image search: results, picking one, and failures', async () => {
  const a = await start(), seen = [];
  let answer = () => reply({ results: [{ url: 'https://x.test/full.jpg', thumbnail: 'https://x.test/t.jpg', title: 'Sea', creator: 'Ann', license: 'by', license_version: '4.0' }, { url: 'https://x.test/b.jpg' }] });
  a.w.fetch = async u => { seen.push(u); return answer(); };
  const open = async () => { a.act('imgSearch', '[data-path="hero"]'); await a.modal('Search free images'); await until(() => a.$('#osres') && !/Searching/.test(a.$('#osres').textContent) && a.$('#osres').innerHTML, 'results'); };
  await open();
  assert.match(seen[0], /api\.openverse\.org.*q=/); assert.equal(a.$$('#osres [data-os]').length, 2);
  assert.equal(a.$$('#osres img')[1].alt, 'Result 2');
  a.click('#osres'); a.key('a', {}, a.$('#osq')); const n = seen.length;
  a.key('Enter', {}, a.$('#osq')); a.click('#osgo'); await wait(30); assert.equal(seen.length, n + 2);
  a.click('#osres [data-os="0"] img');
  assert.equal(a.$('.scrim'), null); assert.deepEqual({ ...a.state.hero }, { src: 'https://x.test/full.jpg', alt: 'Sea', credit: '"Sea" by Ann (BY 4.0)' });
  await open(); a.click('#osres [data-os="1"]'); assert.equal(a.state.hero.credit, 'Photo'); assert.ok(a.state.hero.alt);
  answer = () => reply({ results: [{ url: 'u', license: 'cc0' }] }); await open(); a.click('#osres [data-os="0"]'); assert.equal(a.state.hero.credit, 'Photo (CC0 )');
  answer = () => reply({}); await open(); assert.match(a.$('#osres').textContent, /No results/); a.click('.scrim [data-mbtn=close]');
  answer = () => reply('', 500); await open(); assert.match(a.$('#osres').textContent, /Openverse answered 500/); a.click('.scrim [data-mbtn=close]');
  a.w.claude = {}; await open(); assert.match(a.$('#osres').textContent, /from inside claude\.ai/);
  assert.deepEqual(a.errors, []); a.close();
});
