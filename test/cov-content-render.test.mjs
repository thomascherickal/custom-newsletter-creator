/* Behaviour of the renderer, planner and quality checks, called directly on the loaded app. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { openApp, read, root } from './app.mjs';

const app = await openApp();
const { w, NL } = app;
test.after(() => app.close());

const plainJSON = v => JSON.parse(JSON.stringify(v));
const parse = html => new w.DOMParser().parseFromString(html, 'text/html');
const render = (s, o) => NL.render(s, o);
const img = (name, extra) => Object.assign({ src: 'https://img.test/' + name + '.png', alt: name + ' alt', credit: '' }, extra);
const srcs = html => [...parse(html).querySelectorAll('img')].map(i => i.getAttribute('src'));
const hrefs = html => [...parse(html).querySelectorAll('a')].map(a => a.getAttribute('href'));
const text = html => parse(html).body.textContent;

/* A small issue with fixed content, so each test can change one thing. */
function issue(over = {}) {
  const s = NL.sampleState();
  const sub = (title, extra) => Object.assign({ title, include: true, body: 'Body of ' + title, link: '', linkLabel: '', image: null }, extra);
  s.meta = Object.assign(s.meta, { name: 'Paper', tagline: 'Tag line', author: 'Ann', issue: 3, date: '2026-03-05', intro: 'Intro text', subject: 'Subject', preheader: 'Pre text' });
  s.topics = [
    { title: 'Alpha', include: true, intro: 'Alpha intro', image: img('alpha'), subs: [sub('A one', { link: 'https://a.test/1' }), sub('A two', { image: img('a2', { credit: 'Photo: Z' }) }), sub('A hidden', { include: false })] },
    { title: 'Beta', include: true, intro: '', image: null, subs: [sub('B one')] },
    { title: 'Gamma', include: true, intro: 'Gamma intro', image: null, subs: [sub('C one', { image: img('c1', { alt: '' }) })] },
    { title: 'Hidden', include: false, intro: '', image: null, subs: [sub('H one')] }
  ];
  s.sponsors = []; s.social = []; s.logo = null; s.hero = null;
  Object.assign(s, over);
  return s;
}
const sponsor = extra => Object.assign({ id: 'sp1', name: 'Acme', tagline: 'We make things', logo: img('splogo', { alt: '' }), productName: 'Widget', productImage: img('widget', { alt: '' }),
  content: 'Good [docs](https://acme.test/docs).', ctaLabel: 'Buy', ctaUrl: 'https://acme.test/buy', links: [{ label: 'Pricing', url: 'https://acme.test/price' }, { label: '', url: 'https://acme.test/bare' }, { label: 'bad', url: 'javascript:alert(1)' }],
  social: [{ label: 'X', url: 'https://x.test/acme' }, { label: '', url: 'https://y.test/acme' }, { label: 'mail', url: 'mailto:a@b.co' }], dates: ['2026-03-05'] }, extra);

test('each script sets up its own namespace when it is the first to load', () => {
  for (const f of ['render', 'lists', 'sponsors', 'planner', 'quality']) {
    const box = vm.createContext({}); box.window = box;
    new vm.Script(read('js/' + f + '.js'), { filename: fileURLToPath(new URL('js/' + f + '.js', root)) }).runInContext(box);
    assert.equal(typeof box.NL, 'object', f);
    if (f === 'lists' || f === 'sponsors' || f === 'planner') assert.equal(box.NL.ext.length, 1, f);
  }
});

test('escaping, unescaping, colours and links are sanitised', () => {
  assert.equal(NL.esc(null), ''); assert.equal(NL.unesc(undefined), '');
  assert.equal(NL.unesc(NL.esc('<a href="x">\'&')), '<a href="x">\'&');
  assert.equal(NL.safeColor(' #Abc '), '#Abc'); assert.equal(NL.safeColor('red'), ''); assert.equal(NL.safeColor(null), '');
  assert.equal(NL.safeUrl('{{ unsubscribe_url }}'), '{{ unsubscribe_url }}');
  assert.equal(NL.safeUrl('mailto:a@b.co'), 'mailto:a@b.co');
  for (const bad of [null, '', 'https://a b.com', 'data:text/html,x', 'javascript:alert(1)']) assert.equal(NL.safeUrl(bad), '', String(bad));
});

