/* Tests for the December 2026 review fixes (docs/review-2026-12.md). India's time zone is used on purpose:
   it is ahead of UTC, which is where UTC-based date code goes wrong. */
process.env.TZ = 'Asia/Kolkata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, until, wait, read } from './app.mjs';

const start = async opts => { const a = await openApp(opts); await a.signUp(); await a.ready(); return a; };
const goto = (a, n) => a.click('[data-act="goto"][data-n="' + n + '"]');
const doc = (a, html) => new a.w.DOMParser().parseFromString(html, 'text/html');
async function reopenWith(a, files) {
  await a.NL.auth.lock();
  for (const [name, value] of Object.entries(files)) await a.NL.vault.writeJSON(name, value);
  const b = await openApp({ idb: a.idb, local: a.local() }); await b.signIn(); await b.continueDraft();
  return b;
}
async function openFile(a, text) {
  const input = a.$('#fileJson'); Object.defineProperty(input, 'files', { configurable: true, value: [{ text: async () => text }] });
  input.dispatchEvent(new a.w.Event('change'));
}

test('dates use the local calendar day, not the UTC one', async () => {
  const a = await openApp(), N = a.NL;
  const early = new a.w.Date(2026, 11, 26, 2, 0);
  assert.equal(early.toISOString().slice(0, 10), '2026-12-25', 'UTC is still on the day before');
  assert.equal(N.localDate(early), '2026-12-26');
  assert.equal(N.sampleState().meta.date, N.localDate());
  a.close();
});

test('the sponsor calendar starts on the issue date and moves exactly two weeks', async () => {
  const a = await start(); goto(a, 4);
  const issue = a.$('[data-bind="meta.date"]').value, days = () => a.$$('.cal .day').map(d => d.dataset.d);
  const shift = (d, n) => { const x = new a.w.Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return a.NL.localDate(x); };
  assert.equal(days()[0], issue);
  assert.deepEqual(days(), Array.from({ length: 14 }, (_, k) => shift(issue, k)));
  a.click('[data-act="calShift"][data-n="14"]');
  assert.equal(days()[0], shift(issue, 14));
  a.close();
});

test('double-booked days are flagged and fixed, and sponsor fields cannot inject markup', async () => {
  const a = await start(), today = a.NL.localDate(), bad = 'x"><img id="pwn" src="x">';
  const sp = (id, name) => ({ id, name, tagline: '', logo: null, productName: '', productImage: null, content: 'Hi', ctaLabel: 'Go', ctaUrl: 'https://example.com', links: [], social: [], dates: [today] });
  assert.deepEqual([...a.NL.sponsorClashes({ sponsors: [sp('a', 'A'), sp('b', 'B')] })], [today]);
  const b = await reopenWith(a, { 'store/stage-4.json': { stageFile: 4, sponsors: [sp(bad, 'First'), sp('two', 'Second')], sponsorCfg: { placement: 'middle', look: 'card', label: 'Sponsor', disclose: true } } });
  goto(b, 4);
  assert.equal(b.$('#pwn'), null, 'no injected element');
  assert.equal(b.$('[data-spid]').dataset.spid, bad);
  assert.equal(b.$('#spPreview').getAttribute('sandbox'), 'allow-same-origin');
  b.act('spFixClash'); await wait(600);
  const s4 = await b.NL.vault.readJSON('store/stage-4.json');
  assert.deepEqual(JSON.parse(JSON.stringify(s4.sponsors.map(s => s.dates))), [[today], []]);
  assert.equal(b.$('[data-act="spFixClash"]'), null);
  assert.deepEqual(b.errors, []); a.close(); b.close();
});

