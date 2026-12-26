import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, read, until } from './app.mjs';
import { glassReport } from './glass.mjs';

const css = read('css/themes.css');
const block = id => Object.fromEntries([...css.match(new RegExp('^\\[data-look=' + id + '\\] \\{([^}]+)\\}', 'm'))[1].matchAll(/(--[\w]+(?:-\w+)?):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));

test('all six themes exist and every text colour reads at 4.5:1 or better', async () => {
  const a = await openApp(), C = a.NL.contrast;
  assert.deepEqual([...a.NL.appThemes].map(t => t.name), ['Light', 'Dark', 'Playful', 'Professional', 'Artistic', 'Techno']);
  for (const { id } of a.NL.appThemes) {
    const v = block(id);
    for (const bg of ['--bg', '--panel', '--panel2']) for (const fg of ['--ink', '--mute', '--cyan', '--mag', '--lime', '--gold', '--warn', '--bad']) {
      const r = C(v[fg], v[bg]); assert.ok(r >= 4.5, id + ' ' + fg + ' on ' + bg + ' is ' + r.toFixed(2));
    }
    for (const bg of ['--bg', '--panel', '--panel2']) assert.ok(C(v['--edge'], v[bg]) >= 3, id + ' control outline on ' + bg + ' is ' + C(v['--edge'], v[bg]).toFixed(2));
    assert.ok(C(v['--on-pri'], v['--cyan']) >= 4.5, id + ' button text');
  }
  a.close();
});

test('newsletter palettes and looks are valid and readable', async () => {
  const a = await openApp(), { NL } = a;
  for (const p of NL.palettes) for (const m of ['light', 'dark']) { const c = p[m]; for (const [f, b, min] of [['text', 'surface', 4.5], ['muted', 'surface', 4.5], ['onAccent', 'accent', 3]]) assert.ok(NL.contrast(c[f], c[b]) >= min, [p.id, m, f, b].join(' ') + ' ' + NL.contrast(c[f], c[b]).toFixed(2)); }
  for (const l of NL.looks) { assert.ok(NL.palettes.some(p => p.id === l.theme.palette)); assert.ok(NL.layouts.some(x => x.id === l.layout)); for (const f of ['bodyFont', 'headingFont']) assert.ok(NL.fonts.some(x => x.id === l.theme[f]), l.theme[f]); }
  a.close();
});

test('choosing a theme applies it, keeps it, and custom colours stay with their own theme', async () => {
  const a = await openApp({ local: { 'cnc-prefs-v1': JSON.stringify({ appTheme: 'light', appColors: { id: 'x', primary: '#112233', secondary: '#112233', success: '#112233', link: '#112233', darkBg: '#000000', lightBg: '#eeeeee' } }) } });
  await a.signUp(); await a.ready();
  const h = a.w.document.documentElement;
  assert.equal(h.dataset.look, 'light'); assert.equal(h.style.getPropertyValue('--bg'), '#eeeeee');
  a.act('openAppearance'); a.click('.theme-card[data-look=techno]');
  assert.equal(h.dataset.look, 'techno'); assert.equal(h.dataset.theme, 'dark'); assert.equal(h.style.getPropertyValue('--bg'), '');
  a.click('[data-mbtn=close]'); assert.equal(a.$('#themeName').textContent, 'Techno');
  assert.equal(JSON.parse(a.local()['cnc-prefs-v1']).appTheme, 'techno');
  a.act('applyLook'); assert.equal(a.$('[data-act=setPalette][aria-pressed=true]').dataset.id, 'silver-mist');
  assert.deepEqual(a.errors, []); a.close();
});

test('the app shows its own icon, and six one-tap theme swatches before and after sign-in', async () => {
  const a = await openApp(), look = () => a.w.document.documentElement.dataset.look;
  assert.equal(a.$('.auth-brand img').getAttribute('src'), 'icons/icon.svg');
  assert.equal(a.$$('#authCard .swatch').length, 6);
  a.fill('#authEmail', 'kept@example.com'); a.click('#authCard .swatch[data-v=artistic]');
  assert.equal(look(), 'artistic'); assert.equal(a.$('#authEmail').value, 'kept@example.com');
  assert.equal(a.$('#authCard .swatch[aria-pressed=true]').dataset.v, 'artistic');
  await a.signUp(); await a.ready();
  for (const s of ['.brand img', '.credit img']) assert.equal(a.$(s).getAttribute('src'), 'icons/icon.svg');
  a.click('#themeStrip .swatch[data-v=professional]');
  assert.equal(look(), 'professional'); assert.equal(a.$('#themeName').textContent, 'Professional');
  assert.deepEqual(a.errors, []); a.close();
});

test('every theme paints a vivid four-stop gradient, and all text reads on it and on the glass over it', () => {
  for (const id of ['light', 'dark', 'playful', 'professional', 'artistic', 'techno']) {
    const v = block(id), glass = +v['--glass'], sat = +v['--sat'];
    for (const k of ['--g1', '--g2', '--g3', '--g4']) { assert.match(v[k] || '', /^#[0-9a-f]{6}$/, id + ' ' + k); assert.ok(v['--backdrop'].includes('var(' + k + ')'), id + ' backdrop uses ' + k); }
    assert.ok(glass >= 0.5 && glass <= 0.8, id + ' --glass ' + glass);
    assert.ok(sat >= 1.4 && sat <= 1.7, id + ' --sat ' + sat);
    assert.equal(new Set(['--g1', '--g2', '--g3', '--g4'].map(k => v[k])).size, 4, id + ' has four different stops');
    /* translucent colours the backdrop draws over the stops, such as grid lines (#rrggbbaa) */
    const overlays = [...v['--backdrop'].matchAll(/#([0-9a-f]{6})([0-9a-f]{2})\b/g)].map(m => ['#' + m[1], parseInt(m[2], 16) / 255]);
    const { fails } = glassReport(v, glass, sat, overlays);
    assert.deepEqual(fails, [], id);
  }
});

test('glass, gradients and rounded-rectangle selections are wired into the styles', () => {
  const app = read('css/app.css');
  assert.match(app, /-webkit-backdrop-filter: var\(--frost\)/); assert.match(app, /[^-]backdrop-filter: var\(--frost\)/);
  assert.match(app, /@supports not \(\(backdrop-filter: blur\(1px\)\)/); assert.match(app, /prefers-reduced-transparency: reduce/);
  assert.match(app, /--glass-fill: color-mix\(in srgb, var\(--panel\) calc\(var\(--glass/);
  assert.match(css, /body::before \{[^}]*background: var\(--backdrop\)/);
  for (const m of css.matchAll(/--rsel:\s*([^;]+);/g)) assert.doesNotMatch(m[1], /999|50%/, 'selections stay rounded rectangles');
});

test('phones and tablets: safe areas, 44px touch targets, 16px fields and no fixed widths wider than a phone', () => {
  const app = read('css/app.css'), html = read('index.html');
  assert.match(html, /name="viewport" content="[^"]*viewport-fit=cover/);
  for (const side of ['top', 'bottom', 'left', 'right']) assert.match(app, new RegExp('env\\(safe-area-inset-' + side + '\\)'));
  assert.match(app, /@media \(pointer: coarse\) \{[^@]*min-height: 44px/);
  assert.match(app, /font-size: 16px/); assert.match(app, /dvh/);
  for (const [, rule] of app.matchAll(/\{([^{}]*)\}/g)) for (const m of rule.matchAll(/(?:^|[;\s])(?:min-)?width:\s*(\d+)px/g)) assert.ok(+m[1] <= 320 || /max-width: 100%/.test(rule), 'fixed width ' + m[1] + 'px in ' + rule.trim());
});

test('a first visit opens in Professional, before and after sign-in, and a saved theme still wins', async () => {
  const a = await openApp(), h = a.w.document.documentElement;
  assert.equal(h.dataset.look, 'professional'); assert.equal(h.dataset.theme, 'light');
  assert.equal(a.$('#authCard .swatch[aria-pressed=true]').dataset.v, 'professional');
  await a.signUp(); await a.ready();
  assert.equal(h.dataset.look, 'professional'); assert.equal(a.$('#themeName').textContent, 'Professional');
  a.act('openAppearance'); assert.equal(a.$('.theme-card[aria-pressed=true]').dataset.look, 'professional'); a.click('[data-mbtn=close]');
  assert.deepEqual(a.errors, []); a.close();
  const b = await openApp({ local: { 'cnc-prefs-v1': JSON.stringify({ appTheme: 'techno' }) } });
  assert.equal(b.w.document.documentElement.dataset.look, 'techno'); b.close();
  assert.match(read('index.html'), /<html lang="en" data-theme="light" data-look="professional">/);
});

test('on tablets and phones the stage 5 design controls fold into one bar', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  a.click('#rail [data-n="5"]');
  const t = await until(() => a.$('.controls .ctl-toggle'), 'controls toggle'), box = a.$('.controls');
  assert.equal(box.dataset.open, 'false'); assert.equal(t.getAttribute('aria-expanded'), 'false');
  a.click(t); assert.equal(box.dataset.open, 'true'); assert.equal(t.getAttribute('aria-expanded'), 'true');
  assert.equal(a.$$('.controls .ctl-toggle').length, 1);
  assert.deepEqual(a.errors, []); a.close();
});
