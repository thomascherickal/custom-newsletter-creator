/* Custom Newsletter Creator - the six themes as one-tap swatches, in the header and on the sign-in screen. */
window.NL = window.NL || {};
NL.ui = NL.ui || {};
NL.ext = NL.ext || [];

NL.ui.themeStrip = function () {
  const now = document.documentElement.dataset.look;
  return NL.appThemes.map(t => '<button type="button" class="swatch" data-act="pickTheme" data-v="' + t.id + '" data-look="' + t.id + '" title="' + t.name + ' theme" aria-label="' + t.name + ' theme" aria-pressed="' + (t.id === now) + '"></button>').join('');
};
NL.ui.syncThemeStrips = function () {
  const now = document.documentElement.dataset.look;
  document.querySelectorAll('.swatch').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === now)));
};
NL.ext.push(function (ctx) { ctx.A.pickTheme = el => ctx.A.setAppTheme(el.dataset.v); });
