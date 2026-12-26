/* Email list: parsing, classification, the import review, the list card and its actions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, until, wait } from './app.mjs';

const app = await openApp();
const { w, NL, $, $$ } = app;
let ctx;
const realSponsors = NL.ui.sponsors;
NL.ui.sponsors = c => { ctx = c; return realSponsors(c); };
await app.signUp(); await app.ready();
app.click('[data-act=goto][data-n="4"]');
app.click('[data-act=goto][data-n="3"]');
test.after(() => app.close());

const L = NL.lists, st = () => ctx.state, json = v => JSON.parse(JSON.stringify(v));
const reader = (email, extra) => Object.assign({ email, first_name: '', consent: 'unknown', source: '', consentDate: '' }, extra);
const setList = (subs, more) => { st().subscribers = subs; Object.assign(st(), more); ctx.renderStage(); };
const toast = () => $$('.toast').map(t => t.textContent).at(-1);
const clearToasts = () => $$('.toast').forEach(t => t.remove());
const modalBox = () => until(() => $$('.scrim').at(-1), 'modal');
/* Fill the named fields of the open dialog and press one of its buttons. */
async function answer(button, fields = {}) {
  const box = await modalBox();
  for (const [k, v] of Object.entries(fields)) { const el = box.querySelector('[name="' + k + '"]'); if (el.type === 'checkbox') el.checked = v; else el.value = v; }
  box.querySelector('[data-mbtn=' + button + ']').click(); await wait(20);
}
const change = (el, value) => { el.value = value; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const today = () => NL.localDate();

test('yes/no words and address cleaning', () => {
  assert.ok(['Yes', ' opted-in ', 'consented', '1'].every(L.yes)); assert.ok(['No', 'opted out', 'revoked'].every(L.no));
  assert.ok(!L.yes(null) && !L.no(undefined));
  assert.equal(L.clean(' Ann <ANN@X.com> '), 'ann@x.com'); assert.equal(L.clean('mailto:<a@b.co>).'), 'a@b.co');
  assert.equal(L.clean('<a@b.co>'), 'a@b.co'); assert.equal(L.clean(undefined), '');
});

test('CSV: quotes, embedded breaks, any line ending, blank rows dropped', () => {
  assert.deepEqual(json(L.csv('a,"b ""q"", c\nd"\r\n\r\ne, f\rg,h"i', ',')), [['a', 'b "q", c\nd'], ['e', 'f'], ['g', 'h"i']]);
  assert.equal(L.delimiter('a;b;c,"d,e,f,g"'), ';'); assert.equal(L.delimiter('a\tb'), '\t'); assert.equal(L.delimiter('single'), ',');
});

test('parse: CSV columns found by header, by content, or not at all', () => {
  const r = json(L.parse('\uFEFFE-mail Address;Full Name;Opt-in;Sign up source;Consent date\nA@x.com;Asha Rao;yes;web;2026-01-02\nb@x.com;;no;;\nc@x.com;Cy;maybe\n;x'));
  assert.deepEqual(r[0], { email: 'a@x.com', first_name: 'Asha', consent: 'yes', source: 'web', date: '2026-01-02', raw: 'A@x.com;Asha Rao;yes;web;2026-01-02' });
  assert.deepEqual(r.slice(1).map(x => [x.email, x.first_name, x.consent]), [['b@x.com', '', 'no'], ['c@x.com', 'Cy', ''], ['', 'x', '']]);
  assert.equal(r[2].source, ''); assert.equal(r[2].date, '');
  const t = json(L.parse('email\tfirst name\tsubscribed at\nd@x.com\tDee\t2026-02-02\ne@x.com'));
  assert.equal(t[0].first_name, 'Dee'); assert.equal(t[0].date, '2026-02-02'); assert.equal(t[0].raw, 'd@x.com Dee 2026-02-02');
  assert.equal(t[1].first_name, '');
  const g = json(L.parse('Email status,Who,Date\nok,f@x.com,2026-03-03\nok'));
  assert.equal(g[0].email, 'f@x.com'); assert.equal(g[0].date, '2026-03-03'); assert.equal(g[1].email, '');
  assert.equal(json(L.parse('email status,who\nok,nobody'))[0].email, '');
  assert.deepEqual(json(L.parse('email status,who')), []);
  assert.equal(json(L.parse('email,name\nz@x.com'))[0].first_name, '');
});

test('parse: pasted addresses, with names and junk', () => {
  const r = json(L.parse('a@x.com; Ben Kumar <BEN@x.com>\ncara@x.com, Cara\n\n ;; \nnot an address\nd@x.com, e@x.com'));
  assert.deepEqual(r.map(x => [x.email, x.first_name]), [['a@x.com', ''], ['ben@x.com', 'Ben'], ['cara@x.com', 'Cara'], ['', ''], ['d@x.com', ''], ['e@x.com', '']]);
  assert.deepEqual(json(L.parse(null)), []);
});

test('analyze sorts every row into one group', () => {
  const rows = ['ok@x.com', 'bad', '', 'me@gmial.com', 'me@gmail.com', 'have@x.com', 'gone@x.com', 'old@gmial.com', 'info2@x.com', 't@yopmail.com'].map(email => ({ email, consent: '' }));
  rows.push({ email: 'no@x.com', consent: 'no' });
  const g = L.analyze(rows, { subscribers: [{ email: 'HAVE@x.com' }, {}], suppress: ['Gone@x.com', 'old@gmial.com'] });
  const got = json(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.map(r => r.email)])));
  assert.deepEqual(got, { ok: ['ok@x.com'], typo: ['me@gmial.com'], role: ['info2@x.com'], disposable: ['t@yopmail.com'], dup: ['me@gmail.com'], existing: ['have@x.com'], suppressed: ['gone@x.com', 'old@gmial.com'], invalid: ['bad', ''], declined: ['no@x.com'] });
  assert.equal(L.analyze([{ email: 'a@x.com' }], { subscribers: [] }).ok.length, 1);
});

