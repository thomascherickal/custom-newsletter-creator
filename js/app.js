/* Custom Newsletter Creator - application logic (six-stage workflow) */
(function () {
  'use strict';
  const PREF = 'cnc-prefs-v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = NL.esc, uid = NL.uid;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };
  const STAGES = [
    { n: 1, t: 'Topics, theme and images', s: 'Choose what and how it looks' },
    { n: 2, t: 'Sections', s: 'Subdivide and pick what to include' },
    { n: 3, t: 'Layout, sending and list', s: 'Structure, channel and readers' },
    { n: 4, t: 'Sponsor', s: 'One sponsor per day' },
    { n: 5, t: 'Live preview', s: 'Adjust and edit in the window' },
    { n: 6, t: 'Finalize and ship', s: 'Kit, AI automation or export' }
  ];
  const LAST = STAGES.length;

  /* ---------------- State ---------------- */
  function merge(def, saved) {
    if (Array.isArray(def) || def === null || typeof def !== 'object') return saved === undefined ? def : saved;
    const out = Object.assign({}, def);
    if (saved && typeof saved === 'object') Object.keys(saved).forEach(k => { out[k] = merge(def[k], saved[k]); });
    return out;
  }
  /* Lists saved before permission tracking get a status for every reader. */
  function withConsent(st) {
    st.subscribers.forEach(x => { if (!x.consent) { x.consent = st.delivery.consent ? 'confirmed' : 'unknown'; x.source = x.source || 'Added before permission tracking'; } });
    return st;
  }
  function blankState() {
    const s = NL.sampleState();
    s.meta = Object.assign(s.meta, { name: 'My Newsletter', tagline: '', author: '', intro: '', subject: '', preheader: '', fromName: '', footer: 'You are receiving this because you subscribed.', unsubscribeUrl: '' });
    s.topics = []; s.subscribers = []; s.history = []; s.logo = null; s.social = [];
    s.cta = Object.assign(s.cta, { on: false, title: '', body: '', label: '', url: '' });
    return s;
  }
  let state = NL.sampleState();
  let prefs = (() => { try { return JSON.parse(store.get(PREF)) || {}; } catch (e) { return {}; } })();
  const undoStack = [], redoStack = [];
  let restoring = false;
  function snapshot() {
    if (restoring) return;
    const j = JSON.stringify(state, (k, v) => k === 'stage' || k === 'apiKey' ? undefined : v);
    if (undoStack[undoStack.length - 1] === j) return;
    undoStack.push(j); if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0; syncUndo();
  }
  function restore(j) {
    restoring = true;
    const stage = state.stage;
    state = JSON.parse(j); state.stage = stage;
    renderStage(); save(); restoring = false; syncUndo();
  }
  function undo() { if (undoStack.length < 2) return; redoStack.push(undoStack.pop()); restore(undoStack[undoStack.length - 1]); toast('Undone'); }
  function redo() { if (!redoStack.length) return; const j = redoStack.pop(); undoStack.push(j); restore(j); toast('Redone'); }
  function syncUndo() { const u = $('#undoBtn'), r = $('#redoBtn'); if (u) u.disabled = undoStack.length < 2; if (r) r.disabled = !redoStack.length; }
  let kitTags = [];
  const assetBase = () => { try { return new URL('./', location.href).href; } catch (e) { return ''; } };
  const previewName = () => { const s = state.subscribers.find(x => x.first_name); return s ? s.first_name : 'there'; };
  let saveTimer = null, previewTimer = null, tab5 = null, filter3 = '', imgTarget = null, dirty = false, booted = false, edits = 0;
  const kitLog = [], hookLog = [];

  /* Nothing is saved until the signed-in user's own draft has been loaded, so the sample can never replace it. */
  function save() {
    if (!booted) return;
    dirty = true; edits++;
    NL.auth.touch();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
  }
  async function flush() {
    clearTimeout(saveTimer);
    if (!booted) return true;
    const at = edits, el = $('#saved');
    try {
      await NL.persist.saveStages(state);
      if (at === edits) dirty = false;
      if (el) el.textContent = 'Encrypted and saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      if (el) el.textContent = 'Not saved: ' + e.message;
      toast('Not saved. Storage may be full or blocked. Save a project file to keep your work.', true);
      return false;
    }
    snapshot(); renderRail();
    return true;
  }
  function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), state); }
  function setPath(path, val) {
    const keys = path.split('.'); const last = keys.pop();
    const obj = keys.reduce((o, k) => o[k], state);
    obj[last] = val;
  }

  /* ---------------- UI helpers ---------------- */
  function toast(msg, bad) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), bad ? 6000 : 2800);
  }
  function modal(title, html, buttons) {
    return new Promise(resolve => {
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><h2>' + esc(title) + '</h2>' + html +
        '<div class="acts">' + (buttons || [{ id: 'close', label: 'Close' }]).map(b => '<button class="btn' + (b.primary ? ' pri' : '') + '" data-mbtn="' + b.id + '">' + esc(b.label) + '</button>').join('') + '</div></div>';
      document.body.appendChild(scrim);
      const close = (id) => { scrim.remove(); document.removeEventListener('keydown', onKey); resolve({ id, el: scrim }); };
      const onKey = e => { if (e.key === 'Escape') close('cancel'); };
      document.addEventListener('keydown', onKey);
      scrim.addEventListener('click', e => {
        const b = e.target.closest('[data-mbtn]');
        if (b) { const val = { id: b.dataset.mbtn, el: scrim }; scrim._result = val; collect(scrim); close(b.dataset.mbtn); }
        else if (e.target === scrim) close('cancel');
      });
      scrim._close = close;
      const first = scrim.querySelector('input,textarea,select,button'); if (first) first.focus();
    });
  }
  function collect(scrim) { scrim._values = {}; $$('[name]', scrim).forEach(i => { scrim._values[i.name] = i.type === 'checkbox' ? i.checked : i.value; }); }
  async function ask(title, label, value, type) {
    const r = await modal(title, '<label class="field"><span>' + esc(label) + '</span><input name="v" type="' + (type || 'text') + '" value="' + esc(value || '') + '"></label>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'OK', primary: true }]);
    return r.id === 'ok' ? r.el._values.v : null;
  }
  async function copy(text, label) {
    try { await navigator.clipboard.writeText(text); toast((label || 'Text') + ' copied'); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast((label || 'Text') + ' copied'); } catch (e2) { toast('Copy was blocked by the browser. Select the text and copy it manually.', true); }
      ta.remove();
    }
  }
  NL.cap = {};
  async function download(name, mime, data) {
    if (NL.cap.downloads) {
      try { await NL.cap.downloads.save({ filename: name, data: new Blob([data], { type: mime }) }); return; }
      catch (e) { if (e && e.code === 'declined') return; /* otherwise fall through */ }
    }
    try {
      const url = URL.createObjectURL(new Blob([data], { type: mime }));
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (window.claude) toast('If nothing downloaded, use the Copy buttons instead.');
    } catch (e) { copy(data, name); }
  }
  const slug = s => String(s || 'newsletter').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'newsletter';
  const validEmail = e => /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(e);

  /* ---------------- Images ---------------- */
  /* Reads an image file, scales it down and returns a data URL.
     png=true keeps transparency (logos); SVGs are rasterised at full target width. */
  function fileToDataUrl(file, max, png) {
    if (file.size > 15 * 1024 * 1024) return Promise.reject(new Error('That image is over 15 MB. Pick a smaller file.'));
    const isSvg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Could not read that file.'));
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const w0 = im.naturalWidth || im.width || max || 600, h0 = im.naturalHeight || im.height || w0;
          const scale = isSvg ? (max || 600) / w0 : Math.min(1, (max || 1200) / w0);
          const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w0 * scale)); cv.height = Math.max(1, Math.round(h0 * scale));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          resolve(png || isSvg ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.84));
        };
        im.onerror = () => reject(new Error('That file is not an image the browser can read.'));
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function cover(title) {
    const c = NL.palette(state, state.theme.mode === 'light' ? 'light' : 'dark');
    const W = 1200, H = 560, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); let seed = hash(title + state.theme.palette);
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, c.bg); grad.addColorStop(1, c.surface);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) {
      g.beginPath(); g.globalAlpha = 0.10 + rnd() * 0.22;
      g.fillStyle = i % 2 ? c.accent : c.accent2;
      g.arc(W * (0.45 + rnd() * 0.6), H * rnd(), 60 + rnd() * 260, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 0.35; g.strokeStyle = c.accent; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { g.beginPath(); const y = 40 + i * 58; g.moveTo(W * 0.52, y); g.lineTo(W - 40, y + (rnd() - 0.5) * 80); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = c.accent; g.fillRect(64, H - 196, 90, 8);
    g.fillStyle = c.text; g.font = 'italic bold 72px "Times New Roman", Times, serif';
    const words = String(title).split(/\s+/); let line = '', lines = [];
    words.forEach(w => { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > W * 0.62 && line) { lines.push(line); line = w; } else line = t; });
    lines.push(line); lines = lines.slice(-2);
    lines.forEach((l, i) => g.fillText(l, 64, H - 120 + i * 80 - (lines.length - 1) * 80));
    g.fillStyle = c.muted; g.font = '600 24px "Open Sans", Arial, sans-serif'; g.fillText(state.meta.name, 64, H - 40);
    return cv.toDataURL('image/jpeg', 0.86);
  }
  function imgSlot(path, label, mini) {
    const v = getPath(path);
    const src = v && v.src;
    const isLogo = /(^|\.)logo$/.test(path);
    return '<div class="slot' + (mini ? ' mini' : '') + '" data-drop="' + path + '"><div class="slot-pic' + (isLogo ? ' logo-pic' : '') + '">' + (src ? '<img src="' + esc(src === NL.DF_LOGO ? 'icons/df-logo.jpg' : src) + '" alt="' + esc(v.alt || '') + '">' : '<span>Drop an image here</span>') + '</div><div>'
      + '<b>' + esc(label) + '</b>'
      + (src ? '<input type="text" aria-label="Alt text for ' + esc(label) + '" placeholder="Alt text (describe the image)" data-bind="' + path + '.alt" value="' + esc(v.alt || '') + '">' : '')
      + '<div class="row">'
      + '<button class="btn sm' + (isLogo ? ' pri' : '') + '" data-act="imgUpload" data-path="' + path + '">' + (isLogo ? 'Upload logo' : 'Upload') + '</button>'
      + '<button class="btn sm" data-act="imgUrl" data-path="' + path + '">URL</button>'
      + (isLogo ? (path === 'logo' && src !== NL.DF_LOGO ? '<button class="btn sm" data-act="dfLogo">Use Digital Futurist logo</button>' : '') :
        '<button class="btn sm" data-act="imgSearch" data-path="' + path + '" data-q="' + esc(path === 'hero' ? (state.topics[0] ? state.topics[0].title : state.meta.name) : label) + '">Search</button>'
        + '<button class="btn sm" data-act="imgCover" data-path="' + path + '" data-q="' + esc(path === 'hero' ? state.meta.name : label) + '">Generate</button>')
      + (src ? '<button class="btn sm ghost" data-act="imgRemove" data-path="' + path + '">Remove</button>' : '')
      + '</div>' + (isLogo ? '<p class="small muted" style="margin-top:6px">PNG, JPG, SVG or WebP. Transparent backgrounds are kept. For sending, a hosted https link is safest.</p>' : '') + '</div></div>';
  }

  /* ---------------- Rail + routing ---------------- */
  function stageDone(n) {
    const inc = state.topics.filter(t => t.include !== false);
    if (n === 1) return !!state.meta.name && state.topics.length > 0;
    if (n === 2) return inc.some(t => t.subs.some(s => s.include !== false && s.title));
    if (n === 3) return !!state.layout && !!state.delivery.method && (state.subscribers.length > 0 || ['export', 'ai'].includes(state.delivery.method));
    if (n === 4) return !!NL.sponsorFor(state) || !!state.sponsorCfg.skip;
    if (n === 5) return !!state.previewed;
    return state.history.length > 0;
  }
  function renderRail() {
    $('#rail').innerHTML = STAGES.map(s => '<button data-act="goto" data-n="' + s.n + '"' + (state.stage === s.n ? ' aria-current="step"' : '') + ' class="' + (stageDone(s.n) ? 'done' : '') + '"><span class="n">' + s.n + '</span><span class="t">' + esc(s.t) + '<small>' + esc(s.s) + '</small></span></button>').join('');
    $('#prevBtn').disabled = state.stage === 1;
    $('#nextBtn').textContent = state.stage === LAST ? 'Back to stage 1' : 'Next: ' + STAGES[state.stage].t;
  }
  function go(n, noHash) {
    state.stage = Math.max(1, Math.min(LAST, n));
    if (state.stage === 5) state.previewed = true;
    if (!noHash) { try { history.replaceState(null, '', '#stage-' + state.stage); } catch (e) { /* sandboxed */ } }
    renderStage(); renderRail(); save();
    window.scrollTo(0, 0);
  }

  /* ---------------- Stage 1 ---------------- */
  function s1() {
    const chosen = new Set(state.topics.map(t => t.title.toLowerCase()));
    const pal = p => '<button class="pal" data-act="setPalette" data-id="' + p.id + '" aria-pressed="' + (state.theme.palette === p.id) + '"><div class="pv">'
      + ['light', 'dark'].map(v => '<div style="background:' + p[v].bg + '"><i style="background:' + p[v].accent + '"></i><b style="background:' + p[v].text + '"></b><b style="background:' + p[v].muted + '"></b></div>').join('')
      + '</div><span>' + esc(p.name) + '</span></button>';
    const fontSel = (bind, val) => '<select data-bind="' + bind + '">' + NL.fonts.map(f => '<option value="' + f.id + '"' + (f.id === val ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select>';
    return head(1, 'Name your newsletter, pick its topics and its look, then gather images.')
      + '<section class="card"><h2>Basics</h2><p class="hint">This becomes the masthead of every issue.</p><div class="fields">'
      + field('Newsletter name', 'meta.name', 'text') + field('Tagline', 'meta.tagline', 'text') + field('Author or organisation', 'meta.author', 'text')
      + field('Issue number', 'meta.issue', 'number') + field('Issue date', 'meta.date', 'date') + '</div></section>'
      + topicPicker(chosen)
      + '<section class="card" style="margin-top:16px"><div class="row"><div><h2>Theme</h2><p class="hint" style="margin:4px 0 0">Every palette has a light and a dark version. Auto follows the reader\'s device where the email app supports it.</p></div><span class="spacer"></span>'
      + seg('setMode', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']], state.theme.mode) + '</div>'
      + '<div class="looks" role="group" aria-label="One-click looks">' + NL.looks.map(l => '<button class="btn" data-act="applyLook" data-v="' + l.id + '"><i class="theme-dot" data-look="' + l.id + '"></i>' + l.name + '</button>').join('') + '</div><p class="small muted" style="margin-top:8px">A look sets the palette, fonts, layout and details in one go. Fine-tune it below or in stage 5.</p>'
      + '<div class="pals">' + NL.palettes.map(pal).join('') + '</div>'
      + '<div class="fields" style="margin-top:14px"><label class="field"><span>Body font</span>' + fontSel('theme.bodyFont', state.theme.bodyFont) + '</label><label class="field"><span>Heading font</span>' + fontSel('theme.headingFont', state.theme.headingFont) + '</label></div></section>'
      + '<section class="card" style="margin-top:16px"><h2>Logo</h2><p class="hint">Your own logo sits at the top of every issue. Upload or drop a file, or paste a link. Size and placement are in stage 5.</p>'
      + '<div class="slots">' + imgSlot('logo', 'Newsletter logo') + '</div></section>'
      + '<section class="card" style="margin-top:16px"><div class="row"><div><h2>Images</h2><p class="hint" style="margin:4px 0 0">Upload your own, paste a link, search free Openverse images or generate a cover in your theme colours.</p></div><span class="spacer"></span><button class="btn mag" data-act="autoCovers">Generate covers for topics without one</button></div>'
      + '<div class="slots" style="margin-top:12px">' + imgSlot('hero', 'Header image') + state.topics.map((t, i) => imgSlot('topics.' + i + '.image', t.title)).join('') + '</div>'
      + '<p class="small muted" style="margin-top:10px">For sending, linked images (https URLs) are the safest. Uploaded and generated images are embedded in the file, and some inboxes such as Gmail hide embedded images.</p></section>';
  }
  /* Stage 1 topic picker: 25 collapsible categories of 20 topics, a live search across all 500,
     and a Selected summary. The search filters by hiding chips, so typing never re-renders. */
  const topicUi = { q: '', open: {} };
  const topicHit = (q, title, group) => { const hay = (title + ' ' + group).toLowerCase(); return q.split(/\s+/).filter(Boolean).every(w => hay.includes(w)); };
  function topicPicker(chosen) {
    const q = topicUi.q.trim().toLowerCase(), n = state.topics.length;
    const groups = NL.topicGroups.map(g => {
      const picked = g.topics.filter(t => chosen.has(t.toLowerCase())).length;
      const hits = q ? g.topics.filter(t => topicHit(q, t, g.name)).length : g.topics.length;
      const open = q ? hits > 0 : (g.name in topicUi.open ? topicUi.open[g.name] : picked > 0);
      return '<details class="tgroup" data-group="' + esc(g.name) + '"' + (open ? ' open' : '') + (q && !hits ? ' hidden' : '') + '><summary><span class="tg-name">' + esc(g.name) + '</span>'
        + '<span class="tg-count small muted" data-picked="' + picked + '">' + (picked ? picked + ' of ' : '') + g.topics.length + '</span></summary><div class="chips" role="group" aria-label="' + esc(g.name) + ' topics">'
        + g.topics.map(t => '<button type="button" class="chip" data-act="toggleTopic" data-title="' + esc(t) + '" data-group="' + esc(g.name) + '" aria-pressed="' + chosen.has(t.toLowerCase()) + '"' + (q && !topicHit(q, t, g.name) ? ' hidden' : '') + '>' + esc(t) + '</button>').join('')
        + '</div></details>';
    }).join('');
    return '<section class="card topic-picker" style="margin-top:16px"><div class="row"><div><h2>Topics</h2><p class="hint" style="margin:4px 0 0">' + NL.topicPresets.length + ' topics in ' + NL.topicGroups.length + ' categories. Tap a topic to add or remove it; each one arrives with 5 ready-made sections. Any subject works, so add your own too.</p></div><span class="spacer"></span>'
      + '<span class="badge" id="topicCount" aria-live="polite">' + n + ' selected</span></div>'
      + '<input type="search" id="topicFilter" value="' + esc(topicUi.q) + '" placeholder="Search ' + NL.topicPresets.length + ' topics, for example quantum, cricket or baking" aria-label="Search topics" aria-controls="topicGroups" autocomplete="off">'
      + '<p class="small muted" id="topicNone"' + (q && !NL.categories.some(c => topicHit(q, c.name, c.group)) ? '' : ' hidden') + '>No topic matches. Add it as your own topic below.</p>'
      + '<div class="tgroups" id="topicGroups">' + groups + '</div>'
      + '<div class="row"><input type="text" id="customTopic" placeholder="Your own topic, for example Chennai food walks" aria-label="Custom topic" style="flex:1 1 220px"><button class="btn pri" data-act="addTopic">Add topic</button></div>'
      + '<h3 class="chosen-h">Selected <span class="muted small">(' + n + ')</span></h3>'
      + '<ol class="chosen">' + (n ? state.topics.map((t, i) => '<li><span>' + esc(t.title) + '<br><small class="muted" style="font-weight:400">' + esc(t.subs.map(x => x.title).join(', ') || 'No sections yet') + '</small></span><small class="muted">' + t.subs.length + ' sections</small><button class="btn sm ghost" data-act="removeTopic" data-i="' + i + '" aria-label="Remove ' + esc(t.title) + '">Remove</button></li>').join('') : '<li class="muted">No topics yet. Pick at least one above.</li>') + '</ol></section>';
  }
  function filterTopics(value) {
    topicUi.q = value; const q = value.trim().toLowerCase(); let any = false;
    $$('.tgroup').forEach(d => {
      let hits = 0;
      d.querySelectorAll('.chip').forEach(b => { const on = !q || topicHit(q, b.dataset.title, b.dataset.group); b.hidden = !on; if (on) hits++; });
      d.hidden = !hits; if (hits) any = true;
      const name = d.dataset.group, picked = +d.querySelector('.tg-count').dataset.picked;
      d.open = q ? hits > 0 : (name in topicUi.open ? topicUi.open[name] : picked > 0);
    });
    const none = $('#topicNone'); if (none) none.hidden = any;
  }
  function field(label, bind, type, extra) {
    const v = getPath(bind);
    return '<label class="field"><span>' + esc(label) + '</span>' + (type === 'textarea'
      ? '<textarea data-bind="' + bind + '" ' + (extra || '') + '>' + esc(v || '') + '</textarea>'
      : '<input type="' + type + '" data-bind="' + bind + '"' + (type === 'number' ? ' data-type="number" min="1"' : '') + ' value="' + esc(v == null ? '' : v) + '" ' + (extra || '') + '>') + '</label>';
  }
  function seg(act, items, cur) {
    return '<div class="seg" role="group">' + items.map(x => '<button data-act="' + act + '" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  }
  function head(n, p, right) {
    const resetBtn = '<button class="btn sm ghost" data-act="resetAll" title="Reset all stages">Reset</button>';
    return '<div class="stage-head"><div><h1>Stage ' + n + ': ' + esc(STAGES[n - 1].t) + '</h1><p>' + esc(p) + '</p></div><div class="row" style="gap:8px">' + (right || '') + resetBtn + '</div></div>';
  }

  /* ---------------- Stage 2 ---------------- */
  function s2() {
    const tpl = '<option value="">Add a section from a template...</option>' + NL.sectionTemplates.map((t, i) => '<option value="' + i + '">' + esc(t.title) + '</option>').join('');
    const topics = state.topics.map((t, i) => {
      const n = state.topics.length;
      return '<section class="card topic' + (t.include === false ? ' off' : '') + '"><div class="topic-h">'
        + '<label class="check" title="Include this topic"><input type="checkbox" data-bind="topics.' + i + '.include" data-type="bool" data-rerender' + (t.include !== false ? ' checked' : '') + '><span class="sr">Include topic</span></label>'
        + '<input type="text" aria-label="Topic title" data-bind="topics.' + i + '.title" value="' + esc(t.title) + '">'
        + '<button class="btn sm icon" data-act="moveTopic" data-i="' + i + '" data-d="-1" aria-label="Move topic up"' + (i === 0 ? ' disabled' : '') + '>&uarr;</button>'
        + '<button class="btn sm icon" data-act="moveTopic" data-i="' + i + '" data-d="1" aria-label="Move topic down"' + (i === n - 1 ? ' disabled' : '') + '>&darr;</button>'
        + '<span class="small muted">' + NL.wordCount({ meta: {}, topics: [t] }) + ' words</span>'
        + '<button class="btn sm mag" data-act="aiTopic" data-i="' + i + '">Draft with AI</button>'
        + '<button class="btn sm ghost" data-act="removeTopic" data-i="' + i + '">Remove</button></div>'
        + '<label class="field"><span>Topic intro (optional, one line)</span><input type="text" data-bind="topics.' + i + '.intro" value="' + esc(t.intro || '') + '"></label>'
        + '<div class="subs">' + (t.subs.length ? t.subs.map((s, j) => subCard(i, j, s, t.subs.length)).join('') : '<p class="muted small">No sections yet. Add one from a template, or let AI draft them.</p>') + '</div>'
        + '<div class="add-sub"><select data-tpl="' + i + '" aria-label="Section template">' + tpl + '</select><button class="btn sm" data-act="addSub" data-i="' + i + '">Add section</button>'
        + (NL.categoryOf(t.title) ? '<button class="btn sm ghost" data-act="refillSubs" data-i="' + i + '">Add its 5 standard sections</button>' : '') + '</div></section>';
    }).join('');
    const counts = state.topics.reduce((a, t) => { if (t.include !== false) { a.t++; a.s += t.subs.filter(s => s.include !== false).length; } return a; }, { t: 0, s: 0 });
    const wc = NL.wordCount(state);
    const ctaCard = '<section class="card topic" style="border-left-color:var(--gold)"><div class="topic-h"><label class="check"><input type="checkbox" data-bind="cta.on" data-type="bool" data-rerender' + (state.cta.on ? ' checked' : '') + '><span>Sponsor or call-to-action block</span></label><span class="spacer"></span>'
      + seg('setCtaPos', [['top', 'After intro'], ['bottom', 'Before footer']], state.cta.position) + '</div>'
      + (state.cta.on ? '<div class="fields">' + field('Heading', 'cta.title', 'text') + field('Button label', 'cta.label', 'text') + field('Button link', 'cta.url', 'url') + '</div>' + field('Text', 'cta.body', 'textarea', 'rows="3"') : '<p class="small muted">Use it for a sponsor, a product launch, an event or a "reply and tell us" ask.</p>') + '</section>';
    return head(2, 'Break each topic into sections, then tick what goes into this issue. Bodies accept **bold**, *italic*, "- " bullets and [links](https://...).',
      '<div class="row"><span class="muted small">' + counts.t + ' topics, ' + counts.s + ' sections, ' + wc + ' words, about ' + Math.max(1, Math.round(wc / 230)) + ' min read</span><button class="btn mag" data-act="aiIssue">Draft whole issue with AI</button></div>')
      + '<section class="card" style="margin-bottom:16px"><h2>Editor\'s note</h2><p class="hint">A short welcome at the top of the issue.</p>' + field('', 'meta.intro', 'textarea').replace('<span></span>', '') + '</section>'
      + (topics ? '<div class="stack">' + topics + ctaCard + '</div>' : '<section class="card"><p>No topics yet. <a href="#stage-1" data-act="goto" data-n="1">Add topics in stage 1</a>.</p></section>');
  }
  function subCard(i, j, s, n) {
    const p = 'topics.' + i + '.subs.' + j;
    return '<div class="sub' + (s.include === false ? ' off' : '') + '"><div class="sub-h">'
      + '<label class="check"><input type="checkbox" data-bind="' + p + '.include" data-type="bool" data-rerender' + (s.include !== false ? ' checked' : '') + '><span class="sr">Include section</span></label>'
      + '<input type="text" aria-label="Section title" data-bind="' + p + '.title" value="' + esc(s.title) + '">'
      + '<button class="btn sm icon" data-act="moveSub" data-i="' + i + '" data-j="' + j + '" data-d="-1" aria-label="Move section up"' + (j === 0 ? ' disabled' : '') + '>&uarr;</button>'
      + '<button class="btn sm icon" data-act="moveSub" data-i="' + i + '" data-j="' + j + '" data-d="1" aria-label="Move section down"' + (j === n - 1 ? ' disabled' : '') + '>&darr;</button>'
      + '<button class="btn sm ghost" data-act="dupSub" data-i="' + i + '" data-j="' + j + '" aria-label="Duplicate section">Copy</button>'
      + '<button class="btn sm icon ghost" data-act="removeSub" data-i="' + i + '" data-j="' + j + '" aria-label="Delete section">&times;</button></div>'
      + (s.starter ? '<p class="small" style="margin:0 0 6px"><span class="badge wait">Starter text</span> <span class="muted">Replace it, or use Draft with AI on this topic.</span></p>' : '')
      + '<textarea aria-label="Section body" data-bind="' + p + '.body">' + esc(s.body) + '</textarea>'
      + '<div class="fields" style="margin-top:8px"><input type="url" aria-label="Link URL" placeholder="Link (optional) https://..." data-bind="' + p + '.link" value="' + esc(s.link || '') + '"><input type="text" aria-label="Link label" placeholder="Button label, for example Read more" data-bind="' + p + '.linkLabel" value="' + esc(s.linkLabel || '') + '"></div>'
      + '<details' + (s.image && s.image.src ? ' open' : '') + '><summary>Section image</summary><div style="margin-top:8px">' + imgSlot(p + '.image', s.title || 'Section', true) + '</div></details></div>';
  }

  /* ---------------- Stage 3 ---------------- */
  const laySvg = {
    classic: '<rect x="30" y="6" width="60" height="8" rx="2"/><rect x="20" y="20" width="80" height="22" rx="3" opacity=".5"/><rect x="20" y="48" width="50" height="5" rx="2"/><rect x="20" y="57" width="80" height="3" rx="1" opacity=".5"/><rect x="20" y="64" width="80" height="3" rx="1" opacity=".5"/><rect x="20" y="71" width="60" height="3" rx="1" opacity=".5"/>',
    magazine: '<rect x="30" y="6" width="60" height="8" rx="2"/><rect x="14" y="20" width="92" height="26" rx="3" opacity=".5"/><rect x="14" y="52" width="44" height="14" rx="2" opacity=".5"/><rect x="62" y="52" width="44" height="14" rx="2" opacity=".5"/><rect x="14" y="70" width="40" height="3" rx="1"/><rect x="62" y="70" width="40" height="3" rx="1"/>',
    cards: '<rect x="30" y="6" width="60" height="8" rx="2"/><rect x="14" y="20" width="92" height="18" rx="5" fill="none" stroke="currentColor"/><rect x="14" y="42" width="92" height="18" rx="5" fill="none" stroke="currentColor"/><rect x="14" y="64" width="92" height="18" rx="5" fill="none" stroke="currentColor"/><rect x="20" y="26" width="40" height="4" rx="1"/><rect x="20" y="48" width="40" height="4" rx="1"/><rect x="20" y="70" width="40" height="4" rx="1"/>',
    digest: '<rect x="30" y="6" width="60" height="8" rx="2"/><rect x="14" y="22" width="14" height="10" rx="2" opacity=".5"/><rect x="32" y="23" width="70" height="3" rx="1"/><rect x="32" y="29" width="50" height="2" rx="1" opacity=".5"/><rect x="14" y="40" width="14" height="10" rx="2" opacity=".5"/><rect x="32" y="41" width="70" height="3" rx="1"/><rect x="32" y="47" width="50" height="2" rx="1" opacity=".5"/><rect x="14" y="58" width="14" height="10" rx="2" opacity=".5"/><rect x="32" y="59" width="70" height="3" rx="1"/><rect x="32" y="65" width="50" height="2" rx="1" opacity=".5"/>',
    spotlight: '<rect x="8" y="4" width="104" height="22" rx="3"/><rect x="14" y="34" width="38" height="20" rx="3" opacity=".5"/><rect x="58" y="36" width="44" height="4" rx="1"/><rect x="58" y="44" width="40" height="2" rx="1" opacity=".5"/><rect x="68" y="60" width="38" height="20" rx="3" opacity=".5"/><rect x="14" y="62" width="44" height="4" rx="1"/><rect x="14" y="70" width="40" height="2" rx="1" opacity=".5"/>',
    letter: '<rect x="36" y="8" width="48" height="6" rx="2"/><rect x="30" y="24" width="60" height="2" rx="1" opacity=".6"/><rect x="30" y="30" width="60" height="2" rx="1" opacity=".6"/><rect x="30" y="36" width="52" height="2" rx="1" opacity=".6"/><rect x="30" y="46" width="30" height="3" rx="1"/><rect x="30" y="53" width="60" height="2" rx="1" opacity=".6"/><rect x="30" y="59" width="56" height="2" rx="1" opacity=".6"/><rect x="30" y="72" width="24" height="2" rx="1"/>'
  };
  function s3() {
    const subs = state.subscribers;
    const shown = subs.map((s, i) => ({ s, i })).filter(x => !filter3 || (x.s.email + ' ' + (x.s.first_name || '')).toLowerCase().includes(filter3.toLowerCase()));
    return head(3, 'Pick a layout, decide how this issue goes out, and build your email list.')
      + '<section class="card"><h2>Layout</h2><p class="hint">You can switch layouts any time in the live preview.</p><div class="lays">'
      + NL.layouts.map(l => '<button class="lay" data-act="setLayout" data-v="' + l.id + '" aria-pressed="' + (state.layout === l.id) + '"><svg viewBox="0 0 120 86" fill="currentColor" aria-hidden="true">' + laySvg[l.id] + '</svg><b>' + esc(l.name) + '</b><small>' + esc(l.desc) + '</small></button>').join('')
      + '</div></section>'
      + '<section class="card" style="margin-top:16px"><h2>How to send it</h2><p class="hint">You finish the chosen route in stage 6. You can change it later.</p><div class="meths">'
      + NL.deliveryMethods.map(m => '<button class="meth" data-act="setMethod" data-v="' + m.id + '" aria-pressed="' + (state.delivery.method === m.id) + '"><b>' + esc(m.name) + '</b><small>' + esc(m.desc) + '</small></button>').join('')
      + '</div><div class="fields" style="margin-top:14px"><label class="field"><span>Frequency</span><select data-bind="delivery.frequency">'
      + ['one-off', 'daily', 'weekly', 'fortnightly', 'monthly'].map(f => '<option' + (state.delivery.frequency === f ? ' selected' : '') + '>' + f + '</option>').join('')
      + '</select></label><label class="field"><span>Planned send time (optional)</span><input type="datetime-local" data-bind="delivery.sendAt" value="' + esc(state.delivery.sendAt) + '"></label></div></section>'
      + NL.ui.plannerCard(state) + NL.ui.listCard();
  }
  function parseEmails(text) {
    const out = []; let bad = 0;
    const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let cols = null;
    if (lines.length && /e-?mail/i.test(lines[0]) && !validEmail(lines[0].replace(/.*?([^\s,;<>"]+@[^\s,;<>"]+).*/, '$1'))) {
      cols = lines.shift().split(/[,;\t]/).map(h => h.trim().replace(/"/g, '').toLowerCase());
    }
    lines.forEach(line => {
      if (cols) {
        const cells = line.match(/("([^"]|"")*"|[^,;\t]*)(?=[,;\t]|$)/g).filter((x, k, a) => !(x === '' && k > 0 && a[k - 1] !== '')).map(c => c.replace(/^"|"$/g, '').replace(/""/g, '"').trim());
        const ei = cols.findIndex(c => /^(e-?mail|email_address|email address)$/.test(c));
        const fi = cols.findIndex(c => /^(first[_ ]?name|firstname|name)$/.test(c));
        const em = (cells[ei] || '').toLowerCase();
        if (validEmail(em)) out.push({ email: em, first_name: fi >= 0 ? (cells[fi] || '').split(' ')[0] : '' }); else bad++;
        return;
      }
      line.split(/[;]|,(?=[^,]*@)/).forEach(part => {
        const m = part.match(/([^\s,;<>"]+@[^\s,;<>"]+)/);
        if (!m) { if (part.trim()) bad++; return; }
        const em = m[1].toLowerCase();
        if (!validEmail(em)) { bad++; return; }
        let name = part.replace(m[0], '').replace(/[<>",]/g, ' ').trim().split(/\s+/)[0] || '';
        out.push({ email: em, first_name: name });
      });
    });
    return { out, bad };
  }
  function addSubscribers(list, bad) {
    const have = new Set(state.subscribers.map(s => s.email));
    let added = 0, dup = 0;
    list.forEach(s => { if (have.has(s.email)) dup++; else { have.add(s.email); state.subscribers.push(s); added++; } });
    toast(added + ' added' + (dup ? ', ' + dup + ' duplicates skipped' : '') + (bad ? ', ' + bad + ' invalid skipped' : ''));
    save(); renderStage();
  }

  /* ---------------- Stage 4 ---------------- */
  function s4() {
    const st = state.style;
    const rng = (label, bind, min, max, step, unit) => '<label class="rng"><span>' + label + '</span><output>' + esc(getPath(bind)) + unit + '</output><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" data-bind="' + bind + '" data-type="number" data-unit="' + unit + '" value="' + esc(getPath(bind)) + '"></label>';
    const styleSel = (k, opts) => '<select data-bind="style.' + k + '">' + opts.map(o => '<option value="' + o[0] + '"' + ((st[k] || opts[0][0]) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    const segS = (k, items) => '<div class="seg" role="group">' + items.map(x => '<button data-act="setStyle" data-k="' + k + '" data-v="' + x[0] + '" aria-pressed="' + ((st[k] || items[0][0]) === x[0]) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
    const sel = (bind, list, val) => '<select data-bind="' + bind + '" data-rerender>' + list.map(f => '<option value="' + f.id + '"' + (f.id === val ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select>';
    const accent = st.accentOverride || NL.palette(state, state.theme.mode === 'light' ? 'light' : 'dark').accent;
    return head(5, 'Every change redraws the newsletter instantly. Switch on text editing to type straight into the preview.')
      + '<div class="studio"><div><div class="pv-bar">' + seg('setDevice', [['desktop', 'Desktop'], ['mobile', 'Mobile']], prefs.device || 'desktop')
      + seg('setMode', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']], state.theme.mode)
      + '<label class="check"><input type="checkbox" id="editToggle"' + (prefs.edit ? ' checked' : '') + '><span>Edit text in the preview</span></label><span class="spacer"></span>'
      + '<span class="small muted">' + NL.wordCount(state) + ' words, about ' + Math.max(1, Math.round(NL.wordCount(state) / 230)) + ' min read</span><button class="btn sm" data-act="fullPreview">Open full size</button></div>'
      + '<div class="inbox" aria-label="Inbox preview"><div class="av">' + esc((state.meta.fromName || state.meta.name || 'N').charAt(0).toUpperCase()) + '</div><div class="fr">' + esc(state.meta.fromName || state.meta.name) + '</div><div class="sj">' + esc(state.meta.subject || 'Add a subject line in stage 6') + '</div><div class="ph">' + esc(state.meta.preheader || 'Add a preheader in stage 6') + '</div></div>'
      + '<div class="bed' + (prefs.device === 'mobile' ? ' mobile' : '') + '" id="bed"><iframe id="pv" title="Newsletter preview" sandbox="allow-same-origin"></iframe></div>'
      + '<p class="small muted" style="margin-top:8px">' + (prefs.edit ? 'Edit mode shows formatting marks such as ** and - so they survive. Links are disabled in the preview.' : 'Links are disabled in the preview.') + '</p></div>'
      + '<aside class="card controls" aria-label="Design controls"><h3>Palette</h3><div class="dots">'
      + NL.palettes.map(p => '<button class="dot" data-act="setPalette" data-id="' + p.id + '" aria-pressed="' + (state.theme.palette === p.id) + '" title="' + esc(p.name) + '" aria-label="' + esc(p.name) + '" style="background:linear-gradient(135deg,' + p.light.accent + ' 50%,' + p.dark.bg + ' 50%)"></button>').join('')
      + '</div><div class="row" style="margin-top:10px"><input type="color" data-bind="style.accentOverride" value="' + esc(accent) + '" aria-label="Accent colour"><span class="small muted">Accent colour</span><button class="btn sm ghost" data-act="resetAccent">Reset</button></div>'
      + '<h3>Layout and type</h3><label class="field"><span>Layout</span>' + sel('layout', NL.layouts, state.layout) + '</label>'
      + '<div class="fields"><label class="field"><span>Body font</span>' + sel('theme.bodyFont', NL.fonts, state.theme.bodyFont) + '</label><label class="field"><span>Headings</span>' + sel('theme.headingFont', NL.fonts, state.theme.headingFont) + '</label></div>'
      + rng('Text size', 'style.baseSize', 13, 21, 1, 'px') + rng('Width', 'style.width', 480, 760, 10, 'px') + rng('Corner radius', 'style.radius', 0, 28, 1, 'px') + rng('Spacing', 'style.spacing', 12, 48, 2, 'px')
      + '<h3>Logo</h3>' + (state.logo && state.logo.src
        ? rng('Logo width', 'style.logoSize', 32, 240, 4, 'px') + '<div class="row" style="margin-bottom:8px">' + seg('setLogoPlace', [['above', 'Above name'], ['beside', 'Beside'], ['only', 'Logo only']], st.logoPlace || 'above') + '</div>'
        : '<p class="small muted">No logo yet. <a href="#stage-1" data-act="goto" data-n="1">Add one in stage 1</a>.</p>')
      + '<h3>Colours</h3><div class="colors" style="margin-top:0">' + [['bgOverride', 'Background', 'bg'], ['surfaceOverride', 'Content area', 'surface'], ['textOverride', 'Text', 'text']].map(([k, l, pk]) => '<label><input type="color" data-bind="style.' + k + '" value="' + esc(st[k] || NL.palette(Object.assign({}, state, { style: Object.assign({}, st, { [k]: '' }) }), state.theme.mode === 'dark' ? 'dark' : 'light')[pk]) + '">' + l + '</label>').join('') + '</div>'
      + '<button class="btn sm ghost" data-act="resetColors" style="margin:6px 0 4px">Reset colours to palette</button>'
      + rng('Line spacing', 'style.lineHeight', 1.3, 2, 0.05, '')
      + '<h3>Structure</h3>'
      + '<label class="field"><span>Masthead</span>' + styleSel('mastheadStyle', [['plain', 'Plain with accent bar'], ['band', 'Colour band'], ['boxed', 'Framed box']]) + '</label>'
      + '<label class="field"><span>Topic headings</span>' + styleSel('headingStyle', [['rule', 'Heading with short rule'], ['underline', 'Full underline'], ['pill', 'Coloured pill label'], ['numbered', 'Numbered'], ['plain', 'Plain']]) + '</label>'
      + '<label class="field"><span>Between topics</span>' + styleSel('divider', [['line', 'Thin line'], ['dots', 'Three dots'], ['accent', 'Accent bar'], ['none', 'Nothing']]) + '</label>'
      + '<div class="row" style="margin-bottom:8px"><span class="small muted">Footer links</span>' + segS('socialStyle', [['pills', 'Pills'], ['text', 'Text']]) + '</div>'
      + '<div class="row" style="margin-bottom:8px"><span class="small muted">Footer</span>' + segS('footerAlign', [['center', 'Centre'], ['left', 'Left']]) + '</div>'
      + '<h3>Details</h3><div class="row" style="margin-bottom:8px"><span class="small muted">Header</span>' + seg('setAlign', [['center', 'Centre'], ['left', 'Left']], st.headerAlign) + '</div>'
      + '<div class="row" style="margin-bottom:8px"><span class="small muted">Links</span>' + seg('setButton', [['filled', 'Button'], ['outline', 'Outline'], ['text', 'Text']], st.buttonStyle) + '</div>'
      + ['showImages:Show images', 'imageShadow:Soft shadow on images', 'showToc:"In this issue" list', 'showMeta:Issue number, date and author', 'showReadTime:Reading time', 'showSignoff:Sign-off and signature', 'forwardLine:"Forward to a friend" line'].map(x => { const [k, l] = x.split(':'); return '<label class="check"><input type="checkbox" data-bind="style.' + k + '" data-type="bool"' + (st[k] !== false ? ' checked' : '') + '><span>' + esc(l) + '</span></label>'; }).join('<br>')
      + '<br><label class="check"><input type="checkbox" data-bind="meta.greetingOn" data-type="bool"' + (state.meta.greetingOn ? ' checked' : '') + '><span>Personal greeting ("' + esc(state.meta.greeting || 'Hi') + ' ' + esc(previewName()) + ',")</span></label>'
      + '<h3>Include</h3><div class="tree">' + state.topics.map((t, i) => '<label class="check"><input type="checkbox" data-bind="topics.' + i + '.include" data-type="bool"' + (t.include !== false ? ' checked' : '') + '><b>' + esc(t.title) + '</b></label>'
        + t.subs.map((s, j) => '<label class="check s"><input type="checkbox" data-bind="topics.' + i + '.subs.' + j + '.include" data-type="bool"' + (s.include !== false ? ' checked' : '') + '><span>' + esc(s.title) + '</span></label>').join('')).join('') + '</div>'
      + '</aside></div>';
  }
  function drawPreview() {
    const f = $('#pv'); if (!f) return;
    let y = 0; try { y = f.contentWindow.scrollY; } catch (e) { /* ignore */ }
    f.onload = () => {
      const d = f.contentDocument; if (!d) return;
      try { f.contentWindow.scrollTo(0, y); } catch (e) { /* ignore */ }
      d.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); });
      d.addEventListener('input', e => {
        const el = e.target.closest && e.target.closest('[data-edit]'); if (!el) return;
        setPath(el.dataset.edit, el.innerText.replace(/\n$/, '')); save();
      });
      d.addEventListener('paste', e => { if (!e.target.closest('[data-edit]')) return; e.preventDefault(); d.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
    };
    f.srcdoc = NL.render(state, { editable: !!prefs.edit, preview: true, assetBase: assetBase(), previewName: previewName() });
  }
  function schedulePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(drawPreview, 90); }

  /* ---------------- Stage 5 ---------------- */
  function checks() {
    const m = state.meta, d = state.delivery, list = [];
    const inc = state.topics.filter(t => t.include !== false);
    const secs = inc.reduce((a, t) => a + t.subs.filter(s => s.include !== false).length, 0);
    const push = (ok, warn, text) => list.push({ cls: ok ? '' : (warn ? 'warn' : 'bad'), text });
    push(!!m.subject, false, m.subject ? 'Subject line set (' + m.subject.length + ' characters' + (m.subject.length > 60 ? ', consider shortening' : '') + ')' : 'Add a subject line');
    push(!!m.preheader, true, m.preheader ? 'Preheader set' : 'Add a preheader, the grey preview text in inboxes');
    push(secs > 0, false, secs > 0 ? inc.length + ' topics and ' + secs + ' sections included' : 'Include at least one section (stage 2)');
    if (['kit', 'mailapp', 'webhook'].includes(d.method)) push(state.subscribers.length > 0 || d.method === 'kit', true, state.subscribers.length ? state.subscribers.length + ' subscribers on your list' : (d.method === 'kit' ? 'No local list. Kit will use the subscribers already in your account.' : 'Your email list is empty (stage 3)'));
    if (state.subscribers.length) {
      const ok = NL.lists.sendable(state).length, rest = state.subscribers.length - ok;
      push(ok > 0, false, ok ? ok + (ok === 1 ? ' reader has' : ' readers have') + ' confirmed permission' : 'Nobody on your list has confirmed permission yet (stage 3)');
      if (rest) push(false, true, rest + (rest === 1 ? ' reader' : ' readers') + ' without confirmed permission will be skipped. Ask them in stage 3.');
      const roles = state.subscribers.filter(x => x.role && x.consent === 'confirmed').length;
      if (roles) push(false, true, roles + ' role addresses (info@, sales@ and similar) are included');
    }
    push(!!m.address || (d.method === 'kit' && state.kit.liquid), true, m.address || (d.method === 'kit' && state.kit.liquid) ? 'Sender postal address present' : 'Add a postal address. Laws such as CAN-SPAM require one in every commercial email');
    const starters = state.topics.filter(t => t.include !== false).reduce((n, t) => n + t.subs.filter(x => x.include !== false && x.starter).length, 0);
    push(!starters, false, starters ? starters + (starters === 1 ? ' section still has' : ' sections still have') + ' starter text. Write them or use Draft with AI (stage 2)' : 'No starter text left');
    const spx = NL.sponsorFor(state);
    if (spx) {
      push(!spx.sample, true, spx.sample ? 'The booked sponsor "' + spx.name + '" is a sample. Replace it in stage 4' : 'Sponsor for this issue: ' + spx.name);
      push(state.sponsorCfg.disclose !== false, true, state.sponsorCfg.disclose !== false ? 'Sponsor block is labelled "Sponsored"' : 'The sponsor block is not labelled. Most ad rules require it');
      push(/^https?:\/\//.test(spx.ctaUrl || ''), false, /^https?:\/\//.test(spx.ctaUrl || '') ? 'Sponsor button has a link' : 'The sponsor button has no link (stage 4)');
    }
    const unsubOk = (d.method === 'kit' && state.kit.liquid) || !!m.unsubscribeUrl;
    push(unsubOk, d.method === 'export' || d.method === 'ai', unsubOk ? 'Unsubscribe link present' : 'Add an unsubscribe link, required by most email laws');
    const spam = (m.subject || '').match(/\b(free|act now|urgent|winner|guarantee[d]?|risk[- ]free|click here|limited time|cash|100%)\b|!!+|\${2,}/i);
    if (m.subject) push(!spam, true, spam ? 'The subject contains "' + spam[0] + '", which spam filters often flag' : 'No common spam-trigger words in the subject');
    const links = [];
    state.topics.filter(t => t.include !== false).forEach(t => t.subs.filter(x => x.include !== false).forEach(x => { if (x.link) links.push(x.link); (x.body || '').replace(/\]\(([^)]+)\)/g, (q, u) => links.push(u)); }));
    if (state.cta.on && state.cta.url) links.push(state.cta.url);
    state.social.forEach(x => x.url && x.url !== 'https://' && links.push(x.url));
    const spl = NL.sponsorFor(state); if (spl) [{ url: spl.ctaUrl }].concat(spl.links || [], spl.social || []).forEach(x => x.url && x.url !== 'https://' && links.push(x.url));
    const badLinks = links.filter(u => { try { const x = new URL(u); return !/^https?:$/.test(x.protocol) || !x.hostname.includes('.'); } catch (e) { return true; } });
    push(!badLinks.length, false, badLinks.length ? badLinks.length + ' broken or incomplete links: ' + badLinks.slice(0, 3).join(', ') : links.length + ' links look well formed');
    const insecure = links.filter(u => /^http:/.test(u)).length;
    if (insecure) push(false, true, insecure + ' links use http instead of https');
    const embedded = [state.hero, state.logo].concat(state.topics.map(t => t.image), ...state.topics.map(t => t.subs.map(s => s.image))).filter(i => i && i.src && i.src.startsWith('data:')).length;
    push(!embedded, true, embedded ? embedded + ' embedded images. Gmail and some apps hide these, so swap them for https links before sending' : 'Images are linked or absent');
    const noAlt = [state.hero, state.logo].concat(state.topics.map(t => t.image), ...state.topics.map(t => t.subs.map(s => s.image))).filter(i => i && i.src && !i.alt).length;
    push(!noAlt, true, noAlt ? noAlt + ' images have no alt text' : 'All images have alt text');
    return list;
  }
  function s5() {
    const m = state.meta, cur = tab5 || state.delivery.method;
    const tabs = [['kit', 'Kit'], ['ai', 'AI automation'], ['webhook', 'Webhook'], ['export', 'Export'], ['mailapp', 'Email app']];
    let panel = '';
    if (cur === 'kit') {
      panel = '<p class="small muted" style="margin-bottom:12px">Uses the Kit v4 API straight from this browser, with the key from the Kit API key section' + (NL.keys.has('kit') ? '' : ', which is not set yet') + '. Leave the send time empty to create a draft you can review in Kit.</p>'
        + '<div class="fields"><label class="field"><span>Email template ID (optional)</span><input type="text" data-bind="kit.templateId" value="' + esc(state.kit.templateId) + '"></label>'
        + '<label class="field"><span>Only send to tag IDs (optional, comma separated)</span><input type="text" data-bind="kit.tagIds" value="' + esc(state.kit.tagIds) + '"></label>'
        + '<label class="field"><span>Schedule send (empty means draft)</span><input type="datetime-local" data-bind="kit.sendAt" value="' + esc(state.kit.sendAt) + '"></label></div>'
        + '<label class="check"><input type="checkbox" data-bind="kit.isPublic" data-type="bool"' + (state.kit.isPublic ? ' checked' : '') + '><span class="small">Also publish to my Kit Creator Profile feed</span></label><br>'
        + '<label class="check"><input type="checkbox" data-bind="kit.liquid" data-type="bool"' + (state.kit.liquid ? ' checked' : '') + '><span class="small">Use Kit\'s own unsubscribe link and address tags</span></label>'
        + '<div class="row" style="margin-top:12px"><button class="btn sm" data-act="kitTags">Load my tags</button></div>'
        + (kitTags.length ? '<div class="chips" style="margin-top:10px">' + kitTags.map(t => '<button class="chip" data-act="toggleTag" data-id="' + esc(t.id) + '" aria-pressed="' + String(state.kit.tagIds).split(/[\s,]+/).includes(String(t.id)) + '">' + esc(t.name) + '</button>').join('') + '</div><p class="small muted">Selected tags limit who gets the broadcast. None selected means everyone.</p>' : '')
        + '<div class="row" style="margin-top:12px"><button class="btn" data-act="kitImport"' + (NL.lists.sendable(state).length ? '' : ' disabled') + '>Add ' + NL.lists.sendable(state).length + ' confirmed subscribers to Kit</button><button class="btn pri" data-act="kitBroadcast">' + (state.kit.sendAt ? 'Schedule broadcast' : 'Create broadcast draft') + '</button></div>'
        + '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="kitCurl" data-k="sub">Copy cURL: add subscriber</button><button class="btn sm ghost" data-act="kitCurl" data-k="bc">Copy cURL: create broadcast</button></div>'
        + (kitLog.length ? '<pre class="log" aria-live="polite">' + esc(kitLog.join('\n')) + '</pre>' : '');
    } else if (cur === 'ai') {
      panel = '<p class="small" style="margin-bottom:12px">Model: ' + routeLine() + '<br><a href="#" data-act="openAi">Change model</a> &middot; <a href="#" data-act="openKeys">API keys</a></p>'
        + '<div class="row"><button class="btn mag" data-act="aiPolish">Polish intro, subject and preheader</button></div>'
        + '<h3 style="margin:14px 0 6px">Hand-off file for your own automation</h3><p class="small muted" style="margin-bottom:10px">For an automation or agent that you run with your own API key, such as an n8n workflow or your own script. It holds the subject, the readers with confirmed permission, the HTML and the plain text. It never contains your API keys.</p>'
        + '<div class="row"><button class="btn pri" data-act="dlHandoff">Download hand-off (.json)</button><button class="btn" data-act="dlBrief">Download hand-off (.md)</button><button class="btn" data-act="copyHandoff">Copy JSON</button></div>';
    } else if (cur === 'webhook') {
      panel = '<label class="field"><span>Webhook URL (Zapier, Make, n8n, your server)</span><input type="url" data-bind="webhook.url" value="' + esc(state.webhook.url) + '" placeholder="https://hooks.example.com/..."></label>'
        + '<div class="row"><button class="btn pri" data-act="sendHook">POST issue to webhook</button><button class="btn" data-act="copyPayload">Copy JSON payload</button></div>'
        + '<p class="small muted" style="margin-top:10px">The payload carries subject, preheader, HTML, plain text, Markdown, send time and recipients. Your endpoint must allow requests from this page (CORS).</p>'
        + (hookLog.length ? '<pre class="log">' + esc(hookLog.join('\n')) + '</pre>' : '');
    } else if (cur === 'export') {
      panel = '<p class="small muted" style="margin-bottom:12px">Paste the HTML into your platform\'s custom-HTML or code editor. For editors without HTML import, paste the Markdown or plain text instead.</p>' + exportButtons();
    } else {
      const n = state.subscribers.length;
      panel = '<p class="small muted" style="margin-bottom:12px">Opens your email app with the list in BCC and the plain-text version as the body. Best for small lists; many apps cap a mailto link at around 2,000 characters, so long issues are trimmed.</p>'
        + '<div class="row"><button class="btn pri" data-act="mailto"' + (n ? '' : ' disabled') + '>Open email app (' + n + ' in BCC)</button><button class="btn" data-act="copyEmails"' + (n ? '' : ' disabled') + '>Copy addresses</button><button class="btn" data-act="copyText">Copy plain text</button><button class="btn" data-act="copyHtml">Copy HTML</button></div>';
    }
    return head(6, 'Check the issue, set the subject, then ship it your way.')
      + '<div class="grid2"><div class="stack"><section class="card"><h2>Pre-flight check</h2><p class="hint">Green is ready, amber is a suggestion, red blocks a good send.</p><ul class="checklist">' + checks().map(c => '<li class="' + c.cls + '">' + esc(c.text) + '</li>').join('') + '</ul></section>'
      + '<section class="card" id="scoreCard">' + NL.ui.scoreCard(state) + '</section>'
      + '<section class="card"><h2>Subject and sender</h2><p class="hint">What readers see before they open.</p>'
      + field('Subject line', 'meta.subject', 'text', 'maxlength="150"') + field('Preheader', 'meta.preheader', 'text', 'maxlength="200"')
      + '<div class="row" style="margin-bottom:12px"><button class="btn sm mag" data-act="aiSubjects">Suggest subject lines with AI</button><button class="btn sm" data-act="freeSubjects">Suggest without AI</button></div><div id="subjOpts"></div>'
      + '<div class="fields">' + field('From name', 'meta.fromName', 'text') + field('From email (optional)', 'meta.fromEmail', 'email') + '</div>'
      + field('Footer note', 'meta.footer', 'text') + '<div class="fields">' + field('Postal address', 'meta.address', 'text') + field('Unsubscribe URL', 'meta.unsubscribeUrl', 'url') + '</div>'
      + '<div class="fields">' + field('Web version URL (optional)', 'meta.webUrl', 'url') + field('Subscribe link (for forwards and permission requests)', 'meta.subscribeUrl', 'url') + '</div>'
      + '<div class="fields">' + field('Sign-off', 'meta.signoff', 'text', 'placeholder="Until next time,"') + field('Signature', 'meta.signature', 'text') + '</div>'
      + '<div class="fields">' + field('Greeting word', 'meta.greeting', 'text', 'placeholder="Hi"') + '<label class="check" style="align-self:end;margin-bottom:12px"><input type="checkbox" data-bind="meta.greetingOn" data-type="bool"' + (m.greetingOn ? ' checked' : '') + '><span class="small">Greet each reader by first name</span></label></div>'
      + '<h3 style="margin:8px 0">Footer links</h3><div class="stack" style="gap:8px">' + state.social.map((x, i) => '<div class="row"><input type="text" aria-label="Link label" placeholder="Label, for example LinkedIn" data-bind="social.' + i + '.label" value="' + esc(x.label) + '" style="flex:1 1 140px"><input type="url" aria-label="Link URL" placeholder="https://" data-bind="social.' + i + '.url" value="' + esc(x.url) + '" style="flex:2 1 200px"><button class="btn sm icon" data-act="moveSocial" data-i="' + i + '" data-d="-1" aria-label="Move up"' + (i ? '' : ' disabled') + '>&uarr;</button><button class="btn sm icon ghost" data-act="removeSocial" data-i="' + i + '" aria-label="Remove link">&times;</button></div>').join('')
      + '</div><div class="row" style="margin-top:8px"><select id="platformPick" aria-label="Social platform" style="width:auto;flex:1 1 160px">' + NL.socialPlatforms.map((p, k) => '<option value="' + k + '">' + esc(p.name) + '</option>').join('') + '</select><button class="btn sm" data-act="addPlatform">Add platform</button><button class="btn sm ghost" data-act="addSocial">Add custom link</button></div>'
      + '<p class="small muted" style="margin-top:6px">' + state.social.length + ' footer links. Choose a platform, then finish its address.</p></section></div>'
      + '<div class="stack">' + keyCard('kit', 'card keycard', 'kitKeyCard') + '<section class="card"><h2>Ship it</h2><p class="hint">Pick a route. Your stage 3 choice is opened first.</p><div class="tabs" role="tablist">'
      + tabs.map(t => '<button role="tab" data-act="tab5" data-v="' + t[0] + '" aria-selected="' + (cur === t[0]) + '">' + t[1] + '</button>').join('') + '</div>' + panel + '</section>'
      + '<section class="card"><h2>Files</h2><p class="hint">Keep a copy, or take the issue to any other tool.</p>' + exportButtons() + '</section>'
      + '<section class="card"><h2>After sending</h2><p class="hint">Log the issue, then start the next one with the same topics and design.</p><div class="row"><button class="btn pri" data-act="markShipped">Mark issue ' + esc(m.issue) + ' as shipped</button><button class="btn" data-act="nextIssue">Start next issue</button></div>'
      + (state.history.length ? '<ul class="hist">' + state.history.slice().reverse().map(h => '<li><b>Issue ' + esc(h.issue) + '</b> - ' + esc(h.subject) + ' <span class="muted">(' + esc(h.method) + ', ' + esc(new Date(h.at).toLocaleString()) + ')</span></li>').join('') + '</ul>' : '')
      + '</section></div></div>';
  }
  function exportButtons() {
    return '<div class="row"><button class="btn pri" data-act="copyHtml">Copy HTML</button><button class="btn" data-act="dlHtml">Download .html</button><button class="btn" data-act="copyMd">Copy Markdown</button><button class="btn" data-act="dlMd">Download .md</button><button class="btn" data-act="copyText">Copy plain text</button><button class="btn" data-act="dlJson">Save project (.json)</button></div>';
  }
  const finalHtml = () => NL.render(state, { editable: false });

  /* ---------------- AI helpers: API keys only ---------------- */
  /* Every AI action resolves a route first. No model or no key means nothing is called. */
  async function runAI(prompt, btn) {
    let r;
    try { r = await NL.ai.route(state.ai); } catch (e) { toast(e.message, true); return null; }
    if (!r.ok) {
      toast(r.reason, true);
      if (!document.querySelector('.scrim')) { if (r.need) openKeysPanel(); else openAiSettings(); }
      return null;
    }
    const old = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Working...'; }
    try { return NL.ai.parseJSON(await NL.ai.call(r, prompt)); }
    catch (e) { toast(e.message, true); return null; }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = old; } }
  }
  const cleanSub = s => ({ id: uid(), include: true, title: String(s.title || 'Section'), body: String(s.body || ''), link: /^https?:\/\//.test(s.link || '') ? s.link : '', linkLabel: String(s.linkLabel || ''), image: null });

  /* The chosen model and where its requests go, for example "via OpenRouter" or "direct to OpenAI". */
  function routeLine() {
    const a = state.ai || {}, r = NL.ai.routeWith(a, NL.keys.all()), slot = a.provider !== 'auto' ? NL.keySlot(a.provider) : null;
    const m = a.provider === 'auto' ? NL.models.find(a.model) : null;
    const name = a.model ? (m ? m.name : a.model) + (slot ? ' (' + slot.name + ')' : '') : 'No model chosen';
    return '<b>' + esc(name) + '</b> ' + (r.ok ? '<span class="badge ok">' + esc(r.label) + '</span>'
      : '<span class="badge no">' + (a.model ? 'Add an API key' : 'Choose a model') + '</span> <span class="small">' + esc(r.reason) + '</span>');
  }
  const short = n => (n >= 1e6 ? Math.round(n / 1e5) / 10 + 'M' : Math.round(n / 1e3) + 'K');
  const usd = v => '$' + (v > 0 && v < 0.01 ? Number(v.toPrecision(2)) : Math.round(v * 100) / 100);
  function modelMeta(m) {
    const price = NL.models.isFree(m) ? '' : (m.prompt == null || m.completion == null ? 'price varies' : usd(m.prompt) + ' in / ' + usd(m.completion) + ' out per million tokens');
    return [m.context_length ? short(m.context_length) + ' context' : '', price].filter(Boolean).join(' \u00b7 ');
  }
  function modelRows(list) {
    const groups = NL.models.group(list), on = id => state.ai.provider === 'auto' && state.ai.model === id;
    if (!groups.length) return '<p class="small muted">No model matches. Try fewer letters.</p>';
    return groups.map(g => '<div class="mgroup" data-vendor="' + esc(g.vendor) + '"><h3>' + esc(g.label) + ' <small>' + g.models.length + '</small></h3>'
      + g.models.map(m => '<button type="button" class="model" data-model="' + esc(m.id) + '" aria-pressed="' + on(m.id) + '"><span class="mname"><b>' + esc(m.name) + '</b><small>' + esc(m.id) + '</small></span><small class="mmeta">' + esc(modelMeta(m)) + '</small>'
        + (NL.models.isFree(m) ? '<span class="badge ok">Free</span>' : '') + '</button>').join('') + '</div>').join('');
  }
  const lastModal = () => { const all = $$('.scrim'); return all.length ? all[all.length - 1].querySelector('.modal') : null; };

  async function openAiSettings() {
    try { await NL.keys.load(); } catch (e) { toast(e.message, true); return; }
    const a = state.ai, f = openAiSettings.filter = openAiSettings.filter || { q: '', free: false };
    const p = modal('AI settings', '<p class="small muted">Pick a model. It runs only with your own API key, billed by the provider to your own account, never on a chat subscription or plan. <a href="#" id="aiKeysLink">Manage API keys</a></p>'
      + '<p class="airoute" id="aiRoute" aria-live="polite">' + routeLine() + '</p>'
      + '<div class="row"><input type="search" id="aiFind" aria-label="Search models" placeholder="Search models by name or vendor" style="flex:1 1 200px" value="' + esc(f.q) + '"><button class="btn sm" id="aiRefresh">Refresh list</button></div>'
      + '<label class="check"><input type="checkbox" id="aiFree"' + (f.free ? ' checked' : '') + '><span class="small">Free models only (they still use your OpenRouter key)</span></label><br>'
      + '<label class="check"><input type="checkbox" id="aiVia"' + (a.via === 'openrouter' ? ' checked' : '') + '><span class="small">Always go through OpenRouter, even when a direct key for that vendor is saved</span></label>'
      + '<p class="small muted" id="aiListInfo" style="margin-top:8px">Loading the model list...</p><div class="models" id="aiModels"></div>'
      + '<details class="ownmodel"' + (a.provider !== 'auto' ? ' open' : '') + '><summary>Use a model from one of your keys</summary><p class="small muted">For Groq, Together AI, Ollama, LM Studio, a custom endpoint, or a model ID that is not in the list.</p>'
      + '<div class="fields"><label class="field"><span>Provider</span><select id="aiOwnProv">' + NL.keySlots.map(s => '<option value="' + s.id + '"' + (s.id === a.provider ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select></label>'
      + '<label class="field"><span>Model ID</span><input type="text" id="aiOwnModel" autocomplete="off" value="' + esc(a.provider !== 'auto' ? a.model : '') + '" placeholder="for example llama-3.3-70b-versatile"></label></div><button class="btn sm" id="aiOwnUse">Use this model</button></details>',
      [{ id: 'keys', label: 'API keys' }, { id: 'test', label: 'Test model' }, { id: 'close', label: 'Done', primary: true }]);
    const m = lastModal(); let models = [];
    const sync = () => { m.querySelector('#aiRoute').innerHTML = routeLine(); $$('[data-model]', m).forEach(b => b.setAttribute('aria-pressed', String(state.ai.provider === 'auto' && state.ai.model === b.dataset.model))); };
    const draw = () => { m.querySelector('#aiModels').innerHTML = modelRows(NL.models.search(models, f.q, f.free)); };
    const info = d => {
      const from = d.source === 'live' ? ', just updated from OpenRouter' : d.source === 'cache' ? ', saved on this device ' + new Date(d.savedAt).toLocaleString() : d.source === 'bundled' ? ', bundled copy from ' + d.savedAt : '';
      m.querySelector('#aiListInfo').textContent = d.models.length + ' models' + from + '.' + (d.error && d.source !== 'live' ? ' OpenRouter could not be reached just now.' : '');
    };
    const fill = async refresh => { const d = await NL.models.load({ refresh }); models = d.models; info(d); draw(); sync(); };
    const pick = (provider, model) => { state.ai = Object.assign({}, state.ai, { provider, model }); save(); sync(); };
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-model]');
      if (b) { pick('auto', b.dataset.model); return; }
      if (e.target.id === 'aiRefresh') { e.target.disabled = true; fill(true).catch(x => toast(x.message, true)).finally(() => { e.target.disabled = false; }); }
      if (e.target.id === 'aiOwnUse') { const v = m.querySelector('#aiOwnModel').value.trim(); if (!v) { toast('Type the model ID first.', true); return; } pick(m.querySelector('#aiOwnProv').value, v); }
      if (e.target.id === 'aiKeysLink') { e.preventDefault(); m.closest('.scrim')._close('keys'); }
    });
    m.addEventListener('input', e => { if (e.target.id === 'aiFind') { f.q = e.target.value; draw(); } });
    m.addEventListener('change', e => {
      if (e.target.id === 'aiFree') { f.free = e.target.checked; draw(); }
      if (e.target.id === 'aiVia') { state.ai.via = e.target.checked ? 'openrouter' : ''; save(); sync(); }
    });
    fill(false).catch(e => toast(e.message, true));
    const r = await p;
    renderStage();
    if (r.id === 'keys') openKeysPanel();
    if (r.id === 'test') testModel();
  }
  async function testModel() {
    const r = await NL.ai.route(state.ai);
    if (!r.ok) { toast(r.reason, true); return; }
    try { const t = await NL.ai.call(r, 'Reply with the single word OK.'); toast('The model replied, ' + r.label + ': ' + String(t).trim().slice(0, 60)); }
    catch (e) { toast(e.message, true); }
  }

  /* ---------------- API keys: one slot per provider, plus Kit. Stored only in the encrypted vault ---------------- */
  const KIT_KEYS_URL = 'https://app.kit.com/account_settings/developer_settings';
  const KEY_NOTE = 'Keys never leave this device except in requests to that provider.';
  function keyStatus(id) {
    const e = NL.keys.get(id) || {}, slot = NL.keySlot(id);
    if (e.key) return '<span class="badge ok">Saved on this device ' + esc(NL.keys.mask(e.key)) + '</span>';
    if (slot && slot.optional) return '<span class="badge info">Not set (optional)</span>';
    return '<span class="badge no">Not set</span>';
  }
  const keyInput = (label, ph) => '<div class="keyrow"><input type="password" autocomplete="off" spellcheck="false" data-keyin aria-label="' + esc(label) + '" placeholder="' + esc(ph) + '"><button type="button" class="btn sm" data-key="show" aria-pressed="false">Show</button></div>';
  function keyCardInner(id) {
    const e = NL.keys.get(id) || {}, ph = e.key ? 'Paste a new key to replace the saved one' : '';
    if (id === 'kit') {
      return '<h2>Kit API key (formerly ConvertKit)</h2><p class="hint">Lets this app add readers with confirmed permission and create broadcasts in your Kit account.</p>'
        + '<p class="small">Where to find it: in Kit, open Settings &gt; Developer &gt; V4 Keys and create a V4 key. <a href="' + KIT_KEYS_URL + '" target="_blank" rel="noopener noreferrer">Open Kit developer settings</a></p>'
        + '<div class="keyhead">' + keyStatus('kit') + (e.key && e.account ? '<span class="small">Kit account: <b>' + esc(e.account) + '</b></span>' : '') + '</div>'
        + keyInput('Kit V4 API key', ph || 'kit_...')
        + '<div class="row"><button type="button" class="btn sm pri" data-key="save">Save key</button><button type="button" class="btn sm" data-key="test">Test connection</button><button type="button" class="btn sm ghost" data-key="remove"' + (e.key ? '' : ' disabled') + '>Remove key</button></div>'
        + '<p class="small keymsg" aria-live="polite"></p><p class="small muted">' + KEY_NOTE + '</p>';
    }
    const s = NL.keySlot(id);
    return '<div class="keyhead"><h3>' + esc(s.name) + '</h3>' + keyStatus(id) + '</div>' + (s.note ? '<p class="small muted">' + esc(s.note) + '</p>' : '')
      + (s.local || s.custom ? '<label class="field"><span>Base URL</span><input type="url" data-keybase autocomplete="off" value="' + esc(e.base || s.base) + '" placeholder="https://example.com/v1"></label>' : '')
      + keyInput(s.name + ' API key', ph || (s.optional ? 'Optional API key or token' : 'Paste your API key'))
      + '<div class="row"><button type="button" class="btn sm pri" data-key="save">Save</button><button type="button" class="btn sm" data-key="test">Test</button><button type="button" class="btn sm ghost" data-key="remove"' + (e.key || e.base ? '' : ' disabled') + '>Remove</button></div>'
      + '<p class="small keymsg" aria-live="polite"></p>';
  }
  const keyCard = (id, cls, domId) => '<section class="' + cls + '" data-slot="' + id + '"' + (domId ? ' id="' + domId + '"' : '') + '>' + keyCardInner(id) + '</section>';
  /* Redraws every card for this slot (the panel and stage 6) and shows a message on them. */
  function keyDone(id, text, bad) {
    $$('[data-slot="' + id + '"]').forEach(c => {
      c.innerHTML = keyCardInner(id);
      const msg = c.querySelector('.keymsg'); if (msg) { msg.textContent = text; msg.classList.toggle('bad', !!bad); }
    });
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-key]'), card = b && b.closest('[data-slot]');
    if (!card) return;
    e.preventDefault();
    const id = card.dataset.slot, slot = NL.keySlot(id), input = card.querySelector('[data-keyin]'), baseIn = card.querySelector('[data-keybase]');
    const typed = input ? input.value.trim() : '', base = baseIn ? baseIn.value.trim() : '';
    const say = (text, bad) => { const msg = card.querySelector('.keymsg'); if (msg) { msg.textContent = text; msg.classList.toggle('bad', !!bad); } };
    if (b.dataset.key === 'show') {
      const show = input.type === 'password'; input.type = show ? 'text' : 'password';
      b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', String(show)); return;
    }
    try {
      if (b.dataset.key === 'save') {
        const patch = {};
        if (typed) patch.key = typed;
        if (baseIn) {
          if (base && !/^https?:\/\/[^\s/]+/.test(base)) { say('The base URL must start with http:// or https://.', true); return; }
          patch.base = base === slot.base ? '' : base;
        }
        if (!typed && !(baseIn && (slot.optional || slot.custom))) { say('Paste a key first.', true); if (input) input.focus(); return; }
        if (id === 'kit') patch.account = '';
        b.disabled = true;
        await NL.keys.set(id, patch);
        keyDone(id, typed ? 'Saved on this device.' : 'Address saved on this device.');
      } else if (b.dataset.key === 'test') {
        const saved = NL.keys.get(id) || {}, entry = { key: typed || saved.key || '', base: base || saved.base || '' };
        if (!entry.key && !(slot && slot.optional)) { say('Paste a key or save one first.', true); return; }
        b.disabled = true; say('Testing...');
        const r = await NL.keys.test(id, entry);
        if (id === 'kit') {
          const text = 'Connected to Kit' + (r.account ? ' account: ' + r.account : '') + '.' + (typed && typed !== saved.key ? ' Select Save key to keep this key.' : '');
          if (!typed || typed === saved.key) { await NL.keys.set('kit', { account: r.account || '' }); keyDone('kit', text); } else { say(text); b.disabled = false; }
        } else { say('Works. ' + r.info + '.' + (typed && typed !== saved.key ? ' Select Save to keep this key.' : '')); b.disabled = false; }
      } else if (b.dataset.key === 'remove') {
        b.disabled = true;
        await NL.keys.remove(id);
        keyDone(id, 'Removed from this device.');
      }
    } catch (x) { say(x.message, true); b.disabled = false; }
  });
  async function openKeysPanel() {
    try { await NL.keys.load(); } catch (e) { toast(e.message, true); return; }
    await modal('API keys', '<p class="small muted">AI in this app runs only on API keys, billed by each provider to your own account, never on a chat subscription or plan. Pick a model in AI settings: it goes direct to its vendor when you have saved that vendor\'s key, otherwise through OpenRouter.</p>'
      + '<p class="small" style="margin-top:8px"><b>' + KEY_NOTE + '</b> They are encrypted with your PIN in your own folder here, and are never put in drafts, the library, project files, backups, webhooks or hand-off files.</p>'
      + '<div class="keys">' + keyCard('kit', 'keycard kitcard') + NL.keySlots.map(s => keyCard(s.id, 'keycard')).join('') + '</div>',
    [{ id: 'close', label: 'Done', primary: true }]);
    renderStage();
  }

  /* ---------------- Actions ---------------- */
  const A = {
    goto: (el, e) => { e.preventDefault(); go(Number(el.dataset.n)); },
    prev: () => go(state.stage - 1),
    next: () => go(state.stage === LAST ? 1 : state.stage + 1),
    applyLook: el => {
      const l = NL.looks.find(x => x.id === el.dataset.v); if (!l) return;
      Object.assign(state.theme, l.theme); state.layout = l.layout;
      Object.assign(state.style, l.style, { accentOverride: '', bgOverride: '', surfaceOverride: '', textOverride: '' });
      save(); renderStage(); toast(l.name + ' look applied to your newsletter');
    },
    install: async () => { if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('#installBtn').hidden = true; } },
    openAi: (el, e) => { if (e && e.preventDefault) e.preventDefault(); openAiSettings(); },
    openKeys: (el, e) => { if (e && e.preventDefault) e.preventDefault(); return openKeysPanel(); },
    openProject: async () => {
      const r = await modal('Project', '<p class="small muted">Changes save by themselves, encrypted on this device. Stage files and backups are encrypted with your PIN. The project file is plain JSON that anyone can open, and it includes your email list.</p>',
        [{ id: 'stages', label: 'Save stage JSON files' }, { id: 'json', label: 'Save project file' }, { id: 'open', label: 'Open a file' }, { id: 'sample', label: 'Load sample' }, { id: 'blank', label: 'New blank newsletter' }, { id: 'close', label: 'Close', primary: true }]);
      if (r.id === 'stages') A.dlStages();
      if (r.id === 'json') A.dlJson();
      if (r.id === 'open') $('#fileJson').click();
      if (r.id === 'sample' || r.id === 'blank') {
        const c = await modal('Replace current newsletter?', '<p>This replaces what you have now. Save a project file first if you want to keep it.</p>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Replace', primary: true }]);
        if (c.id === 'ok') { const ai = state.ai, kit = state.kit, stop = state.suppress; state = r.id === 'sample' ? NL.sampleState() : blankState(); state.ai = ai; state.kit = kit; state.suppress = stop; go(1); }
      }
    },
    dlStages: () => {
      NL.persist.downloadStages(state, download, slug(state.meta.name)).then(() => toast('Saved six encrypted stage files'), e => toast(e.message, true));
    },
    resetAll: async () => {
      const c = await modal('Reset all stages?', '<p>This starts all six stages again. Your current draft is kept in the library.</p>',
        [{ id: 'cancel', label: 'Cancel' }, { id: 'blank', label: 'Reset to blank' }, { id: 'default', label: 'Reset to default', primary: true }]);
      if (c.id !== 'blank' && c.id !== 'default') return;
      try { await NL.library.save(state, 'Draft before a reset'); } catch (e) { toast('Not reset, because your draft could not be saved to the library: ' + e.message, true); return; }
      const ai = state.ai, kit = state.kit, stop = state.suppress;
      state = c.id === 'blank' ? blankState() : NL.sampleState();
      state.ai = ai; state.kit = kit; state.suppress = stop;
      go(1);
      toast('All stages reset');
    },
    toggleTopic: el => {
      const t = el.dataset.title, i = state.topics.findIndex(x => x.title.toLowerCase() === t.toLowerCase());
      if (el.dataset.group) topicUi.open[el.dataset.group] = true;
      if (i >= 0) state.topics.splice(i, 1); else { state.topics.push({ id: uid(), title: t, include: true, intro: '', image: null, subs: NL.starterSubs(t) }); toast('"' + t + '" added with 5 ready-made sections'); }
      save(); renderStage();
      const back = $$('#topicGroups .chip').find(b => b.dataset.title === t); if (back && el.isConnected === false) back.focus();
    },
    addTopic: () => {
      const v = $('#customTopic').value.trim(); if (!v) { $('#customTopic').focus(); return; }
      if (NL.isNsfwTopic(v)) { toast('Adult or NSFW topics are not allowed.', true); $('#customTopic').value = ''; $('#customTopic').focus(); return; }
      if (state.topics.some(x => x.title.toLowerCase() === v.toLowerCase())) { toast('That topic is already in.'); return; }
      const subs = NL.starterSubs(v).length ? NL.starterSubs(v) : ['Top story', 'Why it matters', 'Quick hits', 'Resource of the week', 'Tip'].map((tt, k) => ({ id: uid(), include: true, title: tt, body: NL.starterBody(v + ' ' + tt.toLowerCase(), k), starter: true, link: '', linkLabel: '', image: null }));
      state.topics.push({ id: uid(), title: v, include: true, intro: '', image: null, subs }); save(); renderStage(); toast('"' + v + '" added with 5 starter sections');
    },
    removeTopic: async el => {
      const t = state.topics[+el.dataset.i];
      if (t.subs.some(s => s.body)) { const c = await modal('Remove "' + t.title + '"?', '<p>Its ' + t.subs.length + ' sections will be deleted too.</p>', [{ id: 'cancel', label: 'Keep' }, { id: 'ok', label: 'Remove', primary: true }]); if (c.id !== 'ok') return; }
      state.topics.splice(+el.dataset.i, 1); save(); renderStage();
    },
    moveTopic: el => { const i = +el.dataset.i, j = i + +el.dataset.d; const a = state.topics; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; save(); renderStage(); },
    moveSub: el => { const a = state.topics[+el.dataset.i].subs, i = +el.dataset.j, j = i + +el.dataset.d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; save(); renderStage(); },
    refillSubs: el => {
      const t = state.topics[+el.dataset.i], have = new Set(t.subs.map(x => x.title.toLowerCase()));
      const add = NL.starterSubs(t.title).filter(x => !have.has(x.title.toLowerCase()));
      t.subs = t.subs.concat(add); save(); renderStage(); toast(add.length ? add.length + ' sections added' : 'All 5 standard sections are already here');
    },
    setStyle: el => { state.style[el.dataset.k] = el.dataset.v; save(); $$('[data-act="setStyle"][data-k="' + el.dataset.k + '"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === el.dataset.v))); schedulePreview(); },
    resetColors: () => { Object.assign(state.style, { bgOverride: '', surfaceOverride: '', textOverride: '', accentOverride: '' }); save(); renderStage(); },
    addPlatform: () => { const sel = $('#platformPick'), p = NL.socialPlatforms[+(sel ? sel.value : 0)]; state.social.push({ label: p.name, url: p.url }); save(); renderStage(); },
    moveSocial: el => { const a = state.social, i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; save(); renderStage(); },
    dupSub: el => { const a = state.topics[+el.dataset.i].subs, j = +el.dataset.j; const c = JSON.parse(JSON.stringify(a[j])); c.id = uid(); c.title += ' (copy)'; a.splice(j + 1, 0, c); save(); renderStage(); },
    setCtaPos: el => { state.cta.position = el.dataset.v; save(); syncPressed('setCtaPos', 'v', el.dataset.v); },
    dfLogo: () => { state.logo = { src: NL.DF_LOGO, alt: 'The Digital Futurist logo', credit: '' }; save(); renderStage(); },
    setLogoPlace: el => { state.style.logoPlace = el.dataset.v; save(); syncPressed('setLogoPlace', 'v', el.dataset.v); schedulePreview(); },
    undo: () => undo(), redo: () => redo(),
    lockApp: () => NL.auth.lock(),
    shortcuts: (el, e) => { if (e) e.preventDefault(); modal('Keyboard shortcuts', '<table class="tbl"><tbody>' + [['Ctrl or Cmd + K', 'Find any stage, action, theme or section'], ['Ctrl or Cmd + Z', 'Undo'], ['Ctrl or Cmd + Y', 'Redo'], ['Alt + Right / Left arrow', 'Next or previous stage'], ['Ctrl or Cmd + S', 'Save project file'], ['?', 'Show this list']].map(r => '<tr><td><b>' + r[0] + '</b></td><td style="text-align:left">' + r[1] + '</td></tr>').join('') + '</tbody></table><p class="small muted" style="margin-top:10px">Undo and redo work when you are not typing in a field; inside a field the browser\'s own undo applies.</p>'); },
    fullPreview: () => {
      const html = NL.render(state, { editable: false, preview: true, assetBase: assetBase(), previewName: previewName() });
      try { const url = URL.createObjectURL(new Blob([html], { type: 'text/html' })); const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
      catch (e) { toast('Your browser blocked the new tab. Use Download .html in stage 6.', true); }
    },
    addSocial: () => { state.social.push({ label: '', url: 'https://' }); save(); renderStage(); },
    removeSocial: el => { state.social.splice(+el.dataset.i, 1); save(); renderStage(); },
    kitTags: async el => {
      el.disabled = true;
      try {
        const r = await NL.kit.get(state.kit, '/tags?per_page=500');
        kitTags = (r.tags || []).map(t => ({ id: t.id, name: t.name }));
        if (!kitTags.length) toast('Your Kit account has no tags yet.');
      } catch (e) { kitLog.unshift(e.message); toast(e.message, true); }
      renderStage();
    },
    toggleTag: el => {
      const ids = new Set(String(state.kit.tagIds || '').split(/[\s,]+/).filter(Boolean));
      ids.has(el.dataset.id) ? ids.delete(el.dataset.id) : ids.add(el.dataset.id);
      state.kit.tagIds = Array.from(ids).join(', '); save(); renderStage();
    },
    removeSub: el => { state.topics[+el.dataset.i].subs.splice(+el.dataset.j, 1); save(); renderStage(); },
    addSub: el => {
      const i = +el.dataset.i, sel = $('[data-tpl="' + i + '"]'), t = sel && sel.value !== '' ? NL.sectionTemplates[+sel.value] : { title: 'New section', body: '' };
      state.topics[i].subs.push({ id: uid(), include: true, title: t.title, body: t.body, link: '', linkLabel: '', image: null }); save(); renderStage();
    },
    setPalette: el => { state.theme.palette = el.dataset.id; state.style.accentOverride = ''; save(); syncPressed('setPalette', 'id', el.dataset.id); if (state.stage === 5) renderStage(); },
    setMode: el => { state.theme.mode = el.dataset.v; save(); syncPressed('setMode', 'v', el.dataset.v); schedulePreview(); },
    setLayout: el => { state.layout = el.dataset.v; save(); syncPressed('setLayout', 'v', el.dataset.v); },
    setMethod: el => { state.delivery.method = el.dataset.v; tab5 = null; save(); syncPressed('setMethod', 'v', el.dataset.v); },
    setDevice: el => { prefs.device = el.dataset.v; store.set(PREF, JSON.stringify(prefs)); syncPressed('setDevice', 'v', el.dataset.v); $('#bed').classList.toggle('mobile', prefs.device === 'mobile'); },
    setAlign: el => { state.style.headerAlign = el.dataset.v; save(); syncPressed('setAlign', 'v', el.dataset.v); schedulePreview(); },
    setButton: el => { state.style.buttonStyle = el.dataset.v; save(); syncPressed('setButton', 'v', el.dataset.v); schedulePreview(); },
    resetAccent: () => { state.style.accentOverride = ''; save(); renderStage(); },
    imgUpload: el => { imgTarget = el.dataset.path; $('#fileImg').value = ''; $('#fileImg').click(); },
    imgUrl: async el => {
      const u = await ask('Image link', 'Paste an https:// image URL', (getPath(el.dataset.path) || {}).src, 'url');
      if (u == null) return;
      if (!/^https?:\/\//.test(u)) { toast('Use a full https:// link.', true); return; }
      setPath(el.dataset.path, { src: u.trim(), alt: (getPath(el.dataset.path) || {}).alt || '', credit: '' }); save(); renderStage();
      if (window.claude) toast('Linked images may not show inside claude.ai, but they will in the installed app and in email.');
    },
    imgRemove: el => { setPath(el.dataset.path, null); save(); renderStage(); },
    imgCover: el => { setPath(el.dataset.path, { src: cover(el.dataset.q), alt: el.dataset.q + ' cover illustration', credit: '' }); save(); renderStage(); },
    autoCovers: () => { let n = 0; state.topics.forEach(t => { if (!t.image || !t.image.src) { t.image = { src: cover(t.title), alt: t.title + ' cover illustration', credit: '' }; n++; } }); save(); renderStage(); toast(n ? n + ' covers generated' : 'Every topic already has an image'); },
    imgSearch: el => searchImages(el.dataset.path, el.dataset.q),
    addEmails: () => { const r = parseEmails($('#bulk').value); if (!r.out.length && !r.bad) { toast('Paste at least one address.'); return; } addSubscribers(r.out, r.bad); },
    importCsv: () => { $('#fileCsv').value = ''; $('#fileCsv').click(); },
    exportCsv: () => download(slug(state.meta.name) + '-subscribers.csv', 'text/csv', 'email,first_name\n' + state.subscribers.map(s => s.email + ',"' + (s.first_name || '').replace(/"/g, '""') + '"').join('\n') + '\n'),
    clearList: async () => { const c = await modal('Clear the whole list?', '<p>' + state.subscribers.length + ' addresses will be removed from this app (not from Kit).</p>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Clear', primary: true }]); if (c.id === 'ok') { state.subscribers = []; save(); renderStage(); } },
    removeEmail: el => { state.subscribers.splice(+el.dataset.i, 1); save(); renderStage(); },
    aiTopic: async el => {
      const i = +el.dataset.i, t = state.topics[i];
      const r = await runAI(NL.ai.topicPrompt(state, t), el); if (!r) return;
      if (r.intro) t.intro = String(r.intro);
      if (Array.isArray(r.subs) && r.subs.length) {
        r.subs.forEach(s => { const ex = t.subs.find(x => x.title.toLowerCase() === String(s.title || '').toLowerCase()); if (ex) { ex.body = String(s.body || ex.body); ex.starter = false; if (s.link && /^https?:\/\//.test(s.link)) { ex.link = s.link; ex.linkLabel = s.linkLabel || ex.linkLabel; } } else t.subs.push(cleanSub(s)); });
      }
      save(); renderStage(); toast('Drafted "' + t.title + '". Check facts and links before sending.');
    },
    aiIssue: async el => {
      const r = await runAI(NL.ai.issuePrompt(state), el); if (!r) return;
      if (r.intro) state.meta.intro = String(r.intro);
      if (r.subject) state.meta.subject = String(r.subject);
      if (r.preheader) state.meta.preheader = String(r.preheader);
      (r.topics || []).forEach(rt => {
        let t = state.topics.find(x => x.title.toLowerCase() === String(rt.title || '').toLowerCase());
        if (!t) { t = { id: uid(), title: String(rt.title || 'Topic'), include: true, intro: '', image: null, subs: [] }; state.topics.push(t); }
        if (rt.intro) t.intro = String(rt.intro);
        if (Array.isArray(rt.subs) && rt.subs.length) t.subs = rt.subs.map(cleanSub);
      });
      save(); renderStage(); toast('Issue drafted. Read it through and verify facts and links.');
    },
    aiSubjects: async el => { const r = await runAI(NL.ai.subjectPrompt(state), el); if (r && Array.isArray(r.options)) showSubjects(r.options); },
    freeSubjects: () => { const o = NL.quality.subjects(state); if (o.length) showSubjects(o); else toast('Include at least one section first.', true); },
    pickSubject: el => { const o = A._subjects[+el.dataset.k]; state.meta.subject = String(o.subject || ''); state.meta.preheader = String(o.preheader || ''); save(); renderStage(); },
    aiPolish: async el => {
      const r = await runAI(NL.ai.polishPrompt(state), el); if (!r) return;
      ['intro', 'subject', 'preheader'].forEach(k => { if (r[k]) state.meta[k] = String(r[k]); });
      save(); renderStage(); toast('Polished. Review the changes in the preview.');
    },
    tab5: el => { tab5 = el.dataset.v; renderStage(); },
    copyHtml: () => copy(finalHtml(), 'HTML'),
    copyMd: () => copy(NL.toMarkdown(state), 'Markdown'),
    copyText: () => copy(NL.toText(state), 'Plain text'),
    dlHtml: () => download(slug(state.meta.name) + '-issue-' + state.meta.issue + '.html', 'text/html', finalHtml()),
    dlMd: () => download(slug(state.meta.name) + '-issue-' + state.meta.issue + '.md', 'text/markdown', NL.toMarkdown(state)),
    dlJson: () => { const c = NL.keys.scrub(JSON.parse(JSON.stringify(state))); download(slug(state.meta.name) + '-project.json', 'application/json', JSON.stringify(c, null, 2)); },
    dlBrief: () => download(slug(state.meta.name) + '-issue-' + state.meta.issue + '-handoff.md', 'text/markdown', NL.ai.agentBrief(state, finalHtml())),
    dlHandoff: () => download(slug(state.meta.name) + '-issue-' + state.meta.issue + '-handoff.json', 'application/json', JSON.stringify(NL.ai.handoff(state, finalHtml()), null, 2)),
    copyHandoff: () => copy(JSON.stringify(NL.ai.handoff(state, finalHtml()), null, 2), 'Hand-off JSON'),
    copyPayload: () => copy(JSON.stringify(NL.webhookPayload(state, finalHtml()), null, 2), 'JSON payload'),
    copyEmails: () => copy(NL.lists.sendable(state).map(s => s.email).join(', '), 'Addresses'),
    mailto: () => {
      const bcc = NL.lists.sendable(state).map(s => s.email).join(','), body = NL.toText(state);
      const href = 'mailto:?bcc=' + encodeURIComponent(bcc) + '&subject=' + encodeURIComponent(state.meta.subject || state.meta.name) + '&body=' + encodeURIComponent(body.length > 1800 ? body.slice(0, 1800) + '\n\n[Trimmed. Paste the full plain text from the app.]' : body);
      const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      toast('If your email app did not open, use Copy addresses and Copy plain text.');
    },
    kitCurl: el => {
      const body = el.dataset.k === 'sub' ? NL.kit.subscriberBody(state.subscribers[0] || { email: 'reader@example.com', first_name: 'Reader' }) : NL.kit.broadcastBody(state, NL.render(Object.assign({}, state, { delivery: Object.assign({}, state.delivery, { method: 'kit' }) })));
      copy(NL.kit.curl(el.dataset.k === 'sub' ? '/subscribers' : '/broadcasts', body), 'cURL command');
    },
    kitImport: async el => {
      el.disabled = true; let ok = 0, fail = 0; kitLog.length = 0;
      const ready = NL.lists.sendable(state);
      for (const s of ready) {
        try { await NL.kit.req(state.kit, '/subscribers', NL.kit.subscriberBody(s)); ok++; }
        catch (e) { fail++; kitLog.push(s.email + ': ' + e.message); if (/401|403|Failed to fetch/i.test(e.message)) break; }
        el.textContent = 'Adding... ' + (ok + fail) + '/' + ready.length;
        await new Promise(r => setTimeout(r, 120));
      }
      kitLog.unshift('Subscribers added or updated: ' + ok + (fail ? ', failed: ' + fail : ''));
      renderStage(); toast(ok + ' subscribers sent to Kit', !!fail && !ok);
    },
    kitBroadcast: async el => {
      if (!state.meta.subject) { toast('Add a subject line first.', true); return; }
      const html = NL.render(Object.assign({}, state, { delivery: Object.assign({}, state.delivery, { method: 'kit' }) }));
      el.disabled = true; el.textContent = 'Sending to Kit...';
      try {
        const r = await NL.kit.req(state.kit, '/broadcasts', NL.kit.broadcastBody(state, html));
        const b = r.broadcast || {};
        kitLog.unshift((state.kit.sendAt ? 'Scheduled' : 'Draft created') + ': broadcast ' + (b.id || '') + ' "' + (b.subject || state.meta.subject) + '"' + (b.send_at ? ' for ' + b.send_at : '') + '. Open Kit > Send > Broadcasts to review.');
        state.history.push({ issue: state.meta.issue, subject: state.meta.subject, method: 'Kit ' + (state.kit.sendAt ? 'scheduled' : 'draft'), at: Date.now() });
        save(); toast('Broadcast created in Kit');
      } catch (e) { kitLog.unshift(e.message + (/Failed to fetch/.test(e.message) ? ' (network blocked here. Open the installed app, or use Copy cURL.)' : '')); toast(e.message, true); }
      renderStage();
    },
    sendHook: async el => {
      const u = state.webhook.url; if (!/^https?:\/\//.test(u)) { toast('Add a webhook URL first.', true); return; }
      el.disabled = true;
      try {
        const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(NL.webhookPayload(state, finalHtml())) });
        hookLog.unshift(new Date().toLocaleTimeString() + ' - ' + r.status + ' ' + r.statusText);
        if (r.ok) { state.history.push({ issue: state.meta.issue, subject: state.meta.subject, method: 'Webhook', at: Date.now() }); save(); toast('Webhook accepted the issue'); }
        else toast('Webhook answered ' + r.status, true);
      } catch (e) { hookLog.unshift(new Date().toLocaleTimeString() + ' - ' + e.message + ' (check the URL and that it allows CORS)'); toast(e.message, true); }
      renderStage();
    },
    markShipped: () => { state.history.push({ issue: state.meta.issue, subject: state.meta.subject || state.meta.name, method: (NL.deliveryMethods.find(d => d.id === state.delivery.method) || {}).name || 'Manual', at: Date.now() }); save(); renderStage(); NL.library.save(state, 'Shipped').then(() => toast('Logged as shipped and kept in the library'), e => toast('Logged, but not kept in the library: ' + e.message, true)); },
    nextIssue: async () => {
      const c = await modal('Start the next issue?', '<p>Keeps your topics, section titles, design, list and settings. Clears section text, links, images, subject and editor\'s note, and moves to issue ' + (Number(state.meta.issue || 0) + 1) + '.</p>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Start next issue', primary: true }]);
      if (c.id !== 'ok') return;
      state.meta.issue = Number(state.meta.issue || 0) + 1; state.meta.date = NL.localDate();
      state.meta.subject = ''; state.meta.preheader = ''; state.meta.intro = ''; state.hero = null; state.previewed = false;
      state.topics.forEach(t => { t.image = null; t.subs.forEach(s => { s.body = ''; s.link = ''; s.linkLabel = ''; s.image = null; s.include = true; }); });
      go(2);
    }
  };
  function showSubjects(options) {
    $('#subjOpts').innerHTML = '<div class="opts" style="margin-bottom:12px">' + options.slice(0, 6).map((o, k) => '<button class="opt" data-act="pickSubject" data-k="' + k + '"><b>' + esc(o.subject) + '</b><small>' + esc(o.preheader) + '</small></button>').join('') + '</div>';
    A._subjects = options;
  }
  function syncPressed(act, key, val) { $$('[data-act="' + act + '"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset[key] === val))); }

  async function searchImages(path, q) {
    const r = modal('Search free images', '<p class="small muted">Openly licensed images from <a href="https://openverse.org" target="_blank" rel="noopener">Openverse</a>. Check each licence before use; the credit line is added for you.</p>'
      + '<div class="row"><input type="search" id="osq" value="' + esc(q) + '" aria-label="Search images" style="flex:1"><button class="btn pri" id="osgo">Search</button></div><div id="osres" class="results" aria-live="polite"></div>', [{ id: 'close', label: 'Close' }]);
    const run = async () => {
      const box = $('#osres'); box.innerHTML = '<p class="muted small">Searching...</p>';
      try {
        const res = await fetch('https://api.openverse.org/v1/images/?page_size=18&mature=false&q=' + encodeURIComponent($('#osq').value));
        if (!res.ok) throw new Error('Openverse answered ' + res.status);
        const data = await res.json();
        A._os = data.results || [];
        box.innerHTML = A._os.length ? A._os.map((x, k) => '<button data-os="' + k + '" title="' + esc(x.title || '') + '"><img src="' + esc(x.thumbnail || x.url) + '" alt="' + esc(x.title || 'Result ' + (k + 1)) + '" loading="lazy"></button>').join('') : '<p class="muted small">No results. Try simpler words.</p>';
      } catch (e) {
        box.innerHTML = '<p class="small">Image search could not connect' + (window.claude ? ' from inside claude.ai, which blocks outside requests. It works in the installed app. Here, use Upload or Generate.' : ': ' + esc(e.message)) + '</p>';
      }
    };
    setTimeout(() => {
      $('#osgo').addEventListener('click', run);
      $('#osq').addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
      $('#osres').addEventListener('click', e => {
        const b = e.target.closest('[data-os]'); if (!b) return;
        const x = A._os[+b.dataset.os];
        setPath(path, { src: x.url, alt: x.title || q, credit: [x.title ? '"' + x.title + '"' : 'Photo', x.creator ? 'by ' + x.creator : '', x.license ? '(' + String(x.license).toUpperCase() + ' ' + (x.license_version || '') + ')' : ''].filter(Boolean).join(' ').trim() });
        save(); document.querySelector('.scrim')._close('picked'); renderStage(); toast('Image added with its credit line');
      });
      run();
    }, 0);
    await r;
  }

  /* ---------------- Event wiring ---------------- */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const fn = A[el.dataset.act]; if (!fn) return;
    if (el.tagName === 'A') e.preventDefault();
    fn(el, e);
  });
  /* Remember which topic categories the user opened or closed, so a re-render keeps them */
  document.addEventListener('click', e => {
    const sum = e.target.closest && e.target.closest('.tgroup > summary'); if (!sum) return;
    const d = sum.parentElement; topicUi.open[d.dataset.group] = !d.open;
  });
  function onBind(e) {
    const el = e.target;
    if (el.id === 'topicFilter') { filterTopics(el.value); return; }
    if (!el.dataset || !el.dataset.bind) return;
    if (e.type === 'input' && (el.type === 'checkbox' || el.tagName === 'SELECT')) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.type === 'number') v = Number(v);
    if (/^topics\.\d+\.title$/.test(el.dataset.bind) && NL.isNsfwTopic(v)) {
      if (e.type === 'change') { el.value = getPath(el.dataset.bind) || ''; toast('Adult or NSFW topics are not allowed.', true); }
      return;
    }
    setPath(el.dataset.bind, v); save();
    const sm = el.dataset.bind.match(/^(topics\.\d+\.subs\.\d+)\.body$/); if (sm) setPath(sm[1] + '.starter', false);
    if (state.stage === 4 && NL.ui.afterSponsors) { clearTimeout(onBind.t); onBind.t = setTimeout(() => NL.ui.afterSponsors(ctx), 200); }
    if (el.dataset.unit) { const o = el.parentElement.querySelector('output'); if (o) o.textContent = v + el.dataset.unit; }
    if (state.stage === 5) { if (el.dataset.rerender !== undefined && e.type === 'change') renderStage(); else schedulePreview(); }
    else if (el.dataset.rerender !== undefined && e.type === 'change') renderStage();
    if (state.stage === 6) {
      const ul = $('.checklist'); if (ul) ul.innerHTML = checks().map(c => '<li class="' + c.cls + '">' + esc(c.text) + '</li>').join('');
      const sc = $('#scoreCard'); if (sc) sc.innerHTML = NL.ui.scoreCard(state);
    }
  }
  document.addEventListener('input', onBind);
  document.addEventListener('change', onBind);
  document.addEventListener('keydown', e => {
    if (document.body.hasAttribute('data-locked')) return;
    if (e.target.id === 'customTopic' && e.key === 'Enter') { A.addTopic(); return; }
    if (e.target.id === 'topicFilter' && e.key === 'Enter') {
      e.preventDefault(); const hits = $$('#topicGroups .chip').filter(b => !b.hidden);
      if (hits.length === 1) { A.toggleTopic(hits[0]); const f = $('#topicFilter'); if (f) f.focus(); } return;
    }
    if (document.querySelector('.scrim')) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); A.dlJson(); return; }
    if (typing) return;
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); if (state.stage < LAST) go(state.stage + 1); }
    else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); if (state.stage > 1) go(state.stage - 1); }
    else if (e.key === '?') A.shortcuts();
  });
  document.addEventListener('change', e => { if (e.target.id === 'editToggle') { prefs.edit = e.target.checked; store.set(PREF, JSON.stringify(prefs)); renderStage(); } });

  async function placeImage(path, f) {
    if (!f || !/^image\//.test(f.type) && !/\.svg$/i.test(f.name)) { toast('Drop an image file (PNG, JPG, SVG, WebP or GIF).', true); return; }
    const isLogo = /(^|\.)logo$/.test(path);
    try {
      const src = await fileToDataUrl(f, isLogo ? 600 : 1200, isLogo);
      const name = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      setPath(path, { src, alt: isLogo ? (path === 'logo' ? state.meta.name + ' logo' : name + ' logo') : name, credit: '' }); save(); renderStage();
      toast(isLogo ? 'Logo added. Adjust its size and placement in stage 5.' : 'Image added. Edit its alt text so screen readers can describe it.');
    } catch (err) { toast(err.message, true); }
  }
  $('#fileImg').addEventListener('change', e => { if (imgTarget) placeImage(imgTarget, e.target.files[0]); });
  document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('[data-drop]'); if (z) { e.preventDefault(); z.classList.add('over'); } });
  document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('[data-drop]'); if (z) z.classList.remove('over'); });
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('[data-drop]'); if (!z) return; e.preventDefault(); z.classList.remove('over'); placeImage(z.dataset.drop, e.dataTransfer.files[0]); });
  $('#fileCsv').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const fr = new FileReader(); fr.onload = () => NL.ui.reviewImport(fr.result, f.name); fr.readAsText(f);
  });
  $('#fileJson').addEventListener('change', async e => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      const texts = await Promise.all(files.map(f => f.text()));
      const parsed = [];
      for (const t of texts) parsed.push(await NL.persist.openFile(t, ctx.askSecret));
      const bk = parsed.find(NL.backup.is), stages = parsed.filter(p => p && p.stageFile);
      if (!bk && !stages.length && !(parsed[0] && parsed[0].meta && Array.isArray(parsed[0].topics))) throw new Error('That file is not a newsletter file.');
      await NL.library.save(state, 'Draft before opening a file');
      if (bk) {
        const n = await NL.backup.merge(bk);
        ctx.replaceState(bk.draft); ctx.refreshIdeas();
        toast('Backup restored: ' + n.issues + ' library issues and ' + n.ideas + ' ideas added');
      } else if (stages.length) {
        const map = {}; stages.forEach(p => { map[p.stageFile] = p; });
        ctx.replaceState(NL.persist.applyStages(state, map, merge)); toast('Opened ' + stages.length + ' stage files');
      } else { ctx.replaceState(parsed[0]); toast('Project opened. Your earlier draft is in the library.'); }
    } catch (err) {
      toast(err instanceof SyntaxError ? 'That file is not a newsletter file.' : err.message, true);
    }
    e.target.value = '';
  });

  function renderStage() {
    const host = $('#stage');
    const active = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.bind : null;
    host.innerHTML = [null, s1, s2, s3, () => NL.ui.sponsors(ctx), s4, s5][state.stage]()
      + '<p class="credit"><img src="icons/icon.svg" alt="" width="28" height="28"> Built by The Digital Futurist - <a href="https://thomascherickal.com" target="_blank" rel="noopener">thomascherickal.com</a> and <a href="https://thedigitalfuturist.com" target="_blank" rel="noopener">thedigitalfuturist.com</a> and <a href="https://thomascherickal.github.io" target="_blank" rel="noopener">thomascherickal.github.io</a> &middot; <a href="#" data-act="shortcuts">Keyboard shortcuts</a></p>';
    syncUndo();
    if (active) { const el = host.querySelector('[data-bind="' + active + '"]'); if (el && el.type !== 'checkbox') el.focus(); }
    if (state.stage === 5) drawPreview();
    if (state.stage === 4 && NL.ui.afterSponsors) NL.ui.afterSponsors(ctx);
  }
  function applyAppTheme() {
    if (prefs.appColors) { prefs.appColorsBy = { dark: prefs.appColors, light: prefs.appColors }; delete prefs.appColors; }
    const t = NL.appTheme(prefs.appTheme), root = document.documentElement;
    root.dataset.theme = t.scheme; root.dataset.look = t.id;
    NL.applyAppColors((prefs.appColorsBy || {})[t.id] || null, t.scheme);
    const b = $('#themeName'); if (b) b.textContent = t.name;
    const strip = $('#themeStrip'); if (strip && !strip.children.length) strip.innerHTML = NL.ui.themeStrip();
    NL.ui.syncThemeStrips();
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#000000';
  }

  /* ---------------- PWA + host capabilities ---------------- */
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('#installBtn').hidden = false; });
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toast('Installed. Open it from your apps any time, even offline.'); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.claude) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* not available here */ }));
  }
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('downloads').then(d => { if (d) NL.cap.downloads = d; }).catch(() => {});
  }
  window.addEventListener('hashchange', () => { const m = location.hash.match(/^#stage-([1-6])$/); if (m && +m[1] !== state.stage) go(+m[1], true); });

  /* ---------------- Extension API (sponsors, lists, appearance) ---------------- */
  const ctx = {
    get state() { return state; }, set state(v) { state = v; },
    get prefs() { return prefs; }, savePrefs: () => store.set(PREF, JSON.stringify(prefs)),
    save, flush, merge: (d, v) => withConsent(merge(d, v)), STAGES, renderStage, modal, toast, copy, download, field, seg, imgSlot, head, A, go, getPath, setPath, syncPressed, applyAppTheme, schedulePreview
  };
  (NL.ext || []).forEach(fn => fn(ctx));

  /* ---------------- Boot ---------------- */
  /* Runs once, right after sign-in. */
  async function enter() {
    const res = await NL.persist.loadStages();
    if (res.found) {
      const saved = withConsent(NL.persist.applyStages(NL.sampleState(), res.stages, merge));
      const r = await modal('Welcome back', '<p>Pick up where you left off in <b>' + esc(saved.meta.name) + '</b>, issue ' + esc(saved.meta.issue) + '?</p>'
        + '<p class="small" style="margin-top:8px"><b>Start fresh</b> erases all data saved on this device for this account: your draft, library, ideas, lists and saved API keys. It cannot be undone.</p>'
        + (res.broken.length ? '<p class="small" style="margin-top:8px">Stage ' + res.broken.join(', ') + ' could not be read and will use the sample instead.</p>' : ''),
        [{ id: 'fresh', label: 'Start fresh (erase local data)' }, { id: 'restore', label: 'Continue', primary: true }]);
      if (r.id === 'fresh') {
        try {
          await NL.vault.wipeUserData();
          ['cnc-models-v1', 'cnc-theme', 'cnc-prefs'].forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* storage off */ } });
          try { Object.keys(localStorage).filter(k => k.startsWith('cnc-') && k !== 'cnc-last-email').forEach(k => localStorage.removeItem(k)); } catch (e) { /* storage off */ }
          state = blankState(); toast('All local data erased. Starting with a blank newsletter.');
        } catch (e) { toast('Could not erase local data, so your draft was kept: ' + e.message, true); const at = location.hash ? state.stage : saved.stage; state = saved; state.stage = at || 1; }
      } else { const at = location.hash ? state.stage : saved.stage; state = saved; state.stage = at || 1; }
    }
    /* Keys saved by older versions move into the encrypted key store. A provider that is not an API-key route
       (copy and paste, Chrome's built-in model, the old built-in Claude) is cleared, so a model must be picked again. */
    await NL.keys.load();
    if (await NL.keys.absorb(state)) toast('Your saved API keys were moved into the encrypted key store.');
    state.ai = NL.ai.normalize(state.ai);
    booted = true;
    undoStack.length = 0;
    renderStage(); renderRail(); snapshot(); save();
    try { await ctx.takeShared(); await ctx.refreshIdeas(); } catch (e) { toast(e.message, true); }
  }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  NL.auth.onUnlock = () => enter().catch(async e => {
    await modal('Your work could not be loaded', '<p>' + esc(e.message) + '</p><p style="margin-top:8px">Nothing has been changed. Reload the app to try again.</p>', [{ id: 'ok', label: 'Reload', primary: true }]);
    NL.auth.reload();
  });
  NL.auth.beforeLock = flush;

  applyAppTheme();
  const hm = location.hash.match(/^#stage-([1-6])$/);
  if (hm) state.stage = +hm[1];
  renderStage(); renderRail(); snapshot();
  NL.auth.start().catch(e => toast(e.message, true));
})();
