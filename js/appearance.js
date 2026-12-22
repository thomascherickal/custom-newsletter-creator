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
NL.appTheme = id => NL.appThemes.find(t => t.id === id) || NL.appThemes[1];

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

/* Apply colour changes for the current scheme. Light mode darkens accents so text stays readable on grey. */
NL.applyAppColors = function (colors, theme) {
  const root = document.documentElement.style;
  const keys = ['--bg', '--panel', '--panel2', '--line', '--cyan', '--mag', '--lime', '--gold', '--on-pri'];
  keys.forEach(k => root.removeProperty(k));
  if (!colors) return;
  const mix = NL.colorMix;
  if (theme === 'light') {
    const bg = colors.lightBg || '#e4e5e9';
    const dk = c => NL.luma(c) > 0.18 ? mix(c, '#000000', 0.42) : c;
    root.setProperty('--bg', bg); root.setProperty('--panel', mix(bg, '#ffffff', 0.55)); root.setProperty('--panel2', mix(bg, '#ffffff', 0.25)); root.setProperty('--line', mix(bg, '#000000', 0.13));
    root.setProperty('--cyan', dk(colors.primary)); root.setProperty('--mag', dk(colors.secondary)); root.setProperty('--lime', dk(colors.success)); root.setProperty('--gold', dk(colors.link));
    root.setProperty('--on-pri', NL.luma(dk(colors.primary)) > 0.45 ? '#000000' : '#ffffff');
  } else {
    const bg = colors.darkBg || '#000000';
    root.setProperty('--bg', bg); root.setProperty('--panel', mix(bg, '#ffffff', 0.035)); root.setProperty('--panel2', mix(bg, '#ffffff', 0.07)); root.setProperty('--line', mix(bg, '#ffffff', 0.14));
    root.setProperty('--cyan', colors.primary); root.setProperty('--mag', colors.secondary); root.setProperty('--lime', colors.success); root.setProperty('--gold', colors.link);
    root.setProperty('--on-pri', NL.luma(colors.primary) > 0.45 ? '#000000' : '#ffffff');
  }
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
    const cur = ctx.prefs.appTheme || 'dark';
    const html = '<div class="themes" role="group" aria-label="App theme">' + NL.appThemes.map(t => '<button class="theme-card" data-look="' + t.id + '" aria-pressed="' + (t.id === cur) + '"><b>' + t.name + '</b><small>' + t.desc + '</small><span class="bars">' + dots + '</span></button>').join('') + '</div>'
      + '<details style="margin-top:16px"><summary>Change this theme\'s colours</summary><div class="swatches" style="margin-top:12px">' + NL.appPresets.map(p => '<button class="swatch-btn" data-preset="' + p.id + '">' + ['primary', 'secondary', 'success', 'link'].map(k => '<i style="background:' + p[k] + '"></i>').join('') + '<br>' + esc(p.name) + '</button>').join('') + '</div>'
      + '<div class="colors">' + [['primary', 'Buttons'], ['secondary', 'AI and chips'], ['success', 'Done'], ['link', 'Links'], ['darkBg', 'Dark background'], ['lightBg', 'Light background']].map(([k, l]) => '<label><input type="color" data-col="' + k + '">' + l + '</label>').join('') + '</div>'
      + '<button class="btn sm" data-colreset style="margin-top:12px">Use the theme\'s own colours</button></details>'
      + '<p class="small muted" style="margin-top:12px">This changes the app only. Your newsletter has its own looks in stage 1.</p>';
    const p = ctx.modal('Theme', html, [{ id: 'close', label: 'Done', primary: true }]);
    const box = document.querySelector('.scrim .modal');
    const by = () => (ctx.prefs.appColorsBy = ctx.prefs.appColorsBy || {}), now = () => ctx.prefs.appTheme || 'dark';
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