test('only confirmed readers are sendable', () => {
  assert.deepEqual(json(L.sendable({ subscribers: [reader('a@x.com', { consent: 'confirmed' }), reader('b@x.com')] })).map(s => s.email), ['a@x.com']);
});

test('permission email wording follows the newsletter details', () => {
  const s = { meta: { name: 'Paper', tagline: 'Short Reads', subscribeUrl: 'https://s.test', fromName: 'Ann' }, delivery: { frequency: 'weekly' }, topics: [{ title: 'A' }, { title: 'B', include: false }] };
  const a = L.permissionEmail(s);
  assert.equal(a.subject, 'Would you like to receive Paper?');
  assert.match(a.body, /Paper - short Reads\. It is a weekly email about A\./); assert.match(a.body, /confirm here: https:\/\/s\.test/); assert.match(a.body, /Thank you,\nAnn$/);
  s.meta = { name: 'Paper', author: 'Bo' }; s.delivery.frequency = 'one-off'; s.topics = [];
  const b = L.permissionEmail(s);
  assert.match(b.body, /starting Paper\. It is a short email\./); assert.match(b.body, /To join, simply reply/); assert.match(b.body, /\nBo$/);
  delete s.meta.author; assert.match(L.permissionEmail(s).body, /\nPaper$/);
});

test('import review: empty input asks for addresses, cancel adds nothing', async () => {
  setList([]); clearToasts();
  $('#bulk').value = '  '; app.act('addEmails');
  assert.equal(toast(), 'Paste at least one address.');
  $('#bulk').value = 'a@x.com'; app.act('addEmails');
  const box = await modalBox();
  assert.match(box.textContent, /1 rows read from pasted text/); assert.doesNotMatch(box.textContent, /permission column|Fix likely|role addresses such/);
  assert.equal(box.querySelector('[name=source]').value, '');
  await answer('cancel'); assert.equal(st().subscribers.length, 0);
});

test('import review: every group is shown, long lists are cut, ticked groups are added', async () => {
  setList([reader('have@x.com')], { suppress: ['gone@x.com'] }); clearToasts();
  const roles = Array.from({ length: 41 }, (_, i) => 'sales' + i + '@x.com');
  const csv = 'email,first name,consent,source,consent date\n' + ['ok@x.com,Ok,,,', 'yes@x.com,Y,yes,form,2025-05-05', 'a@gmial.com', 'b@gmal.com', 'c@gamil.com', 'd@gnail.com', 't@yopmail.com', 'broken', 'gone@x.com', 'no@x.com,N,no', ...roles].join('\n');
  NL.ui.reviewImport(csv, 'list.csv');
  let box = await modalBox();
  assert.match(box.textContent, /permission column was found/);
  assert.match(box.textContent, /a@gmial\.com → a@gmail\.com.* \.\.\./); assert.match(box.textContent, /sales39@x\.com \.\.\./);
  for (const re of [/Invalid rows skipped/, /do-not-email list/, /they did not agree/, /disposable addresses/]) assert.match(box.textContent, re);
  assert.equal(box.querySelector('[name=source]').value, 'list.csv');
  /* "not sure": rows that already say yes are confirmed, the rest wait */
  await answer('ok', { incRole: true, incDisp: true, source: '' });
  const by = Object.fromEntries(st().subscribers.map(s => [s.email, s]));
  assert.equal(st().subscribers.length, 1 + 2 + 4 + 41 + 1);
  assert.deepEqual([by['yes@x.com'].consent, by['yes@x.com'].source, by['yes@x.com'].consentDate], ['confirmed', 'form', '2025-05-05']);
  assert.deepEqual([by['ok@x.com'].consent, by['ok@x.com'].source, by['ok@x.com'].consentDate], ['unknown', 'Imported, not yet confirmed', '']);
  assert.ok(by['a@gmail.com'] && by['sales0@x.com'].role && by['t@yopmail.com']);
  assert.equal(toast(), '48 added, 47 need permission before you can email them');
});

