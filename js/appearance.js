/* Custom Newsletter Creator - the six app themes, plus optional colour changes on top of any theme.
   Theme colours live in css/themes.css. Colour changes are written as CSS variables on <html>. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.appThemes = [
  { id: 'light', name: 'Light', scheme: 'light', desc: 'Soft grey paper, easy in daylight' },
  { id: 'dark', name: 'Dark', scheme: 'dark', desc: 'Pure black with calm neon' },
  { id: 'playful', name: 'Playful', scheme: 'light', desc: 'Paper cut-outs on a bright sky' },
  { id: 'professional', name: 'Professional', scheme: 'light', desc: 'Set like an annual report' },
  { id: 'artistic', name: 'Artistic', scheme: 'dark', desc: 'Wet paint in a dim studio' },
  { id: 'techno', name: 'Techno', scheme: 'dark', desc: 'A terminal with the grid still on' }
];
/* A first visit, with nothing saved yet, opens in Professional. A saved choice always wins. */
NL.defaultAppTheme = 'professional';
NL.appTheme = id => NL.appThemes.find(t => t.id === id) || NL.appThemes.find(t => t.id === NL.defaultAppTheme);

NL.appPresets = [
  { id: 'neon', name: 'Neon', primary: '#4fd1c5', secondary: '#d16ba5', success: '#9bd46a', link: '#d4af37', darkBg: '#000000', lightBg: '#e4e5e9' },
  { id: 'gold', name: 'Black and Gold', primary: '#d4af37', secondary: '#c9a227', success: '#9bd46a', link: '#e8c766', darkBg: '#000000', lightBg: '#e7e4dc' },
  { id: 'ocean', name: 'Ocean', primary: '#4ea3ff', secondary: '#3fd3bd', success: '#7ccf73', link: '#ffc857', darkBg: '#06101c', lightBg: '#e1e7ee' },
  { id: 'forest', name: 'Forest', primary: '#7ccf73', secondary: '#e0c25a', success: '#a3e635', link: '#e0c25a', darkBg: '#07100a', lightBg: '#e2e8e0' },
  { id: 'rose', name: 'Rose', primary: '#ff6f9f', secondary: '#c3a6ff', success: '#8bd3a8', link: '#ffb86b', darkBg: '#110609', lightBg: '#ece2e5' },
  { id: 'violet', name: 'Violet', primary: '#b48cff', secondary: '#ff7ac8', success: '#7fd4a8', link: '#ffd166', darkBg: '#0a0612', lightBg: '#e6e2ee' },
  { id: 'sunset', name: 'Sunset', primary: '#ff7a45', secondary: '#ffb300', success: '#9bd46a', link: '#ffd166', darkBg: '#120804', lightBg: '#ece4df' },
  { id: 'mono', name: 'Graphite', primary: '#e6e6e6', secondary: '#a0a0a0', success: '#bdbdbd', link: '#d4af37', darkBg: '#0b0b0b', lightBg: '#e3e3e3' }
];