test('UTM tags: added to web links only, defaults fill blanks, existing tags win', () => {
  const on = (utm, meta = { name: 'My Paper', issue: 4 }) => ({ delivery: { utm: Object.assign({ on: true }, utm) }, meta });
  const q = u => new URL(u).searchParams;
  const d = q(NL.trackUrl('https://a.test/x', on({})));
  assert.deepEqual([d.get('utm_source'), d.get('utm_medium'), d.get('utm_campaign')], ['newsletter', 'email', 'my-paper-issue-4']);
  const e = q(NL.trackUrl('https://a.test/x', on({ source: '  ', medium: '  ', campaign: '  ' }, undefined)));
  assert.equal(e.get('utm_source'), 'newsletter'); assert.equal(e.get('utm_medium'), 'email');
  assert.equal(q(NL.trackUrl('https://a.test/x', { delivery: { utm: { on: true } } })).get('utm_campaign'), 'newsletter-issue-1');
  assert.equal(q(NL.trackUrl('https://a.test/x', on({ source: 'kit', medium: 'mail', campaign: 'spring' }))).get('utm_campaign'), 'spring');
  assert.equal(NL.trackUrl('https://a.test/?UTM_source=x', on({})), 'https://a.test/?UTM_source=x');
  assert.equal(NL.trackUrl('mailto:a@b.co', on({})), 'mailto:a@b.co');
  assert.equal(NL.trackUrl('', on({})), '');
  assert.equal(NL.trackUrl('https://[bad', on({})), 'https://[bad');
  assert.equal(NL.trackUrl('https://a.test', null), 'https://a.test');
  assert.equal(NL.trackUrl('https://a.test', { delivery: {} }), 'https://a.test');
});

test('palette: overrides apply to the active variant only, unknown ids fall back', () => {
  const s = issue(); s.theme.palette = 'nope'; s.theme.mode = 'dark';
  s.style = { accentOverride: '#111111', bgOverride: '#222222', surfaceOverride: '#333333', textOverride: '#444444' };
  const d = NL.palette(s, 'dark'), l = NL.palette(s, 'light');
  assert.deepEqual([d.accent, d.bg, d.surface, d.text], ['#111111', '#222222', '#333333', '#444444']);
  assert.equal(l.accent, '#111111'); assert.equal(l.bg, NL.palettes[0].light.bg);
  s.theme.mode = 'auto'; assert.equal(NL.palette(s, 'light').bg, '#222222');
  s.style = undefined; assert.equal(NL.palette(s, 'light').bg, NL.palettes[0].light.bg);
  assert.equal(NL.font('nope'), NL.fonts[0].stack);
});

test('markdown: emphasis, links, lists and tracked link addresses', () => {
  const c = { text: '#000', accent: '#f00' };
  const html = NL.md('**b** *i* [a*b](https://a.test/x*y*)\nline two\n- one\n* two\n\npara', c, 16, 'serif');
  assert.match(html, /<strong>b<\/strong> <em>i<\/em>/);
  assert.match(html, /href="https:\/\/a\.test\/x\*y\*"/);
  assert.match(html, /<br>line two<\/p><ul/);
  assert.equal(parse(html).querySelectorAll('li').length, 2);
  assert.match(html, /line-height:1\.6/);
  assert.equal(NL.md(null, c, 16, 'serif', 2), '<p class="x-tx" style="margin:0 0 12px;font-family:serif;font-size:16px;line-height:2;color:#000;"></p>');
  assert.match(NL.md('[t](https://a.test/?a=1&b=2)', c, 16, 's', 1.5, u => u + '&z=1'), /href="https:\/\/a\.test\/\?a=1&amp;b=2&amp;z=1"/);
});

test('every layout shows the included content and hides excluded content', () => {
  for (const layout of ['classic', 'magazine', 'cards', 'digest', 'spotlight', 'letter']) {
    const s = issue({ layout });
    const t = text(render(s));
    for (const x of ['Alpha', 'Beta', 'Gamma', 'A one', 'A two', 'B one', 'C one']) assert.ok(t.includes(x), layout + ' ' + x);
    assert.ok(!t.includes('A hidden') && !t.includes('H one'), layout);
    assert.equal(t.includes('In this issue'), layout !== 'letter', layout);
    assert.equal(hrefs(render(s)).filter(h => h === 'https://a.test/1').length, 1, layout);
  }
});

test('topic images, intros and section images per layout', () => {
  assert.ok(srcs(render(issue())).includes('https://img.test/alpha.png'));
  assert.match(text(render(issue())), /Photo: Z/);
  const dig = srcs(render(issue({ layout: 'digest' })));
  assert.deepEqual(dig.filter(u => /img\.test/.test(u)), ['https://img.test/a2.png', 'https://img.test/c1.png']);
  /* spotlight: the topic image stands in for the first section only, and pictures alternate sides */
  const s = issue({ layout: 'spotlight' });
  s.topics[0].subs[0].image = null;
  const html = render(s);
  assert.deepEqual(srcs(html), ['https://img.test/alpha.png', 'https://img.test/a2.png', 'https://img.test/c1.png']);
  const rows = [...parse(html).querySelectorAll('td.nl-col')].map(td => (td.querySelector('img') ? 'pic' : 'txt'));
  assert.deepEqual(rows, ['pic', 'txt', 'txt', 'pic', 'pic', 'txt']);
  s.style.showImages = false;
  assert.deepEqual(srcs(render(s)), []);
  for (const layout of ['digest', 'classic', 'magazine', 'letter']) assert.deepEqual(srcs(render(Object.assign(s, { layout }))), [], layout);
});

