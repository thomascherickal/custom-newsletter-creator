import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, read } from './app.mjs';
import { glassReport } from './glass.mjs';

const VARS = ['--bg', '--panel', '--panel2', '--line', '--edge', '--ink', '--mute', '--cyan', '--mag', '--lime', '--gold', '--warn', '--bad', '--on-pri'];
const TEXT = VARS.slice(5, 13), FIELDS = ['primary', 'secondary', 'success', 'link', 'darkBg', 'lightBg'];

/* The harness drops stylesheets, so put the theme colours back: the function starts from the theme's own ink, mute, warn and bad. */
async function open() {
  const a = await openApp(), d = a.w.document, st = d.createElement('style');
  st.textContent = (read('css/themes.css').match(/^\[data-look=\w+\] \{[^}]+\}/gm) || []).join('\n'); d.head.append(st);
  const el = d.documentElement, get = k => el.style.getPropertyValue(k);
  const check = (c, { id, scheme }) => {
    el.dataset.look = id; a.NL.applyAppColors(c, scheme);
    const at = (f, b, min) => { const r = a.NL.contrast(get(f), get(b)); assert.ok(r >= min, [id, f, get(f), 'on', b, get(b), r.toFixed(2), JSON.stringify(c)].join(' ')); };
    for (const k of VARS) assert.match(get(k), /^#[0-9a-f]{6}$/, k);
    for (const b of ['--bg', '--panel', '--panel2']) { for (const f of TEXT) at(f, b, 4.5); at('--edge', b, 3); }
    at('--on-pri', '--cyan', 4.5);
    /* the gradient follows the chosen colours, and text reads on it and on glass over it */
    const css = a.w.getComputedStyle(el), num = k => parseFloat(get(k) || css.getPropertyValue(k));
    const v = Object.fromEntries(VARS.concat(['--g1', '--g2', '--g3', '--g4']).map(k => [k, get(k)]));
    for (const k of ['--g1', '--g2', '--g3', '--g4']) assert.match(v[k], /^#[0-9a-f]{6}$/, id + ' ' + k);
    const { fails } = glassReport(v, num('--glass'), num('--sat'));
    assert.deepEqual(fails, [], id + ' ' + JSON.stringify(c));
  };
  return { a, el, get, check };
}

test('every colour preset reads on every theme', async () => {
  const { a, check } = await open();
  for (const t of a.NL.appThemes) for (const p of a.NL.appPresets) check(p, t);
  a.close();
});

test('any free colours read, including greys, extremes and inverted backgrounds', async () => {
  const { a, check } = await open(), T = a.NL.appThemes;
  let s = 20261224; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hex = n => '#' + n.toString(16).padStart(6, '0'), edge = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#808080'];
  const pick = () => (rnd() < 0.2 ? edge[Math.floor(rnd() * edge.length)] : hex(Math.floor(rnd() * 0x1000000)));
  for (let i = 0; i < 400; i++) check(Object.fromEntries(FIELDS.map(k => [k, pick()])), T[i % T.length]);
  for (let g = 0; g < 256; g++) { const c = hex(g * 0x10101); check(Object.fromEntries(FIELDS.map(k => [k, c])), T[g % T.length]); }
  a.close();
});

test('good choices stay as chosen, and null clears every variable', async () => {
  const { a, el, get } = await open(), neon = a.NL.appPresets[0];
  el.dataset.look = 'dark'; a.NL.applyAppColors(neon, 'dark');
  assert.deepEqual(['--bg', '--panel', '--panel2', '--line', '--ink', '--mute', '--cyan', '--mag', '--lime', '--gold', '--warn', '--bad', '--on-pri'].map(get),
    ['#000000', '#090909', '#121212', '#242424', '#e9e9f0', '#9a9cae', '#4fd1c5', '#d16ba5', '#9bd46a', '#d4af37', '#f0a35a', '#ff7b72', '#000000']);
  el.dataset.look = 'light'; a.NL.applyAppColors(neon, 'light');
  assert.deepEqual(['--bg', '--panel', '--panel2', '--line', '--ink', '--mag', '--on-pri'].map(get), ['#e4e5e9', '#f3f3f5', '#ebecef', '#c6c7cb', '#17181d', '#793e60', '#ffffff']);
  a.NL.applyAppColors(null, 'light');
  for (const k of VARS.concat(['--g1', '--g2', '--g3', '--g4', '--sat'])) assert.equal(get(k), '', k);
  assert.equal(el.style.length, 0);
  a.close();
});

test('custom colours tint the gradient: the stops lean toward the chosen colours, not just the background', async () => {
  const { a, el, get } = await open(), ocean = a.NL.appPresets.find(p => p.id === 'ocean');
  for (const id of ['dark', 'professional']) {
    el.dataset.look = id; a.NL.applyAppColors(ocean, id === 'dark' ? 'dark' : 'light');
    const stops = ['--g1', '--g2', '--g3', '--g4'].map(get);
    assert.ok(stops.some(c => c !== get('--bg')), id + ' gradient is more than the flat background');
    assert.ok(new Set(stops).size >= 3, id + ' stops differ: ' + stops.join(' '));
  }
  a.NL.applyAppColors(null, 'light'); assert.equal(el.style.length, 0);
  a.close();
});
