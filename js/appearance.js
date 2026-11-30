/* Custom Newsletter Creator - app appearance: colour presets and custom app colours.
   Colours are computed in JS and written as CSS variables on <html>, separately for light and dark. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.appPresets = [
  { id: 'neon', name: 'Neon (default)', primary: '#4fd1c5', secondary: '#d16ba5', success: '#9bd46a', link: '#d4af37', darkBg: '#000000', lightBg: '#e4e5e9' },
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

/* Apply prefs.appColors for the current theme. Light mode darkens accents so text stays readable on grey. */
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
  const esc = NL.esc;
  ctx.A.openAppearance = async function () {
    const cur = ctx.prefs.appColors || NL.appPresets[0];
    const html = '<p class="small muted">Colours for this app only, saved on this device. Light mode automatically uses darker shades of your colours so text stays readable.</p>'
      + '<div class="row" style="margin:10px 0"><span class="small muted">Mode</span>'
      + '<div class="seg" role="group"><button data-mode="dark" aria-pressed="' + (ctx.prefs.appTheme !== 'light') + '">Dark</button><button data-mode="light" aria-pressed="' + (ctx.prefs.appTheme === 'light') + '">Light grey</button></div></div>'
      + '<h3 style="margin:12px 0 8px">Presets</h3><div class="swatches">' + NL.appPresets.map(p => '<button class="swatch-btn" data-preset="' + p.id + '" aria-pressed="' + (cur.id === p.id) + '">'
        + ['primary', 'secondary', 'success', 'link'].map(k => '<i style="background:' + p[k] + '"></i>').join('') + '<br>' + esc(p.name) + '</button>').join('') + '</div>'
      + '<h3 style="margin:16px 0 0">Custom</h3><div class="colors">'
      + [['primary', 'Primary (buttons)'], ['secondary', 'Secondary (AI, chips)'], ['success', 'Success (done)'], ['link', 'Links'], ['darkBg', 'Dark background'], ['lightBg', 'Light background']]
        .map(([k, l]) => '<label><input type="color" data-col="' + k + '" value="' + esc(cur[k]) + '">' + esc(l) + '</label>').join('') + '</div>';
    const p = ctx.modal('App appearance', html, [{ id: 'reset', label: 'Reset to default' }, { id: 'close', label: 'Done', primary: true }]);
    setTimeout(() => {
      const box = document.querySelector('.scrim .modal'); if (!box) return;
      let colors = Object.assign({}, cur);
      const apply = () => { ctx.prefs.appColors = colors; ctx.savePrefs(); NL.applyAppColors(colors, ctx.prefs.appTheme || 'dark'); };
      box.addEventListener('input', e => { const k = e.target.dataset.col; if (!k) return; colors = Object.assign({}, colors, { id: 'custom', [k]: e.target.value }); box.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false')); apply(); });
      box.addEventListener('click', e => {
        const pb = e.target.closest('[data-preset]');
        if (pb) {
          colors = Object.assign({}, NL.appPresets.find(x => x.id === pb.dataset.preset));
          box.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', String(b === pb)));
          box.querySelectorAll('[data-col]').forEach(i => { i.value = colors[i.dataset.col]; });
          apply();
        }
        const mb = e.target.closest('[data-mode]');
        if (mb) { ctx.prefs.appTheme = mb.dataset.mode; ctx.savePrefs(); ctx.applyAppTheme(); box.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b === mb))); }
      });
    }, 0);
    const r = await p;
    if (r.id === 'reset') { delete ctx.prefs.appColors; ctx.savePrefs(); NL.applyAppColors(null); ctx.applyAppTheme(); ctx.toast('App colours reset'); }
  };
});
