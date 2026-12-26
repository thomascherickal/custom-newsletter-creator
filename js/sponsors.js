/* Custom Newsletter Creator - Stage 4: sponsors.
   A roster of sponsors (links, product, socials, content, CTA) and a calendar that allows
   exactly one sponsor per day. The issue date picks the sponsor shown in that issue. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];
NL.ui = NL.ui || {};

/* Days booked by more than one sponsor. The calendar never allows this, but an older or imported
   file can carry it, and then only the first sponsor would ever be shown. */
NL.sponsorClashes = function (state) {
  const seen = {}, out = [];
  (state.sponsors || []).forEach(s => (s.dates || []).forEach(d => { if (seen[d] && seen[d] !== s && !out.includes(d)) out.push(d); seen[d] = seen[d] || s; }));
  return out.sort();
};

NL.ext.push(function (ctx) {
  const esc = NL.esc, A = ctx.A;
  let openId = null, calStart = null, bookFor = null;
  /* Local calendar dates. toISOString() would give the UTC date, which shifts every day back by one east of UTC. */
  const iso = d => NL.localDate(d);
  const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const dayName = s => new Date(s + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short' });
  const dayNum = s => new Date(s + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const who = date => (ctx.state.sponsors || []).find(s => (s.dates || []).includes(date));

  function book(sp, date) {
    const other = who(date);
    if (other && other !== sp) { ctx.toast(other.name + ' is already booked on ' + NL.fmtDate(date) + '. One sponsor per day.', true); return false; }
    if (!sp.dates.includes(date)) sp.dates.push(date);
    sp.dates.sort(); return true;
  }

  const linkRows = (i, key, label) => {
    const arr = ctx.state.sponsors[i][key] || [];
    return '<div class="stack" style="gap:6px">' + arr.map((x, k) => '<div class="row"><input type="text" aria-label="' + label + ' label" placeholder="Label" data-bind="sponsors.' + i + '.' + key + '.' + k + '.label" value="' + esc(x.label) + '" style="flex:1 1 120px">'
      + '<input type="url" aria-label="' + label + ' URL" placeholder="https://" data-bind="sponsors.' + i + '.' + key + '.' + k + '.url" value="' + esc(x.url) + '" style="flex:2 1 180px">'
      + '<button class="btn sm icon ghost" data-act="spDelLink" data-i="' + i + '" data-key="' + key + '" data-k="' + k + '" aria-label="Remove ' + esc(label.toLowerCase() + ' ' + (x.label || k + 1)) + '">&times;</button></div>').join('') + '</div>';
  };

  NL.ui.sponsors = function () {
    const st = ctx.state, cfg = st.sponsorCfg, sps = st.sponsors;
    if (!calStart) calStart = st.meta.date || iso(new Date());
    const todays = NL.sponsorFor(st);
    if (bookFor == null && sps[0]) bookFor = sps[0].id;

    const roster = sps.map((sp, i) => {
      const open = openId ? openId === sp.id : i === 0;
      const next = (sp.dates || []).filter(d => d >= iso(new Date())).slice(0, 3);
      return '<details class="card sp-card topic" style="border-left-color:var(--gold)"' + (open ? ' open' : '') + ' data-spid="' + esc(sp.id) + '"><summary><h3>' + esc(sp.name || 'New sponsor') + '</h3>'
        + (sp.sample ? '<span class="badge wait">Sample</span>' : '') + '<span class="small muted">' + (sp.dates || []).length + ' days booked' + (next.length ? ', next ' + next.map(dayNum).join(', ') : '') + '</span></summary>'
        + '<div style="margin-top:12px"><div class="fields">'
        + ctx.field('Sponsor name', 'sponsors.' + i + '.name', 'text') + ctx.field('Tagline', 'sponsors.' + i + '.tagline', 'text') + ctx.field('Product name', 'sponsors.' + i + '.productName', 'text') + '</div>'
        + ctx.field('What to say (their content, 30 to 80 words works best)', 'sponsors.' + i + '.content', 'textarea', 'rows="3"')
        + '<div class="fields">' + ctx.field('Button text', 'sponsors.' + i + '.ctaLabel', 'text') + ctx.field('Button link', 'sponsors.' + i + '.ctaUrl', 'url') + '</div>'
        + '<div class="slots">' + ctx.imgSlot('sponsors.' + i + '.logo', 'Sponsor logo', true) + ctx.imgSlot('sponsors.' + i + '.productImage', 'Product image', true) + '</div>'
        + '<h3 style="margin:14px 0 6px;font-size:16px">Links</h3>' + linkRows(i, 'links', 'Link')
        + '<button class="btn sm" data-act="spAddLink" data-i="' + i + '" data-key="links" style="margin-top:6px">Add link</button>'
        + '<h3 style="margin:14px 0 6px;font-size:16px">Socials</h3>' + linkRows(i, 'social', 'Social')
        + '<div class="row" style="margin-top:6px"><select data-spsocial="' + i + '" aria-label="Social platform" style="width:auto;flex:1 1 160px">' + NL.socialPlatforms.map((p, k) => '<option value="' + k + '">' + esc(p.name) + '</option>').join('') + '</select><button class="btn sm" data-act="spAddSocial" data-i="' + i + '">Add social</button></div>'
        + '<h3 style="margin:14px 0 6px;font-size:16px">Booked days</h3><div class="chips">' + ((sp.dates || []).length ? sp.dates.map(d => '<button class="chip" data-act="spUnbook" data-i="' + i + '" data-d="' + esc(d) + '" title="Remove this day" aria-label="Remove ' + esc(NL.fmtDate(d)) + ' from ' + esc(sp.name) + '">' + esc(dayName(d) + ' ' + dayNum(d)) + ' &times;</button>').join('') : '<span class="small muted">No days yet. Pick days in the calendar.</span>') + '</div>'
        + '<div class="row"><input type="date" id="spDate' + i + '" aria-label="Book a day for ' + esc(sp.name) + '" style="width:auto"><button class="btn sm" data-act="spBook" data-i="' + i + '">Book this day</button><span class="spacer"></span>'
        + '<button class="btn sm ghost" data-act="spDup" data-i="' + i + '">Duplicate</button><button class="btn sm ghost" data-act="spDel" data-i="' + i + '">Delete sponsor</button></div></div></details>';
    }).join('');

    const days = Array.from({ length: 14 }, (_, k) => addDays(calStart, k));
    const clashes = NL.sponsorClashes(st);
    const clashNote = clashes.length ? '<p class="small" role="alert" style="margin:0 0 10px"><span class="badge no">Double-booked</span> ' + esc(clashes.slice(0, 5).map(NL.fmtDate).join(', ')) + (clashes.length > 5 ? ' ...' : '')
      + ' each have more than one sponsor. Only one can appear. <button class="btn sm" data-act="spFixClash">Keep the first sponsor on each day</button></p>' : '';
    const cal = '<div class="cal">' + days.map(d => { const s = who(d); return '<button class="day' + (s ? ' booked' : '') + (d === st.meta.date ? ' issue' : '') + '" data-act="calDay" data-d="' + d + '" aria-label="' + esc(NL.fmtDate(d) + (s ? ', ' + s.name : ', open')) + '"><b>' + esc(dayName(d)) + '</b>' + esc(dayNum(d)) + '<span>' + esc(s ? s.name : 'Open') + '</span></button>'; }).join('') + '</div>';

    return ctx.head(4, 'Add your sponsors with their product, links, socials, content and call to action. Book one sponsor per day; each issue shows the sponsor booked for its date.')
      + '<div class="grid2"><div class="stack">' + (roster || '<section class="card"><p class="muted">No sponsors yet.</p></section>')
      + '<button class="btn pri" data-act="spAdd">Add a sponsor</button>'
      + (sps.some(s => s.sample) ? '<p class="small muted">Northwind Notes and Larkspur Labs are sample sponsors. Replace or delete them.</p>' : '') + '</div>'
      + '<div class="stack"><section class="card"><h2>Calendar</h2><p class="hint">One sponsor per day. Tap an open day to book the sponsor chosen below; tap a booked day to free it. The glowing day is this issue\'s date.</p>'
      + '<div class="row" style="margin-bottom:10px"><label class="small muted" for="bookFor">Book for</label><select id="bookFor" style="width:auto;flex:1 1 160px">' + sps.map(s => '<option value="' + esc(s.id) + '"' + (s.id === bookFor ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select>'
      + '<button class="btn sm" data-act="calShift" data-n="-14" aria-label="Previous two weeks">&larr;</button><button class="btn sm" data-act="calShift" data-n="14" aria-label="Next two weeks">&rarr;</button></div>' + clashNote + cal
      + '<div class="row" style="margin-top:10px"><button class="btn sm mag" data-act="calAuto"' + (sps.length ? '' : ' disabled') + '>Fill open days in rotation</button><button class="btn sm ghost" data-act="calClear">Free these 14 days</button></div></section>'
      + '<section class="card"><h2>This issue</h2><p class="hint">Issue date decides the sponsor. Change it here or in stage 1.</p>'
      + '<div class="fields">' + ctx.field('Issue date', 'meta.date', 'date', 'data-rerender') + '</div>'
      + (todays ? '<p>Sponsor for this issue: <b>' + esc(todays.name) + '</b></p><iframe class="mini-frame" id="spPreview" title="Sponsor block preview" sandbox="allow-same-origin"></iframe>'
        : '<p class="muted">No sponsor booked for this date.' + (st.cta.on && st.cta.onlyWithoutSponsor ? ' Your "' + esc(st.cta.title || 'call to action') + '" block shows instead.' : '') + '</p>')
      + '</section><section class="card"><h2>How it looks</h2><p class="hint">Kept calm and clearly labelled, so it reads as a recommendation, not an ad blast.</p>'
      + '<div class="row" style="margin-bottom:10px"><span class="small muted">Style</span>' + ctx.seg('spLook', [['card', 'Card'], ['minimal', 'Minimal'], ['banner', 'Image beside text']], cfg.look) + '</div>'
      + '<div class="row" style="margin-bottom:10px"><span class="small muted">Place</span>' + ctx.seg('spPlace', [['top', 'After intro'], ['middle', 'After first topic'], ['bottom', 'Before sign-off']], cfg.placement) + '</div>'
      + ctx.field('Label', 'sponsorCfg.label', 'text')
      + '<label class="check"><input type="checkbox" data-bind="sponsorCfg.disclose" data-type="bool" data-rerender' + (cfg.disclose !== false ? ' checked' : '') + '><span class="small">Show "Sponsored" (advertising rules in most countries require it)</span></label><br>'
      + '<label class="check"><input type="checkbox" data-bind="sponsorCfg.showLinks" data-type="bool" data-rerender' + (cfg.showLinks !== false ? ' checked' : '') + '><span class="small">Show sponsor links</span></label><br>'
      + '<label class="check"><input type="checkbox" data-bind="sponsorCfg.showSocial" data-type="bool" data-rerender' + (cfg.showSocial !== false ? ' checked' : '') + '><span class="small">Show sponsor socials</span></label><br>'
      + '<label class="check"><input type="checkbox" data-bind="cta.onlyWithoutSponsor" data-type="bool" data-rerender' + (st.cta.onlyWithoutSponsor ? ' checked' : '') + '><span class="small">On days without a sponsor, show my "' + esc(st.cta.title || 'call to action') + '" block (stage 2) instead</span></label><br>'
      + '<label class="check"><input type="checkbox" data-bind="sponsorCfg.skip" data-type="bool" data-rerender' + (cfg.skip ? ' checked' : '') + '><span class="small">This newsletter has no sponsors (mark stage done)</span></label></section></div></div>';
  };

  NL.ui.afterSponsors = function () {
    const f = document.getElementById('spPreview'); const st = ctx.state; const sp = NL.sponsorFor(st);
    if (!f || !sp) return;
    const mode = st.theme.mode === 'dark' ? 'dark' : 'light';
    const c = NL.palette(st, mode), bf = NL.font(st.theme.bodyFont), hf = NL.font(st.theme.headingFont);
    const base = Number(st.style.baseSize) || 16, S = 16, R = Number(st.style.radius) || 0, W = 560;
    const assetBase = (() => { try { return new URL('./', location.href).href; } catch (e) { return ''; } })();
    const src = u => u === NL.DF_LOGO ? assetBase + 'icons/df-logo.jpg' : u;
    const row = NL.sponsorBlock(sp, st, { c, bf, hf, base, S, R, W, LH: Number(st.style.lineHeight) || 1.6, esc, src, showImg: st.style.showImages !== false });
    f.srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;background:' + c.surface + '}table{border-collapse:collapse}</style></head><body><table role="presentation" width="100%" style="max-width:' + W + 'px;margin:0 auto;">' + row + '</table></body></html>';
    f.onload = () => { try { const d = f.contentDocument; d.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); }); f.style.height = Math.min(640, d.body.scrollHeight + 20) + 'px'; } catch (e) { /* ignore */ } };
  };

  document.addEventListener('change', e => { if (e.target.id === 'bookFor') bookFor = e.target.value; });
  document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.spid && d.open) openId = d.dataset.spid; }, true);

  const S = () => ctx.state;
  A.spAdd = () => { const sp = { id: NL.uid(), name: 'New sponsor', tagline: '', logo: null, productName: '', productImage: null, content: '', ctaLabel: 'Learn more', ctaUrl: '', links: [], social: [], dates: [] }; S().sponsors.push(sp); openId = sp.id; bookFor = sp.id; ctx.save(); ctx.renderStage(); };
  A.spDup = el => { const c = JSON.parse(JSON.stringify(S().sponsors[+el.dataset.i])); c.id = NL.uid(); c.name += ' (copy)'; c.dates = []; c.sample = false; S().sponsors.push(c); openId = c.id; ctx.save(); ctx.renderStage(); };
  A.spDel = async el => {
    const sp = S().sponsors[+el.dataset.i];
    const r = await ctx.modal('Delete ' + sp.name + '?', '<p>Their ' + (sp.dates || []).length + ' booked days become open again.</p>', [{ id: 'cancel', label: 'Keep' }, { id: 'ok', label: 'Delete', primary: true }]);
    if (r.id === 'ok') { S().sponsors.splice(+el.dataset.i, 1); ctx.save(); ctx.renderStage(); }
  };
  A.spAddLink = el => { S().sponsors[+el.dataset.i][el.dataset.key].push({ label: '', url: 'https://' }); ctx.save(); ctx.renderStage(); };
  A.spAddSocial = el => { const i = +el.dataset.i, sel = document.querySelector('[data-spsocial="' + i + '"]'), p = NL.socialPlatforms[+(sel ? sel.value : 0)]; S().sponsors[i].social.push({ label: p.name, url: p.url }); ctx.save(); ctx.renderStage(); };
  A.spDelLink = el => { S().sponsors[+el.dataset.i][el.dataset.key].splice(+el.dataset.k, 1); ctx.save(); ctx.renderStage(); };
  A.spBook = el => {
    const i = +el.dataset.i, v = (document.getElementById('spDate' + i) || {}).value;
    if (!v) { ctx.toast('Pick a date first.'); return; }
    if (book(S().sponsors[i], v)) { ctx.save(); ctx.renderStage(); ctx.toast('Booked for ' + NL.fmtDate(v)); }
  };
  A.spUnbook = el => { const sp = S().sponsors[+el.dataset.i]; sp.dates = sp.dates.filter(d => d !== el.dataset.d); ctx.save(); ctx.renderStage(); };
  A.calDay = el => {
    const d = el.dataset.d, cur = who(d);
    if (cur) { cur.dates = cur.dates.filter(x => x !== d); ctx.save(); ctx.renderStage(); ctx.toast(NL.fmtDate(d) + ' is open again'); return; }
    const sp = S().sponsors.find(s => s.id === bookFor) || S().sponsors[0];
    if (!sp) { ctx.toast('Add a sponsor first.'); return; }
    if (book(sp, d)) { ctx.save(); ctx.renderStage(); }
  };
  A.spFixClash = () => {
    const taken = new Set(); let n = 0;
    S().sponsors.forEach(s => { s.dates = (s.dates || []).filter(d => { if (taken.has(d)) { n++; return false; } taken.add(d); return true; }); });
    ctx.save(); ctx.renderStage(); ctx.toast(n + (n === 1 ? ' extra booking' : ' extra bookings') + ' removed. Each day now has one sponsor.');
  };
  A.calShift = el => { calStart = addDays(calStart, +el.dataset.n); ctx.renderStage(); };
  A.calAuto = () => {
    const sps = S().sponsors; if (!sps.length) return;
    let k = 0, n = 0;
    for (let i = 0; i < 14; i++) { const d = addDays(calStart, i); if (who(d)) continue; book(sps[k % sps.length], d); k++; n++; }
    ctx.save(); ctx.renderStage(); ctx.toast(n ? n + ' open days filled, rotating through ' + sps.length + ' sponsors' : 'No open days in this view');
  };
  A.calClear = async () => {
    const r = await ctx.modal('Free these 14 days?', '<p>All bookings from ' + NL.fmtDate(calStart) + ' to ' + NL.fmtDate(addDays(calStart, 13)) + ' are removed.</p>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Free days', primary: true }]);
    if (r.id !== 'ok') return;
    const set = new Set(Array.from({ length: 14 }, (_, i) => addDays(calStart, i)));
    S().sponsors.forEach(s => { s.dates = s.dates.filter(d => !set.has(d)); }); ctx.save(); ctx.renderStage();
  };
  A.spLook = el => { S().sponsorCfg.look = el.dataset.v; ctx.save(); ctx.renderStage(); };
  A.spPlace = el => { S().sponsorCfg.placement = el.dataset.v; ctx.save(); ctx.syncPressed('spPlace', 'v', el.dataset.v); };
});