test('magazine pairs the remaining topics, leaving an empty cell for an odd one', () => {
  const s = issue({ layout: 'magazine' });
  let cells = [...parse(render(s)).querySelectorAll('td.nl-col')];
  assert.equal(cells.length, 2); assert.match(cells[1].textContent, /Gamma/);
  s.topics.splice(2, 1);
  cells = [...parse(render(s)).querySelectorAll('td.nl-col')];
  assert.equal(cells.length, 2); assert.equal(cells[1].textContent, '');
});

test('buttons: filled, outline and text styles; unsafe links draw nothing', () => {
  const s = issue();
  s.topics[0].subs[0].linkLabel = 'Go now';
  for (const [buttonStyle, re] of [['filled', /class="x-acb" style="mso-padding-alt/], ['outline', /class="x-bd" style="mso-padding-alt[^"]*border:2px solid/], ['text', /Go now &rarr;<\/a>/]]) {
    s.style.buttonStyle = buttonStyle; assert.match(render(s), re, buttonStyle);
  }
  s.topics[0].subs[0].link = 'javascript:alert(1)';
  assert.ok(!render(s).includes('Go now'));
});

test('heading styles and dividers', () => {
  const s = issue();
  const out = (headingStyle, divider) => { s.style.headingStyle = headingStyle; s.style.divider = divider; return render(s); };
  assert.match(out('pill', 'dots'), /border-radius:999px;background[^>]*>Alpha/);
  assert.match(out('pill', 'dots'), /&bull;&bull;&bull;/);
  assert.match(out('numbered', 'accent'), />2\.<\/td>/);
  assert.match(out('numbered', 'accent'), /height:4px;width:80px/);
  assert.doesNotMatch(out('plain', 'none'), /height:4px;width:80px|height:3px;width:48px/);
  assert.match(out('underline', 'line'), /border-bottom:2px solid/);
  assert.match(out('rule', 'line'), /height:3px;width:48px/);
  assert.match(out(undefined, undefined), /height:3px;width:48px/);
});

test('masthead: band, boxed, plain, alignment and logo placement', () => {
  const s = issue({ logo: img('logo', { alt: '' }) });
  const out = o => { Object.assign(s.style, o); return render(s); };
  let h = out({ mastheadStyle: 'band', headerAlign: 'left', logoPlace: 'above' });
  assert.match(h, /class="x-acb" style="background:[^"]*text-align:left/);
  assert.match(h, /alt="Paper"/); assert.match(h, /margin:0 0 14px;"><img/);
  h = out({ mastheadStyle: 'boxed', headerAlign: 'center', logoPlace: 'beside', radius: 0 });
  assert.match(h, /align="center" style="margin:0 auto;"><tr><td valign="middle"/);
  h = out({ headerAlign: 'left' });
  assert.doesNotMatch(h, /align="center" style="margin:0 auto;"/);
  h = out({ mastheadStyle: 'plain', logoPlace: 'only', logoSize: 0 });
  assert.match(h, /width="96"/); assert.match(h, /margin:0 0 4px;"><img/);
  assert.ok(!text(h).includes('Paper' + 'Tag'), 'name is replaced by the logo');
  s.logo = null; assert.ok(text(render(s)).includes('Paper'), 'no logo: name stays');
  s.style.logoPlace = undefined; s.logo = img('logo', { alt: 'Our mark' });
  assert.match(render(s), /alt="Our mark"/);
});

test('meta line lists only what is set, and can be switched off', () => {
  const s = issue();
  assert.match(text(render(s)), /Issue 3 · .*2026 · Ann · 1 min read/);
  s.style.showReadTime = false; Object.assign(s.meta, { issue: '', date: '', author: '', tagline: '' });
  assert.doesNotMatch(text(render(s)), /min read|Issue \d/);
  s.style.showReadTime = true; s.style.showMeta = false;
  assert.doesNotMatch(text(render(s)), /min read/);
});

test('greeting: preview name, default, and Kit liquid tags on send', () => {
  const s = issue(); s.meta.greetingOn = true; s.meta.greeting = '';
  s.delivery.method = 'kit'; s.kit.liquid = true; s.meta.address = '';
  const sent = render(s);
  assert.match(sent, /Hi<\/span> \{\{ subscriber\.first_name/); assert.match(sent, /\{\{ address \}\}/);
  assert.ok(hrefs(sent).includes('{{ unsubscribe_url }}'));
  assert.match(render(s, { preview: true, previewName: 'Asha' }), /Hi<\/span> Asha,/);
  assert.match(render(s, { preview: true }), /Hi<\/span> there,/);
  assert.doesNotMatch(render(s, { editable: true }), /subscriber\.first_name/);
  s.meta.greetingOn = false; assert.doesNotMatch(render(s), /<\/span> /);
});

test('editable preview marks fields and keeps raw text', () => {
  const s = issue({ cta: { on: true, title: 'Join', body: '**raw**', label: '', url: 'https://c.test', position: 'top' } });
  const h = render(s, { editable: true, assetBase: 'https://app.test/' });
  assert.match(h, /data-edit="topics\.0\.subs\.0\.body" contenteditable="true"[^>]*>Body of A one<\/div>/);
  assert.match(h, /\*\*raw\*\*/); assert.match(h, /\[data-edit\]:hover/);
  s.logo = { src: NL.DF_LOGO };
  assert.ok(srcs(render(s, { assetBase: 'https://app.test/' })).includes('https://app.test/icons/df-logo.jpg'));
  assert.ok(srcs(render(s)).includes(NL.DF_LOGO));
});

test('call to action: position, fallbacks, unsafe link and sponsor-only rule', () => {
  const s = issue({ cta: { on: true, title: 'Join us', body: '', label: '', url: 'https://c.test', position: 'top' } });
  let h = render(s);
  assert.ok(h.indexOf('Join us') < h.indexOf('A one')); assert.match(h, />Learn more<\/a>/);
  s.cta = { on: true, title: '', body: 'Only body', label: 'Sign', url: 'nope', position: 'bottom' };
  h = render(s);
  assert.ok(h.indexOf('Only body') > h.indexOf('C one')); assert.doesNotMatch(h, />Sign<\/a>/);
  s.cta = { on: true, title: '', body: '' }; assert.doesNotMatch(render(s), /border:2px solid #/);
  s.cta = { on: false, title: 'Off' }; assert.ok(!render(s).includes('>Off<'));
  s.cta = null; assert.ok(render(s).includes('A one'));
  s.cta = { on: true, onlyWithoutSponsor: true, title: 'Join us', position: 'bottom' };
  s.sponsors = [sponsor()];
  assert.ok(!text(render(s)).includes('Join us'));
  s.cta.onlyWithoutSponsor = false; assert.ok(text(render(s)).includes('Join us'));
});

test('sponsor placement: top, after the first topic, bottom', () => {
  for (const layout of ['classic', 'magazine', 'cards', 'digest', 'spotlight', 'letter']) {
    const s = issue({ layout, sponsors: [sponsor({ content: '' })] });
    const at = p => { s.sponsorCfg = { placement: p }; const h = render(s); return [h.indexOf('Acme'), h.indexOf('A one', h.indexOf('Intro text')), h.lastIndexOf('C one'), h]; };
    let [sp, first] = at('top'); assert.ok(sp < first, layout);
    let [mid, , last, h] = at('middle'); assert.ok(mid > h.indexOf('A two') && mid < last, layout);
    assert.ok(!h.includes('nl-mid'), layout);
    let [bot, , end] = at('bottom'); assert.ok(bot > end, layout);
  }
  const one = issue({ sponsors: [sponsor()], sponsorCfg: undefined }); one.topics.length = 1;
  const h = render(one); assert.ok(h.indexOf('Acme') > h.indexOf('A two'), 'one topic: sponsor follows it');
});

test('sponsor looks and switches', () => {
  const s = issue({ sponsors: [sponsor()] });
  const block = (cfg, extra) => { s.sponsorCfg = cfg; if (extra) Object.assign(s, extra); return render(s); };
  let h = block({});
  assert.match(text(h), /Today's sponsor.*Sponsored/s); assert.match(h, /alt="Acme logo"/); assert.match(h, /alt="Widget"/);
  assert.ok(hrefs(h).includes('https://acme.test/price')); assert.ok(hrefs(h).includes('https://y.test/acme'));
  assert.ok(!h.includes('javascript:') && !h.includes('mailto:a@b.co'));
  assert.match(text(h), /Follow Acme: X · https:\/\/y\.test\/acme/);
  h = block({ look: 'minimal', label: 'Partner', disclose: false, showLinks: false, showSocial: false });
  assert.match(text(h), /Partner/); assert.doesNotMatch(text(h), /Sponsored|Follow Acme|Pricing/);
  assert.match(h, /Buy &rarr;/);
  h = block({ look: 'banner' }); assert.match(h, /border:2px solid/); assert.match(h, /width="230"/);
  h = block({ look: 'card' }, { layout: 'cards' }); assert.match(h, /<table role="presentation" width="100%" class="x-sf x-bd"/);
  s.layout = 'classic';
  s.sponsors = [sponsor({ tagline: '', logo: null, productName: '', productImage: img('widget', { alt: '' }), content: '', ctaLabel: '', links: undefined, social: undefined })];
  h = block({ look: 'card' });
  assert.match(h, /alt="Acme"/); assert.match(h, />Learn more<\/a>/);
  assert.match(block({ look: 'minimal' }), /Learn more &rarr;/);
  s.sponsors = [sponsor({ productImage: null, ctaUrl: 'mailto:a@b.co', logo: img('splogo', { alt: 'Acme mark' }) })];
  h = block({ look: 'banner' }); assert.doesNotMatch(h, />Buy</); assert.match(h, /alt="Acme mark"/); assert.doesNotMatch(h, /width="40%"/);
  s.sponsors = [sponsor()]; s.style.showImages = false;
  assert.deepEqual(srcs(block({ look: 'banner' })), []);
});

test('footer: social links, pills, forward line, addresses and web version', () => {
  const s = issue({ social: [null, { label: 'Site', url: 'https://s.test' }, { label: '', url: 'https://t.test' }, { label: 'no', url: 'ftp://x' }, { label: 'none' }] });
  s.style.socialStyle = 'pills'; s.style.footerAlign = 'left'; s.style.forwardLine = true;
  Object.assign(s.meta, { address: '1 Road', webUrl: 'https://web.test/i', subscribeUrl: 'https://sub.test', unsubscribeUrl: 'https://un.test', footer: 'Foot' });
  s.delivery.method = 'export';
  let h = render(s);
  assert.match(h, /border-radius:999px[^>]*>Site<\/a>/); assert.match(h, />https:\/\/t\.test<\/a>/);
  assert.match(h, /Subscribe here/); assert.match(h, /View in browser/); assert.ok(hrefs(h).includes('https://un.test'));
  assert.ok(!h.includes('ftp://'));
  s.style.socialStyle = 'text'; s.style.footerAlign = 'center';
  Object.assign(s.meta, { address: '', webUrl: '', subscribeUrl: '', unsubscribeUrl: '', footer: '' });
  h = render(s);
  assert.match(h, /&nbsp;&middot;&nbsp; /); assert.match(text(h), /Forward it to a friend\./); assert.doesNotMatch(h, /Subscribe here|View in browser|1 Road/);
  assert.ok(hrefs(h).includes('#'));
  s.social = undefined; s.style.forwardLine = false; assert.doesNotMatch(text(render(s)), /Forward it/);
});

test('letter signs off with the author unless a sign-off is shown', () => {
  const s = issue({ layout: 'letter' }); s.style.width = 900;
  s.style.showSignoff = false; let h = render(s);
  assert.match(text(h), /- Ann/); assert.match(h, /width="580"/);
  s.style.width = 0; assert.match(render(s), /width="580"/);
  Object.assign(s.style, { showSignoff: true }); Object.assign(s.meta, { signoff: 'Bye', signature: '' });
  h = render(s); assert.doesNotMatch(text(h), /- Ann/); assert.match(text(h), /Bye/);
  Object.assign(s.meta, { signoff: '', signature: 'Sig' }); assert.match(text(render(s)), /Sig/);
  Object.assign(s.meta, { signoff: '', signature: '', author: '' }); assert.doesNotMatch(text(render(s)), /- Ann|Sig/);
});

test('document: colour scheme, hero, preheader, title and style defaults', () => {
  const s = issue({ hero: img('hero') }); s.theme.mode = 'auto'; s.style = {}; s.meta.subject = '';
  let h = render(s);
  assert.match(h, /prefers-color-scheme: dark/); assert.match(h, /content="light dark"/);
  assert.match(h, /<title>Paper<\/title>/); assert.match(h, /width="640"/); assert.ok(srcs(h).includes('https://img.test/hero.png'));
  s.theme.mode = 'dark'; s.meta.preheader = '  '; s.meta.intro = '';
  h = render(s);
  assert.doesNotMatch(h, /prefers-color-scheme|&#847;/); assert.match(h, /content="dark"/);
  s.theme.mode = 'light'; s.meta.preheader = undefined; s.meta.name = 'N'; assert.match(render(s), /content="light"/);
  s.layout = 'letter'; s.style = {}; assert.match(render(s), /width="580"/);
});

test('word count and date formatting', () => {
  const s = { meta: {}, topics: [{ title: 'One', subs: [{ title: 'two', body: 'three' }] }] };
  assert.equal(NL.wordCount(s), 3);
  s.cta = { on: true }; assert.equal(NL.wordCount(s), 3);
  s.cta = { on: true, title: 'four', body: 'five' }; s.meta.intro = 'six'; s.topics[0].intro = 'seven';
  assert.equal(NL.wordCount(s), 7);
  assert.equal(NL.wordCount({ meta: {}, topics: [] }), 0);
  assert.equal(NL.fmtDate('soon'), 'soon');
  assert.match(NL.fmtDate('2026-03-05'), /2026/);
  const real = w.Date.prototype.toLocaleDateString;
  w.Date.prototype.toLocaleDateString = () => { throw new Error('no locale'); };
  try { assert.equal(NL.fmtDate('2026-03-05'), '2026-03-05'); } finally { w.Date.prototype.toLocaleDateString = real; }
});

test('Markdown and plain-text versions carry content, links, sponsor, CTA and footer', () => {
  const s = issue({ sponsors: [sponsor()], hero: img('hero'), social: [{ label: '', url: 'https://s.test' }, { label: 'Me', url: 'https://me.test' }, null] });
  s.meta.greetingOn = true; s.meta.greeting = ''; Object.assign(s.meta, { address: '1 Road', webUrl: 'https://web.test', unsubscribeUrl: 'https://un.test', footer: 'Foot' });
  s.cta = { on: true, onlyWithoutSponsor: false, title: 'Join', body: '**now**', label: '', url: 'https://c.test' };
  s.topics[0].subs[1].body = '';
  s.topics[0].subs[0].body = 'See [x](https://x.test) *here* [y](ftp://z)';
  const md = NL.toMarkdown(s), tx = NL.toText(s);
  assert.match(md, /^# Paper\n\n_Tag line_/); assert.match(md, /!\[hero alt\]/);
  assert.match(md, /\[Read more\]\(https:\/\/a\.test\/1\)/); assert.match(md, /## Today's sponsor: Acme \(sponsored\)/);
  assert.match(md, /\*\*Widget\*\*/); assert.match(md, /- \[https:\/\/y\.test\/acme\]/); assert.match(md, /## Join\n\n\*\*now\*\*\n\n\[Learn more\]\(https:\/\/c\.test\)/);
  assert.match(md, /\[https:\/\/s\.test\]\(https:\/\/s\.test\) - \[Me\]/); assert.match(md, /\[View in browser\]/); assert.match(md, /\[Unsubscribe\]/);
  assert.match(tx, /^PAPER\n\nTag line/); assert.match(tx, /Hi there,/); assert.match(tx, /See x \(https:\/\/x\.test\) here/);
  assert.match(tx, /== Join ==\n\nnow\n\nLearn more: https:\/\/c\.test/); assert.match(tx, /Link: https:\/\/s\.test/); assert.match(tx, /Unsubscribe: https:\/\/un\.test/);
  assert.match(tx, /Buy: https:\/\/acme\.test\/buy/); assert.match(tx, /Link: https:\/\/acme\.test\/bare/);
});

test('Markdown and plain text leave out what is empty, and use given labels', () => {
  const s = issue({ hero: { src: 'data:image/png;base64,AA' }, social: undefined, sponsorCfg: undefined });
  Object.assign(s.meta, { tagline: '', issue: '', date: '', intro: '', greetingOn: false, address: '', webUrl: '', unsubscribeUrl: '', footer: '' });
  s.topics = [{ title: 'T', intro: 'ti', subs: [{ title: 'S', body: '', link: 'https://l.test', linkLabel: 'Open' }] }];
  s.cta = { on: true, onlyWithoutSponsor: true, title: 'Join', body: '', label: 'Go', url: 'https://c.test' };
  let md = NL.toMarkdown(s), tx = NL.toText(s);
  assert.doesNotMatch(md, /!\[|Issue|Unsubscribe|sponsor/); assert.match(md, /_ti_/); assert.match(md, /\[Open\]/); assert.match(md, /\[Go\]/);
  assert.match(tx, /Open: https:\/\/l\.test/); assert.match(tx, /Go: https:\/\/c\.test/);
  s.cta.url = ''; assert.doesNotMatch(NL.toMarkdown(s), /\[Go\]/); assert.doesNotMatch(NL.toText(s), /Go:/);
  s.meta.date = '2026-03-05';
  s.sponsors = [sponsor({ tagline: '', productName: '', content: '', ctaUrl: '', ctaLabel: '', links: undefined, social: undefined })];
  assert.doesNotMatch(NL.toMarkdown(s), /Join/); assert.doesNotMatch(NL.toText(s), /Join/);
  assert.deepEqual(plainJSON(NL.sponsorText(s, false)), ["== Today's sponsor: Acme (sponsored) =="]);
  s.sponsors[0].ctaUrl = 'https://k.test';
  assert.equal(NL.sponsorText(s, true)[1], '[Learn more](https://k.test)');
  assert.equal(NL.sponsorText(s, false)[1], 'Learn more: https://k.test');
  s.sponsors[0].productName = 'P'; s.sponsors[0].ctaLabel = 'Buy'; s.sponsorCfg = { label: 'Partner' };
  assert.deepEqual(plainJSON(NL.sponsorText(s, false)), ['== Partner: Acme (sponsored) ==', 'P', 'Buy: https://k.test']);
  s.cta.on = false; assert.doesNotMatch(NL.toText(s), /Join/);
  s.cta = undefined; s.sponsors = undefined; s.hero = null;
  assert.doesNotMatch(NL.toMarkdown(s), /Join|sponsored/); assert.doesNotMatch(NL.toText(s), /Join|sponsored/);
  assert.equal(NL.sponsorFor(s), null);
  assert.equal(NL.mdLinks(null, s), ''); assert.equal(NL.mdLinks('[a](https://a b)', s), '[a](https://a b)');
  assert.equal(NL.mdLinks('[a](https://nodot)', s), '[a](https://nodot)');
  s.meta.greetingOn = true; s.meta.greeting = 'Yo'; assert.match(NL.toText(s), /Yo there,/);
});

test('planner: dates follow the frequency and clamp month ends', () => {
  const s = issue(); const d = (frequency, n = 3) => { s.delivery.frequency = frequency; return plainJSON(NL.planner.dates(s, n)).map(x => x.date); };
  s.meta.date = '2026-01-31';
  assert.deepEqual(d('daily'), ['2026-01-31', '2026-02-01', '2026-02-02']);
  assert.deepEqual(d('weekly'), ['2026-01-31', '2026-02-07', '2026-02-14']);
  assert.deepEqual(d('fortnightly'), ['2026-01-31', '2026-02-14', '2026-02-28']);
  assert.deepEqual(d('monthly'), ['2026-01-31', '2026-02-28', '2026-03-31']);
  assert.deepEqual(d('one-off'), ['2026-01-31']);
  assert.equal(d('unknown')[1], '2026-02-07');
  s.meta.date = 'junk'; assert.deepEqual(d('weekly'), []);
  s.meta.date = ''; s.meta.issue = ''; s.delivery.frequency = 'weekly';
  const first = NL.planner.dates(s, 1)[0]; assert.equal(first.date, NL.localDate()); assert.equal(first.issue, 1);
});

test('planner: calendar file has timed or all-day events, sponsor notes and folded lines', () => {
  const s = issue({ sponsors: [sponsor({ name: 'Ac;me, \\ ' + 'é'.repeat(60), dates: ['2026-03-05'] })] });
  s.delivery.frequency = 'weekly'; s.delivery.sendAt = '';
  const cal = NL.planner.ics(s, NL.planner.dates(s, 2));
  assert.match(cal, /DTSTART;VALUE=DATE:20260305\r\nDTEND;VALUE=DATE:20260306/);
  assert.match(cal, /DESCRIPTION:Sponsor: Ac\\;me\\, \\\\ /);
  assert.ok(cal.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); assert.match(cal, /\r\n é/);
  s.delivery.sendAt = '2026-03-05T09:30';
  assert.match(NL.planner.ics(s, NL.planner.dates(s, 1)), /DTSTART:20260305T093000\r\nDURATION:PT30M/);
  delete s.delivery.sendAt;
  assert.match(NL.planner.ics(s, NL.planner.dates(s, 1)), /VALUE=DATE/);
});

test('planner card: sponsor badges and link-tracking fields', () => {
  const s = issue({ sponsors: [sponsor()] });
  const doc = parse(NL.ui.plannerCard(s));
  assert.equal(doc.querySelectorAll('li').length, 6); assert.equal(doc.querySelector('li .badge').textContent, 'Acme');
  s.delivery.utm = { on: true, source: 'a', medium: 'b', campaign: 'c' };
  let f = parse(NL.ui.utmFields(s));
  assert.equal(f.querySelector('[type=checkbox]').checked, true);
  assert.deepEqual([...f.querySelectorAll('[type=text]')].map(i => i.value), ['a', 'b', 'c']);
  delete s.delivery.utm; s.meta.issue = '';
  f = parse(NL.ui.utmFields(s));
  assert.equal(f.querySelector('[data-bind="delivery.utm.campaign"]').placeholder, 'paper-issue-1');
  assert.equal(parse(NL.ui.utmFields({ meta: s.meta })).querySelector('[type=checkbox]').checked, false);
});

const words = n => Array.from({ length: n }, () => 'cat').join(' ') + '.';
test('score: a good issue passes every check, a poor one says what to fix', () => {
  const s = issue(); s.theme.mode = 'light'; s.style = {};
  Object.assign(s.meta, { subject: 'A calm subject of good length', preheader: 'Something different and long enough to count', intro: words(40) });
  s.topics = [{ title: 'T', subs: [{ title: 'S', body: words(80), link: 'https://a.test' }] }];
  let r = NL.quality.review(s);
  assert.equal(r.score, 100); assert.ok(r.items.every(x => x.ok));
  assert.ok(r.ease >= 45); assert.match(NL.ui.scoreCard(s), /1 section has a link/);
  s.topics[0].subs.push({ title: 'S2', body: 'see [a](https://a.test)' });
  assert.match(NL.quality.review(s).items.map(x => x.text).join(), /2 sections have a link/);
  Object.assign(s.meta, { subject: '', preheader: '', intro: '' });
  s.topics = [{ title: 'T', subs: [] }]; r = NL.quality.review(s);
  const fix = r.items.filter(x => !x.ok).map(x => x.text).join('\n');
  assert.match(fix, /Write a subject line/); assert.match(fix, /Only 0 words/); assert.match(fix, /at least one link/);
  assert.equal(r.ease, null); assert.match(r.items.map(x => x.text).join(), /Too little text/);
  s.meta = { subject: 'SHOUT!!', preheader: undefined };
  const hard = Array.from({ length: 1300 }, () => 'institutionalisation').join(' ');
  s.topics = [{ title: 'T', subs: [{ title: 'Wall', body: hard }] }];
  r = NL.quality.review(s);
  const t = r.items.filter(x => !x.ok).map(x => x.text).join('\n');
  assert.match(t, /Subject is 7 characters/); assert.match(t, /all capitals/); assert.match(t, /Reading ease is 0 of 100/);
  assert.match(t, /long paragraph in "Wall"/); assert.match(t, /is long/);
  assert.match(NL.ui.scoreCard(s), /class="warn"/);
});

test('score: list paragraphs are not "long", and faint colours are flagged in either mode', () => {
  const s = issue(); s.topics = [{ title: 'T', subs: [{ title: 'S', body: '- ' + words(120) + '\n\n* ' + words(120) }, { title: 'E' }] }];
  const by = re => NL.quality.review(s).items.find(x => re.test(x.text)).ok;
  assert.equal(by(/Paragraphs|long paragraph/), true);
  s.theme.mode = 'auto'; assert.equal(by(/colour/), true);
  s.theme.mode = 'light'; s.style.textOverride = '#fefefe'; s.style.surfaceOverride = '#ffffff';
  assert.equal(by(/colour/), false);
  assert.equal(Math.round(NL.contrast('#000000', '#ffffff')), 21); assert.equal(Math.round(NL.contrast('#ffffff', '#000000')), 21);
  assert.equal(NL.quality.readingEase(''), null);
  assert.equal(NL.quality.readingEase('a a. '.repeat(20)), 100);
  assert.equal(typeof NL.quality.readingEase(Array.from({ length: 40 }, () => '123').join(' ')), 'number');
  assert.equal(typeof NL.quality.readingEase('yyyy '.repeat(40)), 'number');
});

test('subject ideas come from the issue and are unique', () => {
  const s = issue(); s.meta.name = 'Paper'; s.meta.tagline = 'Tag';
  const all = plainJSON(NL.quality.subjects(s));
  assert.equal(all.length, 5);
  assert.deepEqual(all[0], { subject: 'A one', preheader: 'Plus A two, B one, C one' });
  assert.equal(all[1].subject, 'A one, and 3 more'); assert.equal(all[3].subject, 'Alpha and Beta in one read');
  s.topics = [{ title: 'Solo', subs: [{ title: 'AI news' }] }]; s.meta.tagline = '';
  const one = plainJSON(NL.quality.subjects(s));
  assert.deepEqual(one.map(x => x.subject), ['AI news', 'Solo: AI news', 'Paper #3: AI news']);
  assert.deepEqual(one[0], { subject: 'AI news', preheader: '' });
  s.topics = [{ title: 'Solo', subs: [{ title: '' }] }];
  assert.deepEqual(plainJSON(NL.quality.subjects(s)), []);
});

test('accessibility: each problem is reported once, a clean issue reports none', () => {
  const s = issue(); s.style = {}; s.topics = [{ title: 'T', subs: [{ title: 'S', body: 'x' }] }];
  assert.deepEqual(plainJSON(NL.quality.access(s)), []);
  assert.match(NL.ui.accessCard(s), /No accessibility problems/);
  s.hero = { src: 'a' };
  s.topics = [
    { title: 'SHOUTING', image: { src: 'b', alt: ' ' }, subs: [{ title: 'LOUDER', body: '[more](https://a.test)', link: 'https://a.test' }, { title: 'ok', link: 'https://a.test', linkLabel: 'here' }] },
    { title: undefined, subs: [{ title: undefined }] }
  ];
  s.style = { baseSize: 12, lineHeight: 1.2, showToc: false };
  s.sponsors = [sponsor({ logo: { src: 'l' }, productImage: null })];
  const a = plainJSON(NL.quality.access(s)).join('\n');
  assert.match(a, /3 images have no alt text/); assert.match(a, /1 link says "here"/);
  assert.doesNotMatch(a, /"read more"/); assert.match(a, /"SHOUTING" and 1 more headings are/);
  assert.match(a, /under 14px/); assert.match(a, /Line spacing/); assert.match(a, /In this issue/);
  assert.match(NL.ui.accessCard(s), /class="warn"/);
  s.hero = null; s.sponsors = []; s.topics = [{ title: 'SHOUTING', subs: [{ title: 'a', body: '[more](https://a.test) [More](https://b.test)' }] }]; s.style = {};
  s.topics[0].image = { src: 'b' };
  const b = plainJSON(NL.quality.access(s)).join('\n');
  assert.match(b, /1 image has no alt/); assert.match(b, /2 links say "more"/); assert.match(b, /"SHOUTING" is in capitals/);
});

test('image shadow, spotlight section without any picture, hero without alt, sponsor without dates', () => {
  const s = issue({ layout: 'spotlight', hero: { src: 'https://img.test/h.png' } });
  s.style.imageShadow = true; s.topics[0].subs[1].image = null;
  const h = render(s);
  assert.match(h, /box-shadow:0 8px 24px/);
  assert.equal(srcs(h).filter(u => u.endsWith('alpha.png')).length, 1, 'topic image stands in once');
  assert.match(NL.toMarkdown(s), /!\[\]\(https:\/\/img\.test\/h\.png\)/);
  assert.equal(NL.sponsorFor({ meta: { date: 'x' }, sponsors: [{ name: 'n' }] }), null);
});

test('words without vowels still count one syllable, lower-casing keeps acronyms', () => {
  assert.equal(NL.quality.readingEase(Array.from({ length: 40 }, () => 'tsktsk').join(' ')), 82);
  const s = issue(); s.topics = [{ title: 'T', subs: [{ title: 'Big' }, { title: 'Small step' }] }];
  assert.equal(NL.quality.subjects(s)[0].preheader, 'Plus small step');
});

test('no errors were raised while rendering', () => assert.deepEqual(app.errors, []));