test('import review: a permission basis needs the confirmation tick; typos can be left alone', async () => {
  setList([], { suppress: undefined }); clearToasts();
  NL.ui.reviewImport('email\ng@gmial.com\nh@x.com\ninfo@x.com\nq@yopmail.com\nbad', 'f.csv');
  const first = await modalBox();
  assert.doesNotMatch(first.textContent, /g@gmial\.com.* \.\.\./);
  await answer('ok', { basis: 'event' });
  assert.match(toast(), /Tick the confirmation/);
  await until(() => $$('.scrim').length === 1, 'dialog again');
  await answer('ok', { basis: 'event', attest: true, fixTypos: false, source: '', date: '' });
  assert.deepEqual(json(st().subscribers.map(s => [s.email, s.consent, s.source, s.consentDate])), [['h@x.com', 'confirmed', 'Event signup', today()], ['g@gmial.com', 'confirmed', 'Event signup', today()]]);
  assert.equal(toast(), '2 added');
  setList([]); NL.ui.reviewImport('i@x.com', 'f');
  await answer('ok', { basis: 'form', attest: true, source: 'June meetup', date: '2026-06-01' });
  assert.deepEqual([st().subscribers[0].source, st().subscribers[0].consentDate], ['June meetup', '2026-06-01']);
});

test('list card: counts, rows, search, status filter and the 300 row cap', () => {
  setList([], { suppress: undefined });
  assert.match($('#stage').textContent, /Your list is empty/);
  for (const a of ['askPermission', 'confirmRequested', 'exportConsent', 'removeUnconfirmed', 'clearList']) assert.ok($('[data-act=' + a + ']').disabled, a);
  setList([reader('a@x.com', { first_name: 'Ann', consent: 'confirmed', source: 'web', consentDate: '2026-01-01', role: true }), reader('b@x.com', { consent: 'requested' }), { email: 'c@x.com' }]);
  assert.equal($('[data-act=askPermission]').textContent, 'Ask 1 person for permission');
  assert.deepEqual($$('.tbl select').map(s => s.value), ['confirmed', 'requested', 'unknown']);
  assert.match($('.tbl').textContent, /role.*web, 2026-01-01/s);
  const f = $('#filter3'); f.value = 'ann'; f.setSelectionRange(3, 3); f.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal($$('.tbl tbody tr').length, 1); assert.equal(w.document.activeElement.id, 'filter3');
  $('#filter3').value = 'zzz'; $('#filter3').dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match($('.tbl').textContent, /No match/);
  $('#filter3').value = ''; $('#filter3').dispatchEvent(new w.Event('input', { bubbles: true }));
  change($('#status3'), 'unknown'); assert.equal($$('.tbl tbody tr').length, 1); assert.match($('.tbl').textContent, /c@x\.com/);
  change($('#status3'), 'all');
  setList(Array.from({ length: 301 }, (_, i) => reader('p' + i + '@x.com')));
  assert.equal($$('.tbl tbody tr').length, 300); assert.match($('#stage').textContent, /Showing 300 of 301/);
  assert.equal($('[data-act=askPermission]').textContent, 'Ask 301 people for permission');
});

test('typing in the filter is safe when the next screen has no filter box', () => {
  const stray = w.document.createElement('input'); stray.id = 'filter3'; w.document.body.appendChild(stray);
  const real = ctx.renderStage; st().stage = 1; real(); stray.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal($$('#filter3').length, 1);
  stray.remove(); st().stage = 3; real();
  w.document.body.dispatchEvent(new w.Event('input', { bubbles: true }));
  w.document.dispatchEvent(new w.Event('change'));
});

test('changing a permission: confirming asks how they agreed', async () => {
  setList([reader('a@x.com', { source: 'card' })]);
  change($('[data-consent="0"]'), 'confirmed'); await answer('cancel');
  assert.equal(st().subscribers[0].consent, 'unknown'); assert.equal($('[data-consent="0"]').value, 'unknown');
  change($('[data-consent="0"]'), 'confirmed'); await answer('ok', {});
  assert.deepEqual([st().subscribers[0].consent, st().subscribers[0].source, st().subscribers[0].consentDate], ['confirmed', 'Replied yes', today()]);
  change($('[data-consent="0"]'), 'confirmed'); await wait(20); assert.equal($$('.scrim').length, 0);
  change($('[data-consent="0"]'), 'requested'); await wait(20);
  assert.deepEqual([st().subscribers[0].consent, st().subscribers[0].consentDate], ['requested', '']);
  change($('[data-consent="0"]'), 'confirmed'); (await modalBox()).querySelector('input[name=src]').value = ''; await answer('ok');
  assert.equal(st().subscribers[0].source, 'Replied yes');
});

