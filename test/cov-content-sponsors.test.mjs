/* Stage 4: the sponsor roster, the one-per-day calendar and the preview frame. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, until, wait } from './app.mjs';

const app = await openApp();
const { w, NL, $, $$ } = app;
let ctx, prepare = s => { s.meta.date = ''; s.sponsors = []; };
const real = NL.ui.sponsors;
NL.ui.sponsors = c => { ctx = c; if (prepare) { prepare(c.state); prepare = null; } return real(c); };
await app.signUp(); await app.ready();
app.click('[data-act=goto][data-n="4"]');
test.after(() => app.close());

const st = () => ctx.state, json = v => JSON.parse(JSON.stringify(v));
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return NL.localDate(d); };
const sp = (id, extra) => Object.assign({ id, name: id, tagline: '', logo: null, productName: '', productImage: null, content: '', ctaLabel: '', ctaUrl: '', links: [], social: [], dates: [] }, extra);
const draw = (sponsors, more) => { st().sponsors = sponsors; Object.assign(st(), more); ctx.renderStage(); };
const toast = () => $$('.toast').map(t => t.textContent).at(-1);
const clearToasts = () => $$('.toast').forEach(t => t.remove());
async function answer(button) { const box = await until(() => $$('.scrim').at(-1), 'modal'); box.querySelector('[data-mbtn=' + button + ']').click(); await wait(20); }
const calDay = d => app.click('[data-act=calDay][data-d="' + d + '"]');
const btn = (act, i = 0) => app.click($$('[data-act=' + act + ']')[i]);
const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));

test('with no sponsors and no issue date the calendar starts today and booking asks for a sponsor', () => {
  assert.match($('#stage').textContent, /No sponsors yet/);
  assert.equal($$('.cal .day').length, 14); assert.equal($('.cal .day').dataset.d, day(0));
  assert.ok($('[data-act=calAuto]').disabled);
  clearToasts(); calDay(day(0)); assert.equal(toast(), 'Add a sponsor first.');
  $('[data-act=calAuto]').disabled = false; clearToasts(); btn('calAuto'); assert.equal(toast(), undefined);
});

test('adding, duplicating and deleting sponsors', async () => {
  btn('spAdd');
  assert.equal(st().sponsors.length, 1); assert.ok($('details.sp-card').open);
  st().sponsors[0].dates = [day(1)]; st().sponsors[0].sample = true; ctx.renderStage();
  btn('spDup');
  assert.deepEqual(json([st().sponsors[1].name, st().sponsors[1].dates, st().sponsors[1].sample]), ['New sponsor (copy)', [], false]);
  assert.notEqual(st().sponsors[0].id, st().sponsors[1].id);
  btn('spDel', 1); await answer('cancel'); assert.equal(st().sponsors.length, 2);
  btn('spDel', 1); await answer('ok'); assert.equal(st().sponsors.length, 1);
  draw([sp('bare', { dates: undefined, name: '' })]);
  assert.match($('details h3').textContent, /New sponsor/); assert.match($('details summary').textContent, /0 days booked$/);
  btn('spDel'); assert.match((await until(() => $('.scrim'), 'ask')).textContent, /Their 0 booked days/); await answer('cancel');
});

test('links and socials can be added and removed', () => {
  draw([sp('a')]);
  app.click('[data-act=spAddLink]');
  assert.deepEqual(json(st().sponsors[0].links), [{ label: '', url: 'https://' }]);
  assert.match($('[data-act=spDelLink]').getAttribute('aria-label'), /Remove link 1/);
  const sel = $('[data-spsocial="0"]'); sel.value = '1'; btn('spAddSocial');
  assert.equal(st().sponsors[0].social[0].label, 'LinkedIn');
  assert.match($$('[data-act=spDelLink]')[1].getAttribute('aria-label'), /social linkedin/i);
  $('[data-spsocial="0"]').remove(); btn('spAddSocial');
  assert.equal(st().sponsors[0].social[1].label, NL.socialPlatforms[0].name);
  btn('spDelLink'); assert.equal(st().sponsors[0].links.length, 0);
  draw([sp('a', { links: undefined, social: undefined })]); assert.equal($$('[data-act=spDelLink]').length, 0);
});

test('booking a day: needs a date, one sponsor per day, can be removed', () => {
  draw([sp('a'), sp('b')]);
  clearToasts(); btn('spBook'); assert.equal(toast(), 'Pick a date first.');
  $('#spDate0').value = day(3); btn('spBook'); assert.match(toast(), /^Booked for /);
  $('#spDate0').value = day(3); btn('spBook'); assert.deepEqual(json(st().sponsors[0].dates), [day(3)]);
  $('#spDate1').value = day(3); btn('spBook', 1); assert.match(toast(), /a is already booked on .*One sponsor per day/);
  assert.deepEqual(json(st().sponsors[1].dates), []);
  $('#spDate0').remove(); clearToasts(); btn('spBook'); assert.equal(toast(), 'Pick a date first.');
  app.click('[data-act=spUnbook]'); assert.deepEqual(json(st().sponsors[0].dates), []);
});

test('the calendar books the chosen sponsor, frees days, shifts, fills and clears', async () => {
  draw([sp('a'), sp('b')]);
  const pick = $('#bookFor'); pick.value = 'b'; fire(pick, 'change');
  calDay(day(0)); assert.deepEqual(json(st().sponsors[1].dates), [day(0)]);
  clearToasts(); calDay(day(0)); assert.match(toast(), /is open again/); assert.deepEqual(json(st().sponsors[1].dates), []);
  $('#bookFor').value = 'gone'; const o = w.document.createElement('option'); o.value = 'gone'; $('#bookFor').appendChild(o); o.selected = true; fire($('#bookFor'), 'change');
  calDay(day(1)); assert.deepEqual(json(st().sponsors[0].dates), [day(1)], 'falls back to the first sponsor');
  btn('calShift', 1); assert.equal($('.cal .day').dataset.d, day(14));
  btn('calShift', 0); assert.equal($('.cal .day').dataset.d, day(0));
  clearToasts(); btn('calAuto'); assert.equal(toast(), '13 open days filled, rotating through 2 sponsors');
  assert.equal(st().sponsors[0].dates.length + st().sponsors[1].dates.length, 14);
  btn('calAuto'); assert.equal(toast(), 'No open days in this view');
  btn('calClear'); await answer('cancel'); assert.equal(st().sponsors[1].dates.length > 0, true);
  st().sponsors[0].dates.push(day(30)); btn('calClear'); await answer('ok');
  assert.deepEqual(json(st().sponsors.map(s => s.dates)), [[day(30)], []]);
});

test('double bookings are listed and fixed by keeping the first sponsor', () => {
  assert.deepEqual(json(NL.sponsorClashes({})), []);
  assert.deepEqual(json(NL.sponsorClashes({ sponsors: [{}, { dates: ['b', 'a', 'a'] }, { dates: ['a', 'b'] }, { dates: ['a'] }] })), ['a', 'b']);
  const six = [1, 2, 3, 4, 5, 6].map(day);
  draw([sp('a', { dates: six.slice() }), sp('b', { dates: six.slice() }), sp('c', { dates: undefined })]);
  assert.match($('[role=alert]').textContent, /Double-booked.* \.\.\./);
  clearToasts(); btn('spFixClash'); assert.match(toast(), /^6 extra bookings removed/);
  assert.equal($('[role=alert]'), null); assert.deepEqual(json(st().sponsors[1].dates), []);
  draw([sp('a', { dates: [day(1)] }), sp('b', { dates: [day(1)] })]);
  assert.doesNotMatch($('[role=alert]').textContent, /\.\.\./);
  btn('spFixClash'); assert.match(toast(), /^1 extra booking removed/);
});

test('this issue, upcoming days and the sample notice', () => {
  draw([sp('a', { sample: true, dates: [day(-1), day(1), day(2), day(3), day(4)] })]);
  st().meta.date = day(20); st().cta = { on: true, onlyWithoutSponsor: true, title: '' }; ctx.renderStage();
  assert.match($('#stage').textContent, /No sponsor booked for this date\. Your "call to action" block shows instead/);
  assert.match($('#stage').textContent, /sample sponsors/); assert.match($('details summary').textContent, /5 days booked, next [^,]+, [^,]+, [^,]+$/);
  st().cta.title = 'Join'; ctx.renderStage(); assert.match($('#stage').textContent, /Your "Join" block/);
  st().cta.on = false; ctx.renderStage(); assert.doesNotMatch($('#stage').textContent, /block shows instead/);
  const boxes = () => ['disclose', 'showLinks', 'showSocial', 'skip'].map(k => $('[data-bind="sponsorCfg.' + k + '"]').checked);
  assert.deepEqual(boxes(), [true, true, true, false]);
  st().sponsorCfg = Object.assign(st().sponsorCfg, { disclose: false, showLinks: false, showSocial: false, skip: true }); st().cta.onlyWithoutSponsor = false; ctx.renderStage();
  assert.deepEqual(boxes(), [false, false, false, true]);
});

test('which roster entry is open follows the last one opened', () => {
  draw([sp('x'), sp('y')]);
  const d = $$('details.sp-card'); d[1].open = true; fire(d[1], 'toggle'); fire(w.document.body, 'toggle'); w.document.dispatchEvent(new w.Event('toggle'));
  ctx.renderStage();
  assert.deepEqual($$('details.sp-card').map(e => e.open), [false, true]);
  const z = $$('details.sp-card')[0]; z.open = false; fire(z, 'toggle'); ctx.renderStage();
  assert.deepEqual($$('details.sp-card').map(e => e.open), [false, true]);
});

test('look and place buttons change the sponsor settings', () => {
  draw([sp('a')]);
  app.click('[data-act=spLook][data-v=banner]'); assert.equal(st().sponsorCfg.look, 'banner');
  app.click('[data-act=spPlace][data-v=top]'); assert.equal(st().sponsorCfg.placement, 'top');
  assert.equal($('[data-act=spPlace][data-v=top]').getAttribute('aria-pressed'), 'true');
});

test('preview frame: shows the sponsor, blocks its links and sizes itself', async () => {
  st().meta.date = day(0); st().theme.mode = 'light'; st().style.showImages = true;
  draw([sp('Acme', { dates: [day(0)], logo: { src: NL.DF_LOGO }, productImage: { src: 'https://img.test/p.png' }, ctaUrl: 'https://acme.test' })]);
  const f = $('#spPreview');
  assert.match(f.srcdoc, /Acme/); assert.match(f.srcdoc, /src="http:\/\/localhost\/icons\/df-logo\.jpg"/);
  assert.match(f.srcdoc, /src="https:\/\/img\.test\/p\.png"/);
  const doc = f.contentDocument; doc.body.innerHTML = '<a href="https://acme.test">go</a><p>text</p>';
  f.onload();
  const click = el => { const e = new f.contentWindow.MouseEvent('click', { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
  assert.equal(click(doc.querySelector('a')), true); assert.equal(click(doc.querySelector('p')), false);
  assert.equal(f.style.height, '20px');
  Object.defineProperty(f, 'contentDocument', { value: null }); assert.doesNotThrow(() => f.onload());
  /* dark mode, default sizes, hidden images, and no base address */
  st().theme.mode = 'dark'; st().style = { showImages: false };
  const URL0 = w.URL; w.URL = function () { throw new Error('no base'); };
  try { NL.ui.afterSponsors(); } finally { w.URL = URL0; }
  assert.match($('#spPreview').srcdoc, new RegExp('background:' + NL.palette(st(), 'dark').surface)); assert.doesNotMatch($('#spPreview').srcdoc, /<img/);
  st().style = {}; NL.ui.afterSponsors(); assert.match($('#spPreview').srcdoc, /df-logo/);
  st().sponsors = []; const before = $('#spPreview').srcdoc; NL.ui.afterSponsors(); assert.equal($('#spPreview').srcdoc, before);
});

test('no errors were raised', () => assert.deepEqual(app.errors, []));