test('the email accepts only hex colours and web or mail links', async () => {
  const a = await openApp(), N = a.NL, s = N.sampleState(); s.delivery.method = 'export';
  s.style.accentOverride = 'red;" onmouseover="alert(1)'; s.style.textOverride = '#123456';
  s.topics[0].subs[0].link = 'javascript:alert(1)'; s.topics[0].subs[1].link = 'mailto:hello@example.com';
  s.topics[0].subs[2].body = 'See [the list](https://example.com/a/**b**/c) and **bold**.';
  s.cta.url = ' JavaScript:alert(2)'; s.meta.webUrl = 'data:text/html,hi'; s.meta.unsubscribeUrl = 'javascript:alert(3)'; s.meta.subscribeUrl = 'vbscript:x';
  const d = doc(a, N.render(s)), hrefs = [...d.querySelectorAll('a')].map(x => x.getAttribute('href'));
  assert.equal(d.querySelectorAll('[onmouseover]').length, 0);
  assert.ok(hrefs.every(h => /^(https?:|mailto:|#$)/.test(h)), hrefs.join(' '));
  assert.ok(hrefs.includes('mailto:hello@example.com'));
  assert.ok(hrefs.includes('https://example.com/a/**b**/c'), 'a * inside a link stays in the link');
  assert.equal([...d.querySelectorAll('a')].find(x => x.textContent === 'Unsubscribe').getAttribute('href'), '#');
  assert.match(N.render(s), /color:#123456/);
  assert.equal(N.safeColor('#abc'), '#abc'); assert.equal(N.safeColor('url(x)'), '');
  for (const u of ['javascript:x', 'data:x', 'https://', 'https://exa mple.com', '//x.com', 'ftp://x.com']) assert.equal(N.safeUrl(u), '', u);
  for (const u of ['https://example.com', 'http://a.b/c?d=1', 'mailto:a@b.co', '{{ unsubscribe_url }}']) assert.equal(N.safeUrl(u), u, u);
  assert.doesNotMatch(N.toText(s) + N.toMarkdown(s), /javascript:|data:text/i);
  a.close();
});

test('UTM tags go on content links only, and only when switched on', async () => {
  const a = await openApp(), N = a.NL, s = N.sampleState(); s.delivery.method = 'export';
  s.topics[0].subs[0].link = 'https://example.com/a?x=1#part';
  s.topics[0].subs[1].body = 'Read [this](https://example.com/b?y=2&z=3).';
  s.sponsors[0].dates = [s.meta.date]; s.sponsors[0].ctaUrl = 'https://sponsor.example/?utm_source=theirs';
  const off = N.render(s); assert.doesNotMatch(off, /utm_campaign/);
  s.delivery.utm = { on: true, source: 'newsletter', medium: 'email', campaign: '' };
  const d = doc(a, N.render(s)), hrefs = [...d.querySelectorAll('a')].map(x => x.getAttribute('href'));
  assert.ok(hrefs.includes('https://example.com/a?x=1&utm_source=newsletter&utm_medium=email&utm_campaign=the-singularity-point-issue-1#part'), hrefs.join('\n'));
  assert.ok(hrefs.includes('https://example.com/b?y=2&z=3&utm_source=newsletter&utm_medium=email&utm_campaign=the-singularity-point-issue-1'));
  assert.ok(hrefs.includes('https://sponsor.example/?utm_source=theirs'), 'a sponsor\'s own tags win');
  assert.equal([...d.querySelectorAll('a')].find(x => x.textContent === 'Unsubscribe').getAttribute('href'), 'https://example.com/unsubscribe');
  assert.match(N.toText(s), /example\.com\/a\?x=1&utm_source=newsletter/);
  assert.match(N.toMarkdown(s), /\(https:\/\/example\.com\/b\?y=2&z=3&utm_source=newsletter/);
  s.delivery.utm.campaign = 'winter'; assert.match(N.trackUrl('https://x.com', s), /utm_campaign=winter/);
  a.close();
});

test('link tracking can be switched on in stage 3 and is saved', async () => {
  const a = await start(); goto(a, 3);
  const box = a.$('[data-bind="delivery.utm.on"]'); assert.ok(box); box.checked = true; box.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  a.fill('[data-bind="delivery.utm.campaign"]', 'launch'); await wait(700);
  assert.deepEqual({ ...(await a.NL.vault.readJSON('store/stage-3.json')).delivery.utm }, { on: true, source: 'newsletter', medium: 'email', campaign: 'launch' });
  a.close();
});

test('every version of the email carries the postal address, web link and unsubscribe link', async () => {
  const a = await openApp(), N = a.NL, s = N.sampleState();
  s.meta.address = '12 Beach Road, Chennai'; s.meta.webUrl = 'https://example.com/web';
  const t = N.toText(s), m = N.toMarkdown(s), h = N.render(s);
  for (const x of [t, m]) { assert.match(x, /12 Beach Road, Chennai/); assert.match(x, /example\.com\/web/); assert.match(x, /example\.com\/unsubscribe/); }
  assert.match(m, /\[Unsubscribe\]\(https:\/\/example\.com\/unsubscribe\)/);
  assert.match(h, /role="article" aria-roledescription="email"/); assert.match(h, /x-apple-disable-message-reformatting/);
  assert.match(h, /Plus one tool worth trying and a short reading list(&#847;&zwnj;&nbsp;){60}<\/div>/);
  assert.match(h, /mso-padding-alt/);
  s.meta.preheader = ''; assert.doesNotMatch(N.render(s), /&#847;/);
  a.close();
});

test('list import reads Excel, European and quoted CSV files', async () => {
  const a = await openApp(), L = a.NL.lists, p = t => [...L.parse(t)].map(r => ({ ...r }));
  let r = p('\uFEFFEmail,First Name\r\nASHA@Example.com,Asha\r\n');
  assert.equal(r.length, 1); assert.equal(r[0].email, 'asha@example.com'); assert.equal(r[0].first_name, 'Asha');
  r = p('email;name;consent\n"ben@example.com";"Ben Kumar, PhD";yes');
  assert.equal(r[0].email, 'ben@example.com'); assert.equal(r[0].first_name, 'Ben'); assert.equal(r[0].consent, 'yes');
  r = p('email,first_name,notes\ncara@example.com,"Ca""ra","line one\nline two"\ndan@example.com,Dan,');
  assert.equal(r.length, 2); assert.equal(r[0].first_name, 'Ca"ra'); assert.equal(r[1].email, 'dan@example.com');
  r = p('email,consent_date,consent\ne@example.com,2026-01-02,yes');
  assert.equal(r[0].consent, 'yes'); assert.equal(r[0].date, '2026-01-02');
  r = p('E-mail Address\tFull Name\nmailto:F@Example.com\tFay Lee');
  assert.equal(r[0].email, 'f@example.com'); assert.equal(r[0].first_name, 'Fay');
  r = p('Email\nGus Roy <gus@example.com>');
  assert.equal(r[0].email, 'gus@example.com');
  r = p('Contact,Email verified\nhal@example.com,yes');
  assert.equal(r[0].email, 'hal@example.com', 'falls back to the column that holds addresses');
  const s = a.NL.sampleState(); s.subscribers[0].email = 'Reader.One@Example.com'; s.suppress = ['ivy@gmial.com'];
  const g = L.analyze(L.parse('reader.one@example.com\nivy@gmial.com\nJOE@example.com\njoe@example.com'), s);
  assert.equal(g.existing.length, 1); assert.equal(g.suppressed.length, 1); assert.equal(g.dup.length, 1); assert.equal(g.ok.length, 1);
  a.close();
});

test('a CSV saved by Excel imports from the stage 3 button', async () => {
  const a = await start(); goto(a, 3);
  const input = a.$('#fileCsv'); Object.defineProperty(input, 'files', { configurable: true, value: [new a.w.File(['\uFEFFEmail,First Name\r\nNew.Reader@Example.com,Nia\r\n'], 'export.csv', { type: 'text/csv' })] });
  input.dispatchEvent(new a.w.Event('change'));
  await until(() => a.$('.scrim input[name=date]'), 'review');
  assert.equal(a.$('.scrim input[name=date]').value, a.NL.localDate());
  assert.match(a.$('.scrim .grid-stats').textContent, /1ready/);
  a.click('[data-mbtn=ok]'); await wait(700);
  const s3 = await a.NL.vault.readJSON('store/stage-3.json');
  assert.ok(s3.subscribers.some(x => x.email === 'new.reader@example.com' && x.first_name === 'Nia' && x.consent === 'unknown'));
  a.close();
});

test('fields no stage file names are kept instead of dropped', async () => {
  const a = await openApp(), P = a.NL.persist, s = a.NL.sampleState();
  s.futureSetting = { on: true, providers: [{ id: 'x', apiKey: 'sk-secret', token: 't' }] }; s.meta.newsletterLanguage = 'ta'; s.apiKeys = { kit: 'kit_secret' };
  const payloads = P.stagePayloads(s), back = P.applyStages(a.NL.sampleState(), payloads);
  assert.deepEqual(JSON.parse(JSON.stringify(back.futureSetting)), { on: true, providers: [{ id: 'x' }] }); assert.equal(back.meta.newsletterLanguage, 'ta'); assert.equal(back.version, 1);
  assert.doesNotMatch(JSON.stringify(payloads), /sk-secret|kit_secret/, 'secrets are never kept by the catch-all');
  a.close();
});

test('typing in one field rewrites only the stage file it belongs to', async () => {
  const a = await start(), V = a.NL.vault, orig = V.writeJSON, wrote = [];
  V.writeJSON = (name, v) => { if (name.startsWith('store/')) wrote.push(name); return orig(name, v); };
  a.fill('[data-bind="meta.name"]', 'Only Stage One'); await wait(700);
  assert.deepEqual(wrote, ['store/stage-1.json']);
  V.writeJSON = orig; a.close();
});

test('the same draft open in two tabs gets a warning', async () => {
  const a = await openApp(); a.w.BroadcastChannel = BroadcastChannel; await a.signUp(); await a.ready();
  const b = await openApp({ idb: a.idb, local: a.local() }); b.w.BroadcastChannel = BroadcastChannel; await b.signIn(); await b.continueDraft();
  for (const x of [a, b]) await until(() => x.$$('.toast.bad').some(t => /another tab/.test(t.textContent)), 'warning');
  a.close(); b.close();
});

test('library rows and restored files stay safe: odd entries and mixed-case do-not-email addresses', async () => {
  const a = await start();
  await a.NL.vault.writeJSON('library.json', [{ id: 'z', name: 'N', issue: 1, subject: '', note: '', words: '<img id="pwn" src="x">', savedAt: new Date().toISOString() }]);
  a.act('openLibrary'); await until(() => a.$('#libList li[data-id="z"]'), 'row');
  assert.equal(a.$('#pwn'), null); assert.match(a.$('#libList li').textContent, /0 words/);
  a.click('[data-mbtn=close]');
  const file = a.NL.sampleState(); file.suppress = ['READER.ONE@EXAMPLE.COM'];
  await openFile(a, JSON.stringify(file)); await wait(900);
  const s3 = await a.NL.vault.readJSON('store/stage-3.json');
  assert.ok(!s3.subscribers.some(x => x.email === 'reader.one@example.com')); assert.ok(s3.suppress.includes('reader.one@example.com'));
  a.close();
});

test('the accessibility check names vague links, missing alt text and shouting headings', async () => {
  const a = await openApp(), Q = a.NL.quality, s = a.NL.sampleState();
  assert.deepEqual([...Q.access(s)], []);
  s.topics[0].subs[0].link = 'https://example.com'; s.topics[0].subs[0].linkLabel = 'Click here';
  s.topics[0].subs[1].image = { src: 'https://example.com/a.png', alt: '' }; s.topics[1].subs[0].title = 'BIG NEWS TODAY';
  const out = Q.access(s).join(' ');
  assert.match(out, /click here/); assert.match(out, /no alt text/); assert.match(out, /capitals/);
  assert.match(a.NL.ui.scoreCard(s), /Accessibility/);
  assert.equal(Q.review(s).items.reduce((n, x) => n + x.points, 0), 100, 'the score still adds up to 100');
  a.close();
});

test('the manifest has complete shortcuts, and the Pages deploy waits for the tests', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(m.shortcuts.length >= 3); for (const s of m.shortcuts) { assert.ok(s.short_name && s.description && s.icons.length, s.name); assert.match(s.url, /^\.\/#stage-[1-6]$/); }
  assert.ok(m.icons.some(i => i.purpose === 'maskable')); assert.equal(m.lang, 'en');
  const y = read('.github/workflows/pages.yml');
  assert.match(y, /needs: test/); assert.match(y, /npm test/); assert.match(y, /path: _site/);
});