NL.colorMix = function (a, b, t) {
  const h = x => { x = String(x).replace('#', ''); if (x.length === 3) x = x.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(x.substr(i, 2), 16) || 0); };
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
NL.luma = function (hex) {
  const x = String(hex).replace('#', ''); const v = [0, 2, 4].map(i => parseInt(x.substr(i, 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};

/* Move a colour toward `pole` (black or white) by the smallest step that reads at `min`:1 on every surface. Hue is kept. */
NL.fitColor = function (c, surfaces, pole, min) {
  for (let i = 0; i < 100; i++) { const x = NL.colorMix(c, pole, i / 100); if (surfaces.every(s => NL.contrast(x, s) >= min)) return x; }
  return pole;
};

/* Glass maths: `top` laid at opacity `a` over `under`, and the CSS saturate() filter the frost applies to what shows through. */
NL.over = function (top, a, under) { return NL.colorMix(under, top, a); };
NL.saturate = function (hex, s) {
  const x = String(hex).replace('#', ''), [r, g, b] = [0, 2, 4].map(i => (parseInt(x.substr(i, 2), 16) || 0) / 255);
  const m = [[0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]];
  return '#' + m.map(k => Math.round(Math.max(0, Math.min(1, k[0] * r + k[1] * g + k[2] * b)) * 255).toString(16).padStart(2, '0')).join('');
};
/* True when text reads on the gradient colour `u` itself and on frosted panels over it (a panel, and a panel2 tint inside it). */
NL.glassReads = function (u, v, glass, sat) {
  const C = NL.contrast, TEXT = ['--ink', '--mute', '--cyan', '--mag', '--lime', '--gold', '--warn', '--bad'];
  return [u, NL.saturate(u, sat)].every(x => {
    if (C(v['--ink'], x) < 4.5 || C(v['--mute'], x) < 4.5) return false;
    const c = NL.over(v['--panel'], glass, x), c2 = NL.over(v['--panel2'], glass, c);
    return [c, c2].every(y => C(v['--edge'], y) >= 3 && TEXT.every(f => C(v[f], y) >= 4.5));
  });
};
/* Four gradient stops drawn from the chosen colours: each starts as a strong tint of the background and gives ground
   only as far as every text colour needs, on the stop and on glass over it, and where neighbouring stops blend. */
NL.glassStops = function (v, picks, glass, sat) {
  const light = NL.luma(v['--bg']) > 0.18, start = light ? 0.55 : 0.42;
  /* a tint of the background, pushed a little more vivid */
  const mix = (b, p, t) => (t ? NL.saturate(NL.colorMix(b, p, t), 1.4) : b);
  const fit = (s, p) => { for (let t = start; t > 0.004; t *= 0.85) if (NL.glassReads(mix(v['--bg'], p, t), v, glass, s)) return t; return 0; };
  const solve = s => {
    let ts = picks.map(p => fit(s, p));
    for (let k = 0; k < 40; k++) {
      const stops = picks.map((p, i) => mix(v['--bg'], p, ts[i])), blends = [];
      for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) [0.25, 0.5, 0.75].forEach(t => blends.push(NL.colorMix(stops[i], stops[j], t)));
      blends.push(stops.reduce((m, x, i) => NL.colorMix(m, x, 1 / (i + 1))));
      if ([v['--bg']].concat(stops, blends).every(x => NL.glassReads(x, v, glass, s))) return stops;
      ts = ts.map(t => (t * 0.8 > 0.004 ? t * 0.8 : 0));
    }
    return null;
  };
  /* A loud background can fail the frost's saturation boost on its own; then the frost does not boost it. */
  const stops = solve(sat);
  return stops ? { stops, sat } : { stops: solve(1) || picks.map(() => v['--bg']), sat: 1 };
};

/* Apply colour changes for the current scheme. Surfaces follow the background actually chosen, and every colour is fitted to them. */
NL.applyAppColors = function (colors, theme) {
  const html = document.documentElement, root = html.style, mix = NL.colorMix, white = '#ffffff', black = '#000000';
  ['--bg', '--panel', '--panel2', '--line', '--edge', '--ink', '--mute', '--cyan', '--mag', '--lime', '--gold', '--warn', '--bad', '--on-pri', '--g1', '--g2', '--g3', '--g4', '--sat', '--backdrop', 'color-scheme'].forEach(k => root.removeProperty(k));
  if (!colors) return;
  const css = getComputedStyle(html), own = k => css.getPropertyValue(k).trim() || '#808080';
  const num = (k, d) => { const n = parseFloat(css.getPropertyValue(k)); return isFinite(n) ? n : d; }, glass = num('--glass', 0.62), sat = num('--sat', 1.5);
  const bg = mix(theme === 'light' ? colors.lightBg || '#e4e5e9' : colors.darkBg || black, black, 0);
  const light = NL.contrast(bg, black) > NL.contrast(bg, white), pole = light ? black : white;
  /* On a mid-grey even white text only just reads, so pull the panels back toward the background until it does. */
  const lift = t => { while (t > 0.002 && NL.contrast(mix(bg, white, t), pole) < 4.5) t *= 0.8; return mix(bg, white, t > 0.002 ? t : 0); };
  const panel = lift(light ? 0.55 : 0.035), panel2 = lift(light ? 0.25 : 0.07), line = mix(bg, pole, light ? 0.13 : 0.14);
  const fit = (c, min) => NL.fitColor(c, [bg, panel, panel2], pole, min), text = c => fit(c, 4.5);
  /* On a light theme bright accents start a good step darker, as they always have. */
  const accent = c => text(light && theme === 'light' && NL.luma(c) > 0.18 ? mix(c, black, 0.42) : c), pri = accent(colors.primary);
  const set = {
    '--bg': bg, '--panel': panel, '--panel2': panel2, '--line': line, '--edge': fit(line, 3),
    '--ink': fit(own('--ink'), 7), '--mute': text(own('--mute')), '--warn': text(own('--warn')), '--bad': text(own('--bad')),
    '--cyan': pri, '--mag': accent(colors.secondary), '--lime': accent(colors.success), '--gold': accent(colors.link),
    '--on-pri': NL.contrast(pri, white) >= 4.5 ? white : black
  };
  /* The gradient follows the chosen colours too, tuned so that text still reads on it and on the glass over it. */
  const g = NL.glassStops(set, [colors.primary, colors.secondary, colors.success, colors.link].map(c => mix(c, black, 0)), glass, sat);
  g.stops.forEach((c, i) => { set['--g' + (i + 1)] = c; });
  Object.keys(set).forEach(k => root.setProperty(k, set[k]));
  if (g.sat !== sat) root.setProperty('--sat', String(g.sat));
  root.setProperty('color-scheme', light ? 'light' : 'dark');
};

NL.ext.push(function (ctx) {
  const esc = NL.esc, FIELDS = ['primary', 'secondary', 'success', 'link', 'darkBg', 'lightBg'];
  const dots = ['--cyan', '--mag', '--lime', '--gold'].map(v => '<i style="background:var(' + v + ')"></i>').join('');

  /* Colour changes are kept per theme, so trying another theme never loses them. */
  function shown() {
    const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim(), t = NL.appTheme(ctx.prefs.appTheme);
    return { id: '', primary: v('--cyan'), secondary: v('--mag'), success: v('--lime'), link: v('--gold'), darkBg: t.scheme === 'dark' ? v('--bg') : '#000000', lightBg: t.scheme === 'light' ? v('--bg') : '#e4e5e9' };
  }
  ctx.A.setAppTheme = id => { ctx.prefs.appTheme = NL.appTheme(id).id; ctx.savePrefs(); ctx.applyAppTheme(); };

  ctx.A.openAppearance = async function () {
    const cur = NL.appTheme(ctx.prefs.appTheme).id;
    const html = '<div class="themes" role="group" aria-label="App theme">' + NL.appThemes.map(t => '<button class="theme-card" data-look="' + t.id + '" aria-pressed="' + (t.id === cur) + '"><b>' + t.name + '</b><small>' + t.desc + '</small><span class="bars">' + dots + '</span></button>').join('') + '</div>'
      + '<details style="margin-top:16px"><summary>Change this theme\'s colours</summary><div class="swatches" style="margin-top:12px">' + NL.appPresets.map(p => '<button class="swatch-btn" data-preset="' + p.id + '">' + ['primary', 'secondary', 'success', 'link'].map(k => '<i style="background:' + p[k] + '"></i>').join('') + '<br>' + esc(p.name) + '</button>').join('') + '</div>'
      + '<div class="colors">' + [['primary', 'Buttons'], ['secondary', 'AI and chips'], ['success', 'Done'], ['link', 'Links'], ['darkBg', 'Dark background'], ['lightBg', 'Light background']].map(([k, l]) => '<label><input type="color" data-col="' + k + '">' + l + '</label>').join('') + '</div>'
      + '<button class="btn sm" data-colreset style="margin-top:12px">Use the theme\'s own colours</button></details>'
      + '<p class="small muted" style="margin-top:12px">This changes the app only. Your newsletter has its own looks in stage 1.</p>';
    const p = ctx.modal('Theme', html, [{ id: 'close', label: 'Done', primary: true }]);
    const box = document.querySelector('.scrim .modal');
    const by = () => (ctx.prefs.appColorsBy = ctx.prefs.appColorsBy || {}), now = () => NL.appTheme(ctx.prefs.appTheme).id;
    const sync = () => {
      const c = by()[now()] || shown();
      box.querySelectorAll('.theme-card').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.look === now())));
      box.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.preset === c.id)));
      FIELDS.forEach(k => { box.querySelector('[data-col=' + k + ']').value = c[k]; });
    };
    const setColors = c => { if (c) by()[now()] = c; else delete by()[now()]; ctx.savePrefs(); ctx.applyAppTheme(); sync(); };
    sync();
    box.addEventListener('input', e => { const k = e.target.dataset.col; if (k) setColors(Object.assign({}, by()[now()] || shown(), { id: 'custom', [k]: e.target.value })); });
    box.addEventListener('click', e => {
      const t = e.target.closest('.theme-card'), pr = e.target.closest('[data-preset]');
      if (t) { ctx.A.setAppTheme(t.dataset.look); sync(); }
      if (pr) setColors(Object.assign({}, NL.appPresets.find(x => x.id === pr.dataset.preset)));
      if (e.target.closest('[data-colreset]')) setColors(null);
    });
    await p;
  };
});

/* On tablets and phones the stage 5 design controls fold into one bar above the preview. CSS shows the bar only there. */
NL.ext.push(function () {
  let open = false;
  const fold = () => {
    const box = document.querySelector('#stage .controls');
    if (!box || box.querySelector('.ctl-toggle')) return;
    box.dataset.open = String(open);
    box.insertAdjacentHTML('afterbegin', '<button type="button" class="btn ctl-toggle" aria-expanded="' + open + '">Design controls</button>');
  };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.ctl-toggle');
    if (!b) return;
    open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open)); b.closest('.controls').dataset.open = String(open);
  });
  const stage = document.getElementById('stage');
  if (stage && window.MutationObserver) new MutationObserver(fold).observe(stage, { childList: true });
  fold();
});

/* The header's height changes with width and text size; sticky panels and in-page jumps follow it. */
(function () {
  const top = typeof document !== 'undefined' && document.querySelector('.top');
  if (!top || typeof ResizeObserver !== 'function') return;
  new ResizeObserver(() => {
    const pinned = getComputedStyle(top).position === 'sticky';
    document.documentElement.style.setProperty('--top-h', (pinned ? top.offsetHeight : 0) + 'px');
  }).observe(top);
})();
