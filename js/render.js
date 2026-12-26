/* Custom Newsletter Creator - newsletter renderer.
   Builds email-safe, table-based HTML with inline styles. Supports light, dark and
   auto (prefers-color-scheme) modes, six layouts and optional in-preview editing. */
window.NL = window.NL || {};

NL.esc = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
};

NL.unesc = function (s) {
  return String(s == null ? '' : s).replace(/&(amp|lt|gt|quot|#39);/g, function (m, k) {
    return { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[k];
  });
};

/* Colours go straight into style attributes, so only plain hex colours are accepted.
   Anything else (for example a crafted project file) falls back to the palette. */
NL.safeColor = function (v) {
  const x = String(v == null ? '' : v).trim();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(x) ? x : '';
};

/* Links in the email may only be web or mail links. javascript:, data: and the like become ''. */
NL.safeUrl = function (u) {
  const x = String(u == null ? '' : u).trim();
  if (/^\{\{\s*[a-z_.]+\s*\}\}$/i.test(x)) return x; /* Kit tags such as {{ unsubscribe_url }} */
  if (!x || /[\u0000-\u001f\u007f\s]/.test(x)) return '';
  return /^(https?:\/\/[^\s/?#]+\.[^\s]*|mailto:[^\s]+@[^\s]+)$/i.test(x) ? x : '';
};

/* Adds utm_source, utm_medium and utm_campaign to web links when link tracking is on in stage 3.
   Links that already carry utm_ parameters are left alone, so a sponsor's own tags win. */
NL.trackUrl = function (u, state) {
  const t = state && state.delivery && state.delivery.utm;
  if (!t || !t.on || !/^https?:\/\//i.test(u || '')) return u;
  try {
    const x = new URL(u);
    if (Array.from(x.searchParams.keys()).some(k => /^utm_/i.test(k))) return u;
    const m = state.meta || {};
    x.searchParams.set('utm_source', String(t.source || 'newsletter').trim() || 'newsletter');
    x.searchParams.set('utm_medium', String(t.medium || 'email').trim() || 'email');
    x.searchParams.set('utm_campaign', String(t.campaign || '').trim() || NL.slug(m.name) + '-issue-' + (m.issue || 1));
    return x.href;
  } catch (e) { return u; }
};

NL.palette = function (state, variant) {
  const p = NL.palettes.find(x => x.id === state.theme.palette) || NL.palettes[0];
  const c = Object.assign({}, p[variant]), st = state.style || {}, ok = NL.safeColor;
  if (ok(st.accentOverride)) c.accent = ok(st.accentOverride);
  const active = state.theme.mode === 'dark' ? 'dark' : 'light';
  if (variant === active) {
    if (ok(st.bgOverride)) c.bg = ok(st.bgOverride);
    if (ok(st.surfaceOverride)) c.surface = ok(st.surfaceOverride);
    if (ok(st.textOverride)) c.text = ok(st.textOverride);
  }
  return c;
};

NL.font = function (id) { return (NL.fonts.find(f => f.id === id) || NL.fonts[0]).stack; };

/* Tiny Markdown subset: **bold**, *italic*, [text](https://url), "- " lists, blank-line paragraphs.
   Links are set aside first, so a * or ** inside an address can never break the link. */
NL.inlineMd = function (escaped, linkColor, linkFn) {
  const emph = t => t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  const links = [];
  let s = String(escaped).replace(/\u0000/g, '').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, t, u) {
    const href = linkFn ? NL.esc(linkFn(NL.unesc(u))) : u;
    links.push('<a class="x-ac" href="' + href + '" style="color:' + linkColor + ';text-decoration:underline;">' + emph(t) + '</a>');
    return '\u0000' + (links.length - 1) + '\u0000';
  });
  return emph(s).replace(/\u0000(\d+)\u0000/g, (m, i) => links[+i]);
};

NL.md = function (text, c, size, font, lh, linkFn) {
  const blocks = String(text || '').trim().split(/\n\s*\n/);
  const pStyle = 'margin:0 0 12px;font-family:' + font + ';font-size:' + size + 'px;line-height:' + (lh || 1.6) + ';color:' + c.text + ';';
  const isLi = l => /^\s*[-*]\s+/.test(l);
  return blocks.map(function (b) {
    /* group consecutive list lines and paragraph lines inside one block */
    const groups = [];
    b.split('\n').forEach(l => {
      const kind = isLi(l) ? 'ul' : 'p', last = groups[groups.length - 1];
      if (last && last.kind === kind) last.lines.push(l); else groups.push({ kind, lines: [l] });
    });
    return groups.map(g => g.kind === 'ul'
      ? '<ul style="margin:0 0 12px;padding-left:20px;">' + g.lines.map(l =>
        '<li class="x-tx" style="' + pStyle + 'margin:0 0 6px;">' + NL.inlineMd(NL.esc(l.replace(/^\s*[-*]\s+/, '')), c.accent, linkFn) + '</li>').join('') + '</ul>'
      : '<p class="x-tx" style="' + pStyle + '">' + g.lines.map(l => NL.inlineMd(NL.esc(l), c.accent, linkFn)).join('<br>') + '</p>').join('');
  }).join('');
};

NL.render = function (state, opts) {
  opts = opts || {};
  const esc = NL.esc;
  const st = state.style, m = state.meta;
  const mode = state.theme.mode;
  const L = NL.palette(state, 'light'), D = NL.palette(state, 'dark');
  const c = mode === 'dark' ? D : L;
  const bf = NL.font(state.theme.bodyFont), hf = NL.font(state.theme.headingFont);
  const base = Number(st.baseSize) || 16, S = Number(st.spacing) || 24, R = Number(st.radius) || 0;
  const layout = state.layout;
  const W = layout === 'letter' ? Math.min(Number(st.width) || 600, 580) : (Number(st.width) || 640);
  const kitLiquid = state.delivery.method === 'kit' && state.kit && state.kit.liquid && !opts.editable && !opts.preview;
  const showImg = st.showImages !== false;
  const LH = Number(st.lineHeight) || 1.6;
  const shadow = st.imageShadow ? 'box-shadow:0 8px 24px rgba(0,0,0,.18);' : '';
  /* In the app preview, swap the hosted Digital Futurist logo for the bundled copy so it shows offline and inside claude.ai */
  const src = u => (opts.assetBase && u === NL.DF_LOGO) ? opts.assetBase + 'icons/df-logo.jpg' : u;
  /* Every link is checked (web or mail only) and, when link tracking is on, gets UTM tags. */
  const track = u => NL.trackUrl(u, state), link = u => { const x = NL.safeUrl(u); return x ? track(x) : ''; };

  const ed = p => opts.editable ? ' data-edit="' + p + '" contenteditable="true" spellcheck="true"' : '';
  const body = (text, p, size) => opts.editable
    ? '<div class="x-tx"' + ed(p) + ' style="white-space:pre-wrap;margin:0 0 12px;font-family:' + bf + ';font-size:' + (size || base) + 'px;line-height:' + LH + ';color:' + c.text + ';">' + esc(text) + '</div>'
    : NL.md(text, c, size || base, bf, LH, track);
  const h = (tag, text, p, size, extra) => '<' + tag + ' class="x-tx"' + ed(p) + ' style="margin:0 0 8px;font-family:' + hf + ';font-size:' + size + 'px;line-height:1.2;font-weight:700;color:' + c.text + ';' + (extra || '') + '">' + esc(text) + '</' + tag + '>';
  const img = (im, w, r) => (showImg && im && im.src)
    ? '<img src="' + esc(src(im.src)) + '" alt="' + esc(im.alt || '') + '" width="' + w + '" style="display:block;width:100%;max-width:' + w + 'px;height:auto;border:0;border-radius:' + (r == null ? R : r) + 'px;margin:0 0 12px;' + shadow + '">'
      + (im.credit ? '<div class="x-mu" style="font-family:' + bf + ';font-size:12px;color:' + c.muted + ';margin:-6px 0 12px;">' + esc(im.credit) + '</div>' : '')
    : '';
  const button = (s) => {
    const to = link(s.link);
    if (!to) return '';
    const label = esc(s.linkLabel || 'Read more');
    const href = esc(to);
    if (st.buttonStyle === 'text') return '<p style="margin:0 0 12px;"><a class="x-ac" href="' + href + '" style="font-family:' + bf + ';font-size:' + base + 'px;color:' + c.accent + ';font-weight:700;text-decoration:none;">' + label + ' &rarr;</a></p>';
    const filled = st.buttonStyle !== 'outline';
    return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 14px;"><tr><td class="' + (filled ? 'x-acb' : 'x-bd') + '" style="mso-padding-alt:10px 18px;border-radius:' + Math.min(R, 24) + 'px;' + (filled ? 'background:' + c.accent + ';' : 'border:2px solid ' + c.accent + ';') + '">'
      + '<a class="' + (filled ? 'x-acb' : 'x-ac') + '" href="' + href + '" style="display:inline-block;padding:10px 18px;font-family:' + bf + ';font-size:' + (base - 1) + 'px;font-weight:700;text-decoration:none;color:' + (filled ? c.onAccent : c.accent) + ';">' + label + '</a></td></tr></table>';
  };
  const rule = '<div class="x-acb" style="height:3px;width:48px;background:' + c.accent + ';margin:0 0 14px;font-size:0;line-height:0;">&nbsp;</div>';

  const topics = state.topics.map((t, i) => ({ t, i })).filter(x => x.t.include !== false);
  const subsOf = (t, i) => t.subs.map((s, j) => ({ s, j, p: 'topics.' + i + '.subs.' + j })).filter(x => x.s.include !== false);

  /* ---------- Masthead ---------- */
  const align = st.headerAlign === 'left' ? 'left' : 'center';
  const readTime = Math.max(1, Math.round(NL.wordCount(state) / 230));
  const metaLine = st.showMeta !== false ? [m.issue ? 'Issue ' + esc(m.issue) : '', m.date ? esc(NL.fmtDate(m.date)) : '', m.author ? esc(m.author) : '', st.showReadTime !== false ? readTime + ' min read' : ''].filter(Boolean).join(' &middot; ') : '';
  const lg = state.logo, hasLogo = !!(lg && lg.src), LS = Number(st.logoSize) || 96, place = st.logoPlace || 'above';
  const logoImg = hasLogo ? '<img src="' + esc(src(lg.src)) + '" alt="' + esc(lg.alt || m.name) + '" width="' + LS + '" style="display:' + (place === 'beside' ? 'block' : 'inline-block') + ';width:' + LS + 'px;max-width:100%;height:auto;border:0;border-radius:' + Math.min(R, 12) + 'px;">' : '';
  const onBand = layout === 'spotlight' || st.mastheadStyle === 'band';
  const tc = onBand ? c.onAccent : c.text, mc = onBand ? c.onAccent : c.muted, tcls = onBand ? 'x-acb' : 'x-tx', mcls = onBand ? 'x-acb' : 'x-mu';
  const nameSize = Math.round(base * (layout === 'letter' ? 1.8 : 2.4));
  const nameDiv = (place === 'only' && hasLogo) ? '' : '<div class="' + tcls + '"' + ed('meta.name') + ' style="font-family:' + hf + ';font-size:' + nameSize + 'px;line-height:1.05;font-weight:700;color:' + tc + ';">' + esc(m.name) + '</div>';
  const tagDiv = m.tagline ? '<div class="' + mcls + '"' + ed('meta.tagline') + ' style="font-family:' + bf + ';font-size:' + base + 'px;color:' + mc + ';' + (onBand ? 'opacity:.85;' : '') + 'margin-top:8px;">' + esc(m.tagline) + '</div>' : '';
  const metaDiv = metaLine ? '<div class="' + mcls + '" style="font-family:' + bf + ';font-size:13px;color:' + mc + ';' + (onBand ? 'opacity:.8;' : '') + 'margin:' + (onBand ? '10px 0 0' : '0 0 10px') + ';">' + metaLine + '</div>' : '';
  let brand;
  if (hasLogo && place === 'beside') {
    brand = '<table role="presentation" cellpadding="0" cellspacing="0"' + (align === 'center' ? ' align="center" style="margin:0 auto;"' : '') + '><tr><td valign="middle" style="padding-right:16px;">' + logoImg + '</td><td valign="middle" style="text-align:left;">' + nameDiv + tagDiv + '</td></tr></table>';
  } else {
    brand = (hasLogo ? '<div style="margin:0 0 ' + (place === 'only' ? 4 : 14) + 'px;">' + logoImg + '</div>' : '') + nameDiv + tagDiv;
  }
  let masthead;
  if (onBand) {
    masthead = '<tr><td class="x-acb" style="background:' + c.accent + ';padding:' + (S + 8) + 'px ' + S + 'px;text-align:' + align + ';border-radius:' + R + 'px ' + R + 'px 0 0;">' + brand + metaDiv + '</td></tr>';
  } else {
    const bar = '<div class="x-acb" style="height:3px;width:64px;background:' + c.accent + ';margin:16px ' + (align === 'center' ? 'auto' : '0') + ' 0;font-size:0;line-height:0;">&nbsp;</div>';
    masthead = st.mastheadStyle === 'boxed'
      ? '<tr><td style="padding:' + S + 'px ' + S + 'px ' + Math.round(S / 2) + 'px;"><table role="presentation" width="100%" class="x-bd" style="border:1px solid ' + c.accent + ';border-radius:' + R + 'px;"><tr><td style="padding:' + S + 'px;text-align:' + align + ';">' + metaDiv + brand + '</td></tr></table></td></tr>'
      : '<tr><td style="padding:' + S + 'px ' + S + 'px ' + Math.round(S / 2) + 'px;text-align:' + align + ';">' + metaDiv + brand + bar + '</td></tr>';
  }

  /* ---------- Body pieces ---------- */
  let html = '';
  const sp = NL.sponsorFor(state);
  const spRow = sp ? NL.sponsorBlock(sp, state, { c, bf, hf, base, S, R, W, LH, esc, src, showImg }) : '';
  const spPlace = (state.sponsorCfg && state.sponsorCfg.placement) || 'middle';
  const cta = state.cta, ctaUrl = cta ? link(cta.url) : '';
  const ctaRow = (cta && cta.on && (cta.title || cta.body) && !(sp && cta.onlyWithoutSponsor)) ? '<tr><td style="padding:' + S + 'px ' + S + 'px 0;"><table role="presentation" width="100%" class="x-bd" style="border:2px solid ' + c.accent + ';border-radius:' + R + 'px;"><tr><td style="padding:' + Math.max(16, Math.round(S * 0.75)) + 'px;text-align:center;">'
    + (cta.title ? h('h2', cta.title, 'cta.title', Math.round(base * 1.3)) : '')
    + (cta.body ? body(cta.body, 'cta.body') : '')
    + (ctaUrl ? '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:6px auto 0;"><tr><td class="x-acb" style="mso-padding-alt:11px 22px;border-radius:' + Math.min(R, 24) + 'px;background:' + c.accent + ';"><a class="x-acb" href="' + esc(ctaUrl) + '" style="display:inline-block;padding:11px 22px;font-family:' + bf + ';font-size:' + base + 'px;font-weight:700;text-decoration:none;color:' + c.onAccent + ';">' + esc(cta.label || 'Learn more') + '</a></td></tr></table>' : '')
    + '</td></tr></table></td></tr>' : '';
  if (state.hero && state.hero.src && showImg) html += '<tr><td style="padding:' + Math.round(S / 2) + 'px ' + S + 'px 0;">' + img(state.hero, W - S * 2) + '</td></tr>';
  if (m.greetingOn) {
    const who = kitLiquid ? '{{ subscriber.first_name | default: "there" }}' : esc(opts.previewName || 'there');
    html += '<tr><td style="padding:' + Math.round(S / 2) + 'px ' + S + 'px 0;"><p class="x-tx" style="margin:0;font-family:' + bf + ';font-size:' + (base + 1) + 'px;line-height:1.6;color:' + c.text + ';"><span' + ed('meta.greeting') + '>' + esc(m.greeting || 'Hi') + '</span> ' + who + ',</p></td></tr>';
  }
  if (m.intro) html += '<tr><td style="padding:' + Math.round(S / 2) + 'px ' + S + 'px 0;">' + body(m.intro, 'meta.intro', base + 1) + '</td></tr>';
  if (cta && cta.position === 'top') html += ctaRow;
  if (spPlace === 'top') html += spRow;
  if (st.showToc !== false && topics.length > 1 && layout !== 'letter') {
    html += '<tr><td style="padding:' + Math.round(S / 2) + 'px ' + S + 'px 0;"><table role="presentation" width="100%" class="x-bd" style="border-top:1px solid ' + c.border + ';border-bottom:1px solid ' + c.border + ';"><tr><td style="padding:14px 0;">'
      + '<div class="x-ac" style="font-family:' + bf + ';font-size:13px;font-weight:700;color:' + c.accent + ';margin-bottom:6px;">In this issue</div>'
      + topics.map(x => '<div class="x-tx" style="font-family:' + bf + ';font-size:' + (base - 1) + 'px;line-height:1.7;color:' + c.text + ';">&bull; ' + esc(x.t.title) + ' <span class="x-mu" style="color:' + c.muted + ';">(' + subsOf(x.t, x.i).length + ')</span></div>').join('')
      + '</td></tr></table></td></tr>';
  }

  const hs = st.headingStyle || 'rule';
  const tTitle = (t, i, size) => {
    const n = topics.findIndex(x => x.i === i) + 1;
    if (hs === 'pill') return '<div style="margin:0 0 12px;"><span class="x-acb"' + ed('topics.' + i + '.title') + ' style="display:inline-block;padding:5px 14px;border-radius:999px;background:' + c.accent + ';color:' + c.onAccent + ';font-family:' + hf + ';font-size:' + Math.round(size * 0.62) + 'px;font-weight:700;letter-spacing:.02em;">' + esc(t.title) + '</span></div>';
    if (hs === 'numbered') return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr><td valign="middle" class="x-ac" style="padding-right:12px;font-family:' + hf + ';font-size:' + size + 'px;font-weight:700;color:' + c.accent + ';line-height:1;">' + n + '.</td><td valign="middle">' + h('h2', t.title, 'topics.' + i + '.title', size, 'margin:0;') + '</td></tr></table>';
    if (hs === 'plain') return h('h2', t.title, 'topics.' + i + '.title', size, 'margin:0 0 12px;');
    if (hs === 'underline') return '<div class="x-bd" style="border-bottom:2px solid ' + c.accent + ';margin:0 0 14px;padding-bottom:6px;">' + h('h2', t.title, 'topics.' + i + '.title', size, 'margin:0;') + '</div>';
    return h('h2', t.title, 'topics.' + i + '.title', size) + rule;
  };
  const dv = st.divider || 'line';
  const divRow = n => (n === 1 ? '<!--nl-mid-->' : '') + (n === 0 || dv === 'none' ? '' : '<tr><td style="padding:' + S + 'px ' + S + 'px 0;text-align:center;">'
    + (dv === 'dots' ? '<span class="x-mu" style="font-family:' + bf + ';font-size:18px;letter-spacing:.6em;color:' + c.muted + ';">&bull;&bull;&bull;</span>'
      : dv === 'accent' ? '<div class="x-acb" style="height:4px;width:80px;margin:0 auto;background:' + c.accent + ';border-radius:2px;font-size:0;line-height:0;">&nbsp;</div>'
        : '<div class="x-bd" style="border-top:1px solid ' + c.border + ';font-size:0;line-height:0;">&nbsp;</div>') + '</td></tr>');
  const topicHead = (t, i, size) => tTitle(t, i, size || Math.round(base * 1.5))
    + img(t.image, W - S * 2)
    + (t.intro ? '<div class="x-mu"' + ed('topics.' + i + '.intro') + ' style="font-family:' + bf + ';font-size:' + base + 'px;line-height:' + LH + ';font-style:italic;color:' + c.muted + ';margin:0 0 14px;">' + esc(t.intro) + '</div>' : '');
  const subBlock = (x, size) => img(x.s.image, W - S * 2) + h('h3', x.s.title, x.p + '.title', size || Math.round(base * 1.15)) + body(x.s.body, x.p + '.body') + button(x.s);

  if (layout === 'classic') {
    topics.forEach((x, n) => {
      html += divRow(n) + '<tr><td style="padding:' + S + 'px ' + S + 'px 0;">' + topicHead(x.t, x.i) + subsOf(x.t, x.i).map(y => '<div style="margin:0 0 ' + Math.round(S * 0.6) + 'px;">' + subBlock(y) + '</div>').join('') + '</td></tr>';
    });
  } else if (layout === 'magazine') {
    topics.forEach((x, n) => {
      if (n === 0) {
        html += '<tr><td style="padding:' + S + 'px ' + S + 'px 0;">' + topicHead(x.t, x.i, Math.round(base * 1.9)) + subsOf(x.t, x.i).map(y => subBlock(y, Math.round(base * 1.25))).join('') + '</td></tr><!--nl-mid-->';
      }
    });
    const rest = topics.slice(1);
    for (let k = 0; k < rest.length; k += 2) {
      const cell = x => x ? '<td class="nl-col" width="50%" valign="top" style="width:50%;padding:0 ' + Math.round(S / 2) + 'px;">'
        + tTitle(x.t, x.i, Math.round(base * 1.25)) + img(x.t.image, Math.round(W / 2))
        + subsOf(x.t, x.i).map(y => h('h3', y.s.title, y.p + '.title', base + 1) + body(y.s.body, y.p + '.body', base - 1) + button(y.s)).join('') + '</td>' : '<td class="nl-col" width="50%"></td>';
      html += '<tr><td style="padding:' + S + 'px ' + Math.round(S / 2) + 'px 0;"><table role="presentation" width="100%" class="x-bd" style="border-top:1px solid ' + c.border + ';padding-top:' + Math.round(S / 2) + 'px;"><tr>' + cell(rest[k]) + cell(rest[k + 1]) + '</tr></table></td></tr>';
    }
  } else if (layout === 'cards') {
    topics.forEach((x, n) => {
      html += divRow(n) + '<tr><td style="padding:' + S + 'px ' + S + 'px 0;">' + topicHead(x.t, x.i)
        + subsOf(x.t, x.i).map(y => '<table role="presentation" width="100%" class="x-sf x-bd" style="background:' + c.surface + ';border:1px solid ' + c.border + ';border-radius:' + R + 'px;margin:0 0 ' + Math.round(S / 2) + 'px;"><tr><td style="padding:' + Math.max(16, Math.round(S * 0.75)) + 'px;">' + subBlock(y) + '</td></tr></table>').join('')
        + '</td></tr>';
    });
  } else if (layout === 'digest') {
    topics.forEach((x, n) => {
      html += divRow(n) + '<tr><td style="padding:' + S + 'px ' + S + 'px 0;">'
        + '<div class="x-ac"' + ed('topics.' + x.i + '.title') + ' style="font-family:' + hf + ';font-size:' + (base + 2) + 'px;font-weight:700;color:' + c.accent + ';margin:0 0 6px;">' + esc(x.t.title) + '</div>'
        + subsOf(x.t, x.i).map(y => {
          const thumb = showImg && y.s.image && y.s.image.src ? '<td width="88" valign="top" style="padding:0 14px 0 0;"><img src="' + esc(src(y.s.image.src)) + '" alt="' + esc(y.s.image.alt || '') + '" width="88" style="display:block;width:88px;height:auto;border-radius:' + Math.min(R, 10) + 'px;"></td>' : '';
          return '<table role="presentation" width="100%" class="x-bd" style="border-bottom:1px solid ' + c.border + ';"><tr>' + thumb + '<td valign="top" style="padding:12px 0 4px;">'
            + h('h3', y.s.title, y.p + '.title', base + 1, 'margin:0 0 4px;') + body(y.s.body, y.p + '.body', base - 1) + button(y.s) + '</td></tr></table>';
        }).join('')
        + '</td></tr>';
    });
  } else if (layout === 'spotlight') {
    topics.forEach((x, n0) => {
      html += divRow(n0) + '<tr><td style="padding:' + S + 'px ' + S + 'px 0;">' + tTitle(x.t, x.i, Math.round(base * 1.5))
        + (x.t.intro ? '<div class="x-mu"' + ed('topics.' + x.i + '.intro') + ' style="font-family:' + bf + ';font-size:' + base + 'px;font-style:italic;color:' + c.muted + ';margin:0 0 14px;">' + esc(x.t.intro) + '</div>' : '');
      const im = x.t.image;
      subsOf(x.t, x.i).forEach((y, n) => {
        const pic = (y.s.image && y.s.image.src) ? y.s.image : (n === 0 ? im : null);
        if (showImg && pic && pic.src) {
          const pc = '<td class="nl-col" width="40%" valign="top" style="width:40%;padding:0 ' + (n % 2 ? '0 0 12px' : '12px 0 0') + ';">' + '<img src="' + esc(src(pic.src)) + '" alt="' + esc(pic.alt || '') + '" width="' + Math.round(W * 0.38) + '" style="display:block;width:100%;height:auto;border-radius:' + R + 'px;margin:0 0 12px;"></td>';
          const tc = '<td class="nl-col" valign="top" style="padding:0;">' + h('h3', y.s.title, y.p + '.title', Math.round(base * 1.2)) + body(y.s.body, y.p + '.body') + button(y.s) + '</td>';
          html += '<table role="presentation" width="100%" style="margin:0 0 ' + Math.round(S * 0.6) + 'px;"><tr>' + (n % 2 ? tc + pc : pc + tc) + '</tr></table>';
        } else {
          html += '<div style="margin:0 0 ' + Math.round(S * 0.6) + 'px;">' + h('h3', y.s.title, y.p + '.title', Math.round(base * 1.2)) + body(y.s.body, y.p + '.body') + button(y.s) + '</div>';
        }
      });
      html += '</td></tr>';
    });
  } else { /* letter */
    topics.forEach((x, n) => {
      html += divRow(n) + '<tr><td style="padding:' + Math.round(S * 0.8) + 'px ' + S + 'px 0;">' + h('h2', x.t.title, 'topics.' + x.i + '.title', Math.round(base * 1.2))
        + (x.t.intro ? '<div class="x-mu"' + ed('topics.' + x.i + '.intro') + ' style="font-family:' + bf + ';font-size:' + base + 'px;font-style:italic;color:' + c.muted + ';margin:0 0 10px;">' + esc(x.t.intro) + '</div>' : '')
        + subsOf(x.t, x.i).map(y => '<div class="x-tx"' + ed(y.p + '.title') + ' style="font-family:' + bf + ';font-size:' + base + 'px;font-weight:700;color:' + c.text + ';margin:0 0 2px;">' + esc(y.s.title) + '</div>' + body(y.s.body, y.p + '.body') + button(y.s)).join('')
        + '</td></tr>';
    });
    if (m.author && !(st.showSignoff && (m.signoff || m.signature))) html += '<tr><td style="padding:' + Math.round(S / 2) + 'px ' + S + 'px 0;"><p class="x-tx" style="font-family:' + bf + ';font-size:' + base + 'px;font-style:italic;color:' + c.text + ';margin:0;">- ' + esc(m.author) + '</p></td></tr>';
  }

  if (spPlace === 'middle') html = html.indexOf('<!--nl-mid-->') >= 0 ? html.replace('<!--nl-mid-->', spRow) : html + spRow;
  html = html.replace(/<!--nl-mid-->/g, '');
  if (spPlace === 'bottom') html += spRow;
  if (cta && cta.position !== 'top') html += ctaRow;
  if (st.showSignoff && (m.signoff || m.signature)) html += '<tr><td style="padding:' + S + 'px ' + S + 'px 0;"><p class="x-tx" style="margin:0;font-family:' + bf + ';font-size:' + (base + 1) + 'px;line-height:' + LH + ';color:' + c.text + ';"><span' + ed('meta.signoff') + '>' + esc(m.signoff || '') + '</span><br><strong' + ed('meta.signature') + ' style="font-family:' + hf + ';">' + esc(m.signature || '') + '</strong></p></td></tr>';

  /* ---------- Footer ---------- */
  const social = (state.social || []).filter(x => x && /^https?:\/\//.test(x.url || ''));
  const unsub = kitLiquid ? '{{ unsubscribe_url }}' : (NL.safeUrl(m.unsubscribeUrl) || '#');
  const webUrl = NL.safeUrl(m.webUrl), subUrl = NL.safeUrl(m.subscribeUrl);
  const addr = m.address ? esc(m.address) : (kitLiquid ? '{{ address }}' : '');
  const fa = st.footerAlign === 'left' ? 'left' : 'center';
  const pills = st.socialStyle === 'pills';
  const socialHtml = social.length ? '<div style="font-family:' + bf + ';font-size:13px;line-height:' + (pills ? '1' : '2') + ';margin:0 0 ' + (pills ? 12 : 8) + 'px;">' + social.map(x => pills
    ? '<a class="x-ac x-bd" href="' + esc(x.url) + '" style="display:inline-block;margin:0 4px 8px 0;padding:6px 12px;border:1px solid ' + c.border + ';border-radius:999px;color:' + c.accent + ';text-decoration:none;font-weight:700;">' + esc(x.label || x.url) + '</a>'
    : '<a class="x-ac" href="' + esc(x.url) + '" style="color:' + c.accent + ';text-decoration:none;font-weight:700;">' + esc(x.label || x.url) + '</a>').join(pills ? '' : ' &nbsp;&middot;&nbsp; ') + '</div>' : '';
  const fwd = st.forwardLine ? '<div class="x-mu" style="font-family:' + bf + ';font-size:13px;color:' + c.muted + ';margin:0 0 10px;">Enjoyed this issue? Forward it to a friend.' + (subUrl ? ' Was this forwarded to you? <a class="x-ac" href="' + esc(subUrl) + '" style="color:' + c.accent + ';text-decoration:underline;">Subscribe here</a>.' : '') + '</div>' : '';
  const footer = '<tr><td style="padding:' + S + 'px ' + S + 'px ' + S + 'px;text-align:' + fa + ';">'
    + '<table role="presentation" width="100%" class="x-bd" style="border-top:1px solid ' + c.border + ';"><tr><td style="padding-top:' + Math.round(S * 0.75) + 'px;text-align:' + fa + ';">' + fwd + socialHtml
    + (m.footer ? '<div class="x-mu"' + ed('meta.footer') + ' style="font-family:' + bf + ';font-size:13px;line-height:1.6;color:' + c.muted + ';margin:0 0 8px;">' + esc(m.footer) + '</div>' : '')
    + (addr ? '<div class="x-mu" style="font-family:' + bf + ';font-size:12px;color:' + c.muted + ';margin:0 0 8px;">' + addr + '</div>' : '')
    + '<div style="font-family:' + bf + ';font-size:13px;">'
    + (webUrl ? '<a class="x-ac" href="' + esc(webUrl) + '" style="color:' + c.accent + ';text-decoration:underline;">View in browser</a> &nbsp;&middot;&nbsp; ' : '')
    + '<a class="x-ac" href="' + esc(unsub) + '" style="color:' + c.accent + ';text-decoration:underline;">Unsubscribe</a></div>'
    + '</td></tr></table></td></tr>';

  /* ---------- Document ---------- */
  const container = layout === 'cards' ? 'background:' + c.bg + ';' : 'background:' + c.surface + ';border:1px solid ' + c.border + ';border-radius:' + R + 'px;';
  const containerCls = layout === 'cards' ? 'x-bg' : 'x-sf x-bd';
  const darkCss = mode === 'auto' ? '@media (prefers-color-scheme: dark){'
    + '.x-bg{background-color:' + D.bg + '!important}.x-sf{background-color:' + D.surface + '!important}'
    + '.x-tx{color:' + D.text + '!important}.x-mu{color:' + D.muted + '!important}.x-bd{border-color:' + D.border + '!important}'
    + '.x-ac{color:' + D.accent + '!important}.x-acb{background-color:' + D.accent + '!important;color:' + D.onAccent + '!important}}' : '';
  const editCss = opts.editable ? '[data-edit]{outline:1px dashed transparent;outline-offset:3px;border-radius:3px;cursor:text}[data-edit]:hover{outline-color:' + c.accent + '}[data-edit]:focus{outline:2px solid ' + c.accent + '}' : '';

  const pre = String(m.preheader || '').trim();
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">'
    + '<meta name="color-scheme" content="' + (mode === 'auto' ? 'light dark' : mode) + '"><meta name="supported-color-schemes" content="' + (mode === 'auto' ? 'light dark' : mode) + '">'
    + '<title>' + esc(m.subject || m.name) + '</title><style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}img{-ms-interpolation-mode:bicubic}table{border-collapse:collapse}'
    + 'a{word-break:break-word}@media (max-width:620px){.nl-wrap{width:100%!important}.nl-col{display:block!important;width:100%!important;padding:0 0 12px!important}}' + darkCss + editCss + '</style></head>'
    + '<body class="x-bg" style="margin:0;padding:0;background:' + c.bg + ';">'
    /* The preheader is followed by invisible filler, so inboxes do not run on into the body text after it. */
    + (pre ? '<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:transparent;">' + esc(pre) + '&#847;&zwnj;&nbsp;'.repeat(60) + '</div>' : '')
    + '<div role="article" aria-roledescription="email" aria-label="' + esc(m.subject || m.name) + '" lang="en">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="x-bg" style="background:' + c.bg + ';"><tr><td align="center" style="padding:' + Math.round(S * 0.75) + 'px 10px;">'
    + '<table role="presentation" class="nl-wrap ' + containerCls + '" width="' + W + '" cellpadding="0" cellspacing="0" style="width:' + W + 'px;max-width:100%;' + container + '">'
    + masthead + html + footer
    + '</table></td></tr></table></div></body></html>';
};

NL.wordCount = function (state) {
  let t = (state.meta.intro || '') + ' ' + (state.cta && state.cta.on ? (state.cta.title || '') + ' ' + (state.cta.body || '') : '');
  state.topics.filter(x => x.include !== false).forEach(x => { t += ' ' + x.title + ' ' + (x.intro || ''); x.subs.filter(y => y.include !== false).forEach(y => { t += ' ' + y.title + ' ' + y.body; }); });
  return (t.match(/[A-Za-z0-9\u00C0-\uFFFF']+/g) || []).length;
};

NL.fmtDate = function (iso) {
  try { const d = new Date(iso + 'T00:00:00'); if (isNaN(d)) return iso; return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); }
  catch (e) { return iso; }
};

/* Shared by the Markdown and plain-text versions: checked, tracked links, and the footer lines
   (postal address, web version, unsubscribe) that email laws expect in every version of an issue. */
NL.textLink = function (u, state) { const x = NL.safeUrl(u); return x ? NL.trackUrl(x, state) : ''; };
NL.mdLinks = function (text, state) {
  return String(text || '').replace(/\]\((https?:\/\/[^\s)]+)\)/g, (m, u) => '](' + (NL.textLink(u, state) || u) + ')');
};
NL.footerLines = function (state, md) {
  const m = state.meta, out = [], web = NL.safeUrl(m.webUrl), unsub = NL.safeUrl(m.unsubscribeUrl);
  if (m.address) out.push(m.address);
  if (web) out.push(md ? '[View in browser](' + web + ')' : 'View in browser: ' + web);
  if (unsub) out.push(md ? '[Unsubscribe](' + unsub + ')' : 'Unsubscribe: ' + unsub);
  return out;
};

NL.toMarkdown = function (state) {
  const m = state.meta, out = [], L = u => NL.textLink(u, state), body = t => NL.mdLinks(t, state);
  out.push('# ' + m.name);
  if (m.tagline) out.push('_' + m.tagline + '_');
  out.push([m.issue ? 'Issue ' + m.issue : '', m.date ? NL.fmtDate(m.date) : ''].filter(Boolean).join(' - '));
  if (state.hero && state.hero.src && !state.hero.src.startsWith('data:')) out.push('![' + (state.hero.alt || '') + '](' + state.hero.src + ')');
  if (m.intro) out.push(body(m.intro));
  state.topics.filter(t => t.include !== false).forEach(t => {
    out.push('## ' + t.title);
    if (t.intro) out.push('_' + t.intro + '_');
    t.subs.filter(s => s.include !== false).forEach(s => {
      out.push('### ' + s.title);
      if (s.body) out.push(body(s.body));
      if (L(s.link)) out.push('[' + (s.linkLabel || 'Read more') + '](' + L(s.link) + ')');
    });
  });
  NL.sponsorText(state, true).forEach(x => out.push(x));
  if (state.cta && state.cta.on && state.cta.title && !(NL.sponsorFor(state) && state.cta.onlyWithoutSponsor)) { out.push('## ' + state.cta.title); if (state.cta.body) out.push(body(state.cta.body)); if (L(state.cta.url)) out.push('[' + (state.cta.label || 'Learn more') + '](' + L(state.cta.url) + ')'); }
  out.push('---');
  if (m.footer) out.push(m.footer);
  const soc = (state.social || []).filter(x => x && NL.safeUrl(x.url));
  if (soc.length) out.push(soc.map(x => '[' + (x.label || x.url) + '](' + x.url + ')').join(' - '));
  NL.footerLines(state, true).forEach(x => out.push(x));
  return out.filter(x => x !== '').join('\n\n') + '\n';
};

NL.toText = function (state) {
  const m = state.meta, out = [], L = u => NL.textLink(u, state);
  const strip = s => NL.mdLinks(s, state).replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
  out.push(m.name.toUpperCase());
  if (m.tagline) out.push(m.tagline);
  out.push([m.issue ? 'Issue ' + m.issue : '', m.date ? NL.fmtDate(m.date) : ''].filter(Boolean).join(' - '));
  if (m.greetingOn) out.push((m.greeting || 'Hi') + ' there,');
  if (m.intro) out.push(strip(m.intro));
  state.topics.filter(t => t.include !== false).forEach(t => {
    out.push('== ' + t.title + ' ==');
    if (t.intro) out.push(strip(t.intro));
    t.subs.filter(s => s.include !== false).forEach(s => {
      out.push('-- ' + s.title);
      if (s.body) out.push(strip(s.body));
      if (L(s.link)) out.push((s.linkLabel || 'Read more') + ': ' + L(s.link));
    });
  });
  NL.sponsorText(state, false).forEach(x => out.push(x));
  if (state.cta && state.cta.on && state.cta.title && !(NL.sponsorFor(state) && state.cta.onlyWithoutSponsor)) { out.push('== ' + state.cta.title + ' =='); if (state.cta.body) out.push(strip(state.cta.body)); if (L(state.cta.url)) out.push((state.cta.label || 'Learn more') + ': ' + L(state.cta.url)); }
  out.push('----');
  if (m.footer) out.push(m.footer);
  (state.social || []).filter(x => x && NL.safeUrl(x.url)).forEach(x => out.push((x.label || 'Link') + ': ' + x.url));
  NL.footerLines(state, false).forEach(x => out.push(x));
  return out.filter(Boolean).join('\n\n') + '\n';
};

/* ---------------- Sponsors: one per day ---------------- */
NL.sponsorFor = function (state, date) {
  const d = date || state.meta.date;
  return (state.sponsors || []).find(s => (s.dates || []).includes(d)) || null;
};

/* Tasteful sponsor block. Looks: card (default), minimal, banner. Always labelled as sponsored when disclose is on. */
NL.sponsorBlock = function (sp, state, k) {
  const { c, bf, hf, base, S, R, W, LH, esc, src, showImg } = k;
  const cfg = state.sponsorCfg || {};
  const look = cfg.look || 'card';
  const okUrl = u => /^https?:\/\//.test(NL.safeUrl(u));
  const track = u => NL.trackUrl(NL.safeUrl(u), state);
  const cardBg = state.layout === 'cards' ? c.surface : c.bg;
  const label = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr>'
    + '<td class="x-mu" style="font-family:' + bf + ';font-size:12px;font-weight:700;color:' + c.muted + ';">' + esc(cfg.label || 'Today\'s sponsor') + '</td>'
    + (cfg.disclose !== false ? '<td align="right" class="x-mu" style="font-family:' + bf + ';font-size:12px;color:' + c.muted + ';">Sponsored</td>' : '') + '</tr></table>';
  const logo = showImg && sp.logo && sp.logo.src ? '<img src="' + esc(src(sp.logo.src)) + '" alt="' + esc(sp.logo.alt || sp.name + ' logo') + '" width="44" style="display:block;width:44px;height:auto;border-radius:8px;border:0;">' : '';
  const brand = '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr>' + (logo ? '<td valign="middle" style="padding-right:12px;">' + logo + '</td>' : '')
    + '<td valign="middle"><div class="x-tx" style="font-family:' + hf + ';font-size:' + (base + 2) + 'px;font-weight:700;color:' + c.text + ';line-height:1.2;">' + esc(sp.name) + '</div>'
    + (sp.tagline ? '<div class="x-mu" style="font-family:' + bf + ';font-size:13px;color:' + c.muted + ';margin-top:2px;">' + esc(sp.tagline) + '</div>' : '') + '</td></tr></table>';
  const pimg = w => showImg && sp.productImage && sp.productImage.src ? '<img src="' + esc(src(sp.productImage.src)) + '" alt="' + esc(sp.productImage.alt || sp.productName || sp.name) + '" width="' + w + '" style="display:block;width:100%;max-width:' + w + 'px;height:auto;border:0;border-radius:' + Math.min(R, 14) + 'px;margin:0 0 12px;">' : '';
  const pname = sp.productName ? '<div class="x-tx" style="font-family:' + hf + ';font-size:' + (base + 1) + 'px;font-weight:700;color:' + c.text + ';margin:0 0 6px;">' + esc(sp.productName) + '</div>' : '';
  const content = sp.content ? NL.md(sp.content, c, base - 1, bf, LH, track) : '';
  const cta = okUrl(sp.ctaUrl) ? (look === 'minimal'
    ? '<p style="margin:0 0 10px;"><a class="x-ac" href="' + esc(track(sp.ctaUrl)) + '" style="font-family:' + bf + ';font-size:' + base + 'px;font-weight:700;color:' + c.accent + ';text-decoration:none;">' + esc(sp.ctaLabel || 'Learn more') + ' &rarr;</a></p>'
    : '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 12px;"><tr><td class="x-acb" style="mso-padding-alt:10px 20px;border-radius:' + Math.min(R, 24) + 'px;background:' + c.accent + ';"><a class="x-acb" href="' + esc(track(sp.ctaUrl)) + '" style="display:inline-block;padding:10px 20px;font-family:' + bf + ';font-size:' + (base - 1) + 'px;font-weight:700;text-decoration:none;color:' + c.onAccent + ';">' + esc(sp.ctaLabel || 'Learn more') + '</a></td></tr></table>') : '';
  const links = cfg.showLinks !== false ? (sp.links || []).filter(x => okUrl(x.url)) : [];
  const socials = cfg.showSocial !== false ? (sp.social || []).filter(x => okUrl(x.url)) : [];
  const linkLine = links.length ? '<div style="font-family:' + bf + ';font-size:13px;margin:0 0 6px;">' + links.map(x => '<a class="x-ac" href="' + esc(track(x.url)) + '" style="color:' + c.accent + ';text-decoration:underline;">' + esc(x.label || x.url) + '</a>').join(' &nbsp;&middot;&nbsp; ') + '</div>' : '';
  const socialLine = socials.length ? '<div class="x-mu" style="font-family:' + bf + ';font-size:12px;color:' + c.muted + ';">Follow ' + esc(sp.name) + ': ' + socials.map(x => '<a class="x-ac" href="' + esc(NL.safeUrl(x.url)) + '" style="color:' + c.accent + ';text-decoration:none;">' + esc(x.label || x.url) + '</a>').join(' &middot; ') + '</div>' : '';
  const pad = Math.max(16, Math.round(S * 0.75));
  let inner;
  if (look === 'banner' && showImg && sp.productImage && sp.productImage.src) {
    inner = label + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="nl-col" width="40%" valign="top" style="width:40%;padding:0 16px 0 0;">' + pimg(Math.round(W * 0.36)) + '</td><td class="nl-col" valign="top">' + brand + pname + content + cta + linkLine + socialLine + '</td></tr></table>';
  } else {
    inner = label + brand + pimg(W - S * 2 - pad * 2) + pname + content + cta + linkLine + socialLine;
  }
  if (look === 'minimal') {
    return '<tr><td style="padding:' + S + 'px ' + S + 'px 0;"><table role="presentation" width="100%" class="x-bd" style="border-top:1px solid ' + c.border + ';border-bottom:1px solid ' + c.border + ';"><tr><td style="padding:' + Math.round(pad * 0.8) + 'px 0;">' + inner + '</td></tr></table></td></tr>';
  }
  const border = look === 'banner' ? '2px solid ' + c.accent : '1px solid ' + c.border;
  return '<tr><td style="padding:' + S + 'px ' + S + 'px 0;"><table role="presentation" width="100%" class="' + (state.layout === 'cards' ? 'x-sf' : 'x-bg') + ' x-bd" style="background:' + cardBg + ';border:' + border + ';border-radius:' + R + 'px;"><tr><td style="padding:' + pad + 'px;">' + inner + '</td></tr></table></td></tr>';
};

NL.sponsorText = function (state, md) {
  const sp = NL.sponsorFor(state); if (!sp) return [];
  const cfg = state.sponsorCfg || {}, out = [];
  out.push(md ? '## ' + (cfg.label || "Today's sponsor") + ': ' + sp.name + ' (sponsored)' : '== ' + (cfg.label || "Today's sponsor") + ': ' + sp.name + ' (sponsored) ==');
  if (sp.tagline) out.push(sp.tagline);
  if (sp.productName) out.push(md ? '**' + sp.productName + '**' : sp.productName);
  const L = u => NL.textLink(u, state), cta = L(sp.ctaUrl);
  if (sp.content) out.push(NL.mdLinks(sp.content, state));
  if (cta) out.push(md ? '[' + (sp.ctaLabel || 'Learn more') + '](' + cta + ')' : (sp.ctaLabel || 'Learn more') + ': ' + cta);
  (sp.links || []).map(x => ({ label: x.label, url: L(x.url) })).concat((sp.social || []).map(x => ({ label: x.label, url: NL.safeUrl(x.url) }))).filter(x => x.url).forEach(x => out.push(md ? '- [' + (x.label || x.url) + '](' + x.url + ')' : (x.label || 'Link') + ': ' + x.url));
  return out;
};
