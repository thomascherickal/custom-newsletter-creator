import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, read } from './app.mjs';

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
