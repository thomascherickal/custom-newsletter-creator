/* Independent glass maths for the tests: alpha blending in sRGB and the CSS saturate() filter matrix. */
const rgb = x => { x = String(x).replace('#', ''); return [0, 2, 4].map(i => parseInt(x.substr(i, 2), 16)); };
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const lum = x => { const [r, g, b] = rgb(x).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/* `top` at opacity a over `under` */
export const over = (top, a, under) => { const T = rgb(top), U = rgb(under); return hex(T.map((v, i) => v * a + U[i] * (1 - a))); };
export const blend = (a, b, t) => over(b, t, a);
export const saturate = (x, s) => {
  const [r, g, b] = rgb(x).map(v => v / 255);
  const m = [[0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]];
  return hex(m.map(k => Math.max(0, Math.min(1, k[0] * r + k[1] * g + k[2] * b)) * 255));
};
export const TEXT = ['--ink', '--mute', '--cyan', '--mag', '--lime', '--gold', '--warn', '--bad'];

/* Every colour the gradient can show: each stop, the background, blends of every pair of stops, the blend of all stops,
   and each of those under any translucent overlay colour the backdrop draws (Techno's grid lines). */
export function backdropColours(v, overlays = []) {
  const stops = ['--g1', '--g2', '--g3', '--g4'].map(k => v[k]).filter(Boolean), out = [...stops, v['--bg']];
  for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) for (const t of [0.25, 0.5, 0.75]) out.push(blend(stops[i], stops[j], t));
  out.push(stops.reduce((m, x, i) => blend(m, x, 1 / (i + 1))));
  return [...new Set(out.concat(overlays.flatMap(([c, a]) => out.map(u => over(c, a, u)))))];
}

/* Checks text on the gradient itself and on glass over it. Returns the worst ratios and a list of failures. */
export function glassReport(v, glass, sat, overlays = []) {
  const fails = [], worst = { glass: 99, edge: 99, backdrop: 99 };
  for (const u of backdropColours(v, overlays)) {
    for (const f of ['--ink', '--mute']) { const r = contrast(v[f], u); worst.backdrop = Math.min(worst.backdrop, r); if (r < 4.5) fails.push(f + ' on backdrop ' + u + ' ' + r.toFixed(2)); }
    for (const x of [u, saturate(u, sat)]) {
      const panel = over(v['--panel'], glass, x), inner = over(v['--panel2'], glass, panel);
      for (const c of [panel, inner]) {
        for (const f of TEXT) { const r = contrast(v[f], c); worst.glass = Math.min(worst.glass, r); if (r < 4.5) fails.push(f + ' on glass ' + c + ' over ' + x + ' ' + r.toFixed(2)); }
        const r = contrast(v['--edge'], c); worst.edge = Math.min(worst.edge, r); if (r < 3) fails.push('--edge on glass ' + c + ' over ' + x + ' ' + r.toFixed(2));
      }
    }
  }
  return { fails, worst };
}