test('asking for permission: copy or open mail, then mark as asked', async () => {
  const copied = [], opened = [];
  Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async t => copied.push(t) } });
  w.HTMLAnchorElement.prototype.click = function () { opened.push(this.href); };
  setList([reader('a@x.com'), { email: 'b@x.com' }, reader('c@x.com', { consent: 'confirmed' })]);
  app.act('askPermission'); await answer('cancel');
  assert.equal($$('.scrim').length, 0); assert.equal(copied.length, 0);
  app.act('askPermission'); await answer('copy', { subj: 'Hello', body: 'Join?' });
  assert.equal(copied[0], 'BCC: a@x.com,b@x.com\nSubject: Hello\n\nJoin?');
  await answer('cancel'); assert.equal(st().subscribers[0].consent, 'unknown');
  app.act('askPermission'); await answer('mail', { subj: 'S', body: 'B' });
  assert.equal(opened[0], 'mailto:?bcc=a%40x.com%2Cb%40x.com&subject=S&body=B');
  await answer('ok');
  assert.deepEqual(json(st().subscribers.map(s => [s.consent, s.askedAt || ''])), [['requested', today()], ['requested', today()], ['confirmed', '']]);
  setList([reader('one@x.com')]); app.act('askPermission');
  assert.match((await modalBox()).textContent, /Ask 1 person for permission/); await answer('cancel');
  setList(Array.from({ length: 21 }, (_, i) => reader('p' + i + '@x.com'))); app.act('askPermission');
  const box = await modalBox(); assert.match(box.textContent, /Ask 21 people.*p19@x\.com \.\.\./s); await answer('cancel');
});

test('marking replies confirms only the ticked people', async () => {
  setList([reader('a@x.com', { consent: 'requested', first_name: 'Ann', source: 'card' }), reader('b@x.com', { consent: 'requested' }), reader('c@x.com', { consent: 'requested' })]);
  app.act('confirmRequested'); await answer('cancel'); assert.equal(st().subscribers[0].consent, 'requested');
  clearToasts(); app.act('confirmRequested'); assert.match((await modalBox()).textContent, /a@x\.com \(Ann\)/);
  await answer('ok', { c0: true, c1: true });
  assert.deepEqual(json(st().subscribers.map(s => [s.consent, s.source])), [['confirmed', 'card; confirmed by reply'], ['confirmed', 'confirmed by reply'], ['requested', '']]);
  assert.equal(toast(), '2 confirmed');
});

test('removing unconfirmed readers needs a yes', async () => {
  setList([reader('a@x.com', { consent: 'confirmed' }), reader('b@x.com')]);
  app.act('removeUnconfirmed'); await answer('cancel'); assert.equal(st().subscribers.length, 2);
  app.act('removeUnconfirmed'); await answer('ok'); assert.deepEqual(json(st().subscribers.map(s => s.email)), ['a@x.com']);
});

test('consent log export quotes every field', async () => {
  const saved = []; NL.cap.downloads = { save: async f => saved.push({ name: f.filename, text: await new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(f.data); }) }) };
  setList([reader('a@x.com', { first_name: 'A "q"', consent: '', addedAt: 'now' })]);
  app.act('exportConsent'); await until(() => saved.length, 'file');
  assert.match(saved[0].name, /-consent-log\.csv$/);
  assert.equal(saved[0].text, 'email,first_name,permission,source,consent_date,asked_at,added_at\n"a@x.com","A ""q""","unknown","","","","now"\n');
  app.act('planIcs'); await until(() => saved.length === 2, 'calendar');
  assert.match(saved[1].name, /-issues\.ics$/); assert.equal(saved[1].text.match(/BEGIN:VEVENT/g).length, 12);
});

test('do-not-email list removes matching readers and keeps only valid addresses', async () => {
  setList([reader('A@x.com'), reader('b@x.com'), {}], { suppress: undefined });
  app.act('openSuppress'); await answer('cancel'); assert.equal(st().suppress, undefined);
  clearToasts(); app.act('openSuppress'); await answer('ok', { list: 'a@x.com, a@x.com\njunk' });
  assert.deepEqual(json(st().suppress), ['a@x.com']); assert.equal(st().subscribers.length, 2);
  assert.equal(toast(), '1 on the do-not-email list, 1 removed from your list');
  app.act('openSuppress'); assert.equal((await modalBox()).querySelector('textarea').value, 'a@x.com');
  await answer('ok'); assert.equal(toast(), '1 on the do-not-email list');
});

test('no errors were raised', () => assert.deepEqual(app.errors, []));
