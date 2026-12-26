/* Custom Newsletter Creator - command palette (Ctrl or Cmd + K): every stage, action, theme, section and all 500 topics. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

/* Every typed word must appear. Matches at the start of the label come first. */
NL.searchCommands = function (list, q) {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length) return list.slice(0, 40);
  return list.map((c, i) => ({ c, i, hay: (c.label + ' ' + c.group).toLowerCase() })).filter(x => w.every(y => x.hay.includes(y)))
    .sort((a, b) => (b.hay.startsWith(w[0]) - a.hay.startsWith(w[0])) || a.i - b.i).slice(0, 40).map(x => x.c);
};

NL.ext.push(function (ctx) {
  const A = ctx.A, esc = NL.esc;
  function commands() {
    const out = ctx.STAGES.map(s => ({ label: s.t, group: 'Stage ' + s.n, run: () => ctx.go(s.n) }));
    const act = (label, fn) => out.push({ label, group: 'Action', run: fn });
    act('Keep an idea', A.openIdeas); act('Open library', A.openLibrary);
    act('Save current draft to library', async () => { try { await NL.library.save(ctx.state, 'Saved by hand'); ctx.toast('Saved to the library'); } catch (e) { ctx.toast(e.message, true); } });
    act('Copy newsletter HTML', A.copyHtml); act('Download newsletter HTML', A.dlHtml); act('Copy Markdown', A.copyMd);
    act('Save project file', A.dlJson); act('Save encrypted backup', A.dlBackup); act('Add issue dates to my calendar', A.planIcs);
    act('Undo', A.undo); act('Redo', A.redo); act('AI settings', () => A.openAi(null, { preventDefault() {} })); act('API keys', () => A.openKeys());
    act('Kit API key (formerly ConvertKit)', () => { ctx.go(6); const c = document.getElementById('kitKeyCard'); if (c) { if (c.scrollIntoView) c.scrollIntoView({ block: 'center' }); const i = c.querySelector('[data-keyin]'); if (i) i.focus(); } }); act('Account and PIN', A.openAccount);
    act('Keyboard shortcuts', () => A.shortcuts()); act('Lock the app', A.lockApp);
    NL.appThemes.forEach(t => out.push({ label: t.name, group: 'App theme', run: () => A.setAppTheme(t.id) }));
    NL.looks.forEach(l => out.push({ label: l.name, group: 'Newsletter look', run: () => A.applyLook({ dataset: { v: l.id } }) }));
    ctx.state.topics.forEach(t => t.subs.forEach(s => out.push({ label: s.title || 'Untitled section', group: t.title, run: () => { ctx.go(2); const el = Array.from(document.querySelectorAll('.sub-h input[type=text]')).find(i => i.value === s.title); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } } })));
    /* Every catalogue topic, last, so stages and actions lead. searchCommands shows only the top 40 matches. */
    const have = new Set(ctx.state.topics.map(t => t.title.toLowerCase()));
    (NL.categories || []).forEach(c => out.push({ label: c.name, group: (have.has(c.name.toLowerCase()) ? 'Remove topic' : 'Add topic') + ' \u00b7 ' + c.group, run: () => A.toggleTopic({ dataset: { title: c.name } }) }));
    return out;
  }
  A.openCommands = function () {
    if (document.querySelector('.scrim')) return;
    const all = commands(), back = document.activeElement; let hits = all, at = 0;
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    scrim.innerHTML = '<div class="modal cmd" role="dialog" aria-modal="true" aria-label="Commands"><input type="text" role="combobox" aria-expanded="true" aria-controls="cmdList" aria-label="Find a stage, action, theme, section or topic" placeholder="Find a stage, action, theme, section or topic" autocomplete="off"><ul id="cmdList" role="listbox"></ul></div>';
    document.body.appendChild(scrim);
    const input = scrim.querySelector('input'), ul = scrim.querySelector('ul');
    const close = () => { scrim.remove(); if (back && back.isConnected) back.focus(); };
    scrim._close = close;
    const draw = () => {
      ul.innerHTML = hits.length ? hits.map((c, i) => '<li role="option" id="cmd' + i + '" data-i="' + i + '" aria-selected="' + (i === at) + '">' + esc(c.label) + '<small>' + esc(c.group) + '</small></li>').join('') : '<li class="muted">Nothing matches. Try fewer letters.</li>';
      input.setAttribute('aria-activedescendant', hits.length ? 'cmd' + at : '');
      const on = ul.querySelector('[aria-selected=true]'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    const run = i => { const c = hits[i]; if (!c) return; close(); c.run(); };
    input.addEventListener('input', () => { hits = NL.searchCommands(all, input.value); at = 0; draw(); });
    scrim.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(at); }
      else if (e.key === 'Tab') e.preventDefault();
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; draw(); }
    });
    scrim.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) run(+li.dataset.i); else if (e.target === scrim) close(); });
    hits = NL.searchCommands(all, ''); draw(); input.focus();
  };
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !document.body.hasAttribute('data-locked')) { e.preventDefault(); A.openCommands(); }
  });
});
